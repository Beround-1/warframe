#!/usr/bin/env python3
"""Automate Warframe TennoGen official base-mesh audit, Blender PBR optimization, and Web GLB export."""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import urllib.request
import zipfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from PIL import Image, ImageChops

CONTENT_FILES_URL = "https://www.warframe.com/en/steamworkshop/content-files-and-examples"
DEFAULT_BLENDER = r"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"

RESTRICTED_MESH_EDIT_FRAMES = {"sevagoth"}
PARTIAL_TEX_KEYWORDS = ("not included", "make your own")


@dataclass
class FrameEntry:
    name: str
    slug: str
    zip_url: str
    note: str = ""
    has_full_pbr_note: bool = True
    mesh_editable: bool = True


def slugify_frame(name: str) -> str:
    s = name.lower().strip()
    s = s.replace("/", "-").replace(" ", "-").replace("_", "-")
    s = re.sub(r"[^a-z0-9-]+", "", s)
    s = re.sub(r"-{2,}", "-", s).strip("-")
    return s


def fetch_official_warframe_list() -> list[FrameEntry]:
    req = urllib.request.Request(CONTENT_FILES_URL, headers={"User-Agent": "Mozilla/5.0"})
    html = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "ignore")
    atlas_pos = html.find("Atlas.zip")
    start = html.rfind("<table", 0, atlas_pos) if atlas_pos > 0 else 0
    syandana_pos = html.find("<h4>Syandanas</h4>", max(0, start))
    end = syandana_pos if syandana_pos > start else len(html)
    chunk = html[start:end] if end > start else html
    rows = re.findall(r"<tr[^>]*>(.*?)</tr>", chunk, re.S | re.I)

    entries: list[FrameEntry] = []
    seen: set[str] = set()
    for row in rows:
        tds = re.findall(r"<td[^>]*>(.*?)</td>", row, re.S | re.I)
        href = re.search(r'href=["\']([^"\']+\.zip)["\']', row, re.I)
        if not href:
            continue
        raw_name = re.sub(r"<[^>]+>", "", tds[0]).strip() if tds else ""
        if not raw_name:
            continue
        note = re.sub(r"<[^>]+>", " ", tds[2]).strip() if len(tds) > 2 else ""
        note = re.sub(r"\s+", " ", note)
        slug = slugify_frame(raw_name)
        if slug in seen:
            continue
        seen.add(slug)
        lower_note = note.lower()
        entries.append(
            FrameEntry(
                name=raw_name,
                slug=slug,
                zip_url=href.group(1),
                note=note,
                has_full_pbr_note="diffuse are not included" not in lower_note,
                mesh_editable=slug not in RESTRICTED_MESH_EDIT_FRAMES,
            )
        )
    return entries


def classify_texture_file(filename: str) -> tuple[str, str] | None:
    """Return (stem_key, map_type) or None for unrecognized image files."""
    lower = filename.lower()
    if not lower.endswith((".png", ".tga", ".jpg", ".jpeg", ".webp")):
        return None
    base = Path(filename).stem
    b_low = base.lower()

    # Check tintmask BEFORE _d because many DE tintmasks are named *Tintmask_d.png
    if "tintmask" in b_low or "tint_mask" in b_low:
        stem = re.sub(r"(?:pbr)?tint_?mask(?:_d)?$", "", base, flags=re.I)
        return stem.strip("_- "), "tint"

    m = re.match(r"^(.*?)(?:pbr)?_(d|n|r|s|e|t)$", base, flags=re.I)
    if m:
        code = m.group(2).lower()
        kind_map = {
            "d": "diffuse",
            "n": "normal",
            "r": "roughness",
            "s": "metalness",
            "e": "emissive",
            "t": "tint",
        }
        return m.group(1).strip("_- "), kind_map[code]

    # Alternate naming like Texture_Diffuse / Texture_Normal
    m2 = re.match(
        r"^(.*?)_(diffuse|albedo|normal|roughness|specular|metalness|metallic|emissive|ao)$",
        base,
        flags=re.I,
    )
    if m2:
        k = m2.group(2).lower()
        norm_map = {
            "diffuse": "diffuse",
            "albedo": "diffuse",
            "normal": "normal",
            "roughness": "roughness",
            "specular": "metalness",
            "metalness": "metalness",
            "metallic": "metalness",
            "emissive": "emissive",
            "ao": "ao",
        }
        return m2.group(1).strip("_- "), norm_map[k]
    return None


def classify_slot_role(stem: str, frame_slug: str = "") -> str:
    s = stem.lower()
    if "helm" in s or "head" in s:
        return "helmet"
    if "cloth" in s or "cape" in s or "skirt" in s or "syandana" in s or "veil" in s:
        return "cloth"
    if "shadow" in s:
        return "shadow"
    if any(k in s for k in ("wing", "arch", "lizzie", "extra", "acc", "armor", "legs", "tail", "gear", "flaps")):
        return "extras"
    if "body" in s or "torso" in s or "prime" in s:
        return "body"
    clean_s = re.sub(r"[^a-z0-9]+", "", s)
    clean_slug = re.sub(r"[^a-z0-9]+", "", frame_slug.lower())
    if clean_slug and clean_s in (clean_slug, f"tgen{clean_slug}"):
        return "body"
    return clean_s or "body"


def build_optimized_texture_sets(extract_dir: Path, tex_out_dir: Path, frame_slug: str = "") -> dict[str, dict[str, Any]]:
    """Discover InGameTextures & SourceTextures AO/Albedo, resize/synthesize missing channels, return per-slot info."""
    sets: dict[str, dict[str, str]] = {}
    ao_maps: dict[str, str] = {}
    source_albedo: dict[str, str] = {}

    for p in sorted(extract_dir.rglob("*")):
        if not p.is_file():
            continue
        parts_low = [x.lower() for x in p.parts]
        if "__macosx" in parts_low:
            continue
        if "sourcetextures" in parts_low:
            if p.stem.lower().endswith("_ao") and p.suffix.lower() in (".png", ".tga", ".jpg"):
                role = classify_slot_role(p.stem[:-3], frame_slug)
                ao_maps[role] = str(p)
            elif p.stem.lower().endswith("albedo") and p.suffix.lower() in (".png", ".tga", ".jpg"):
                role = classify_slot_role(p.stem[:-6], frame_slug)
                source_albedo[role] = str(p)
            continue

        parsed = classify_texture_file(p.name)
        if not parsed:
            continue
        stem, kind = parsed
        role = classify_slot_role(stem, frame_slug)
        slot_key = role if role in ("body", "helmet", "cloth", "shadow", "extras") else stem
        bucket = sets.setdefault(slot_key, {"_stem": stem})
        if kind not in bucket or "ingametextures" in parts_low:
            bucket[kind] = str(p)

    # Backfill diffuse from SourceTextures/*Albedo.png if missing in InGameTextures
    for slot_key, alb_path in source_albedo.items():
        if slot_key in sets and "diffuse" not in sets[slot_key]:
            sets[slot_key]["diffuse"] = alb_path

    # Ensure at least 'body' exists if single unnamed stem was used
    if "body" not in sets and len(sets) == 1:
        only_key = next(iter(sets.keys()))
        if only_key not in ("helmet",):
            sets["body"] = sets.pop(only_key)

    tex_out_dir.mkdir(parents=True, exist_ok=True)
    prepared: dict[str, dict[str, Any]] = {}

    for slot, paths in sets.items():
        if not any(k in paths for k in ("diffuse", "normal", "tint", "roughness", "metalness", "emissive")):
            continue
        max_dim = 1024 if slot == "body" else 512
        tint_dim = 512

        info: dict[str, Any] = {
            "stem": paths.get("_stem", slot),
            "hasDiffuse": "diffuse" in paths,
            "hasRoughness": "roughness" in paths,
            "hasMetalness": "metalness" in paths,
            "hasNormal": "normal" in paths,
            "hasEmissive": "emissive" in paths,
            "hasTint": "tint" in paths,
        }

        # Determine working target size from primary available map
        ref_size = (max_dim, max_dim)
        for cand in ("diffuse", "normal", "tint", "roughness"):
            if cand in paths:
                with Image.open(paths[cand]) as ref_im:
                    w, h = ref_im.size
                    scale = min(1.0, max_dim / max(w, h))
                    ref_size = (max(64, int(round(w * scale))), max(64, int(round(h * scale))))
                break

        # 1. Diffuse (_d) or AO-tinted neutral armor fallback (~58% luminance per DE guide)
        d_out = tex_out_dir / f"{slot}_d.png"
        if "diffuse" in paths:
            with Image.open(paths["diffuse"]) as im:
                im = im.convert("RGB")
                if im.size != ref_size:
                    im = im.resize(ref_size, Image.Resampling.LANCZOS)
                im.save(d_out, "PNG", optimize=True)
        else:
            base_im = Image.new("RGB", ref_size, (152, 156, 164))
            ao_path = ao_maps.get(slot) or ao_maps.get("body" if slot == "body" else "")
            if ao_path:
                with Image.open(ao_path) as ao:
                    ao_rgb = ao.convert("RGB").resize(ref_size, Image.Resampling.LANCZOS)
                    base_im = ImageChops.multiply(base_im, ao_rgb)
            base_im.save(d_out, "PNG", optimize=True)
        info["diffusePath"] = str(d_out)

        # 2. Normal (_n)
        if "normal" in paths:
            n_out = tex_out_dir / f"{slot}_n.png"
            with Image.open(paths["normal"]) as im:
                im = im.convert("RGB")
                if im.size != ref_size:
                    im = im.resize(ref_size, Image.Resampling.LANCZOS)
                im.save(n_out, "PNG", optimize=True)
            info["normalPath"] = str(n_out)

        # 3. Roughness (_r)
        r_out = tex_out_dir / f"{slot}_r.png"
        if "roughness" in paths:
            with Image.open(paths["roughness"]) as im:
                im = im.convert("L")
                if im.size != ref_size:
                    im = im.resize(ref_size, Image.Resampling.LANCZOS)
                im.save(r_out, "PNG", optimize=True)
        else:
            Image.new("L", ref_size, 118).save(r_out, "PNG", optimize=True)
        info["roughnessPath"] = str(r_out)

        # 4. Metalness (_s) — if missing, infer metallic sheen from TintMask Alpha channel (Accents)
        s_out = tex_out_dir / f"{slot}_s.png"
        if "metalness" in paths:
            with Image.open(paths["metalness"]) as im:
                im = im.convert("L")
                if im.size != ref_size:
                    im = im.resize(ref_size, Image.Resampling.LANCZOS)
                im.save(s_out, "PNG", optimize=True)
        elif "tint" in paths:
            with Image.open(paths["tint"]) as tm:
                rgba = tm.convert("RGBA").resize(ref_size, Image.Resampling.LANCZOS)
                alpha = rgba.getchannel("A")
                metal = alpha.point(lambda a: int(a * 0.85))
                metal.save(s_out, "PNG", optimize=True)
        else:
            Image.new("L", ref_size, 28).save(s_out, "PNG", optimize=True)
        info["metalnessPath"] = str(s_out)

        # 5. Emissive (_e)
        if "emissive" in paths:
            e_out = tex_out_dir / f"{slot}_e.png"
            e_size = (min(512, ref_size[0]), min(512, ref_size[1]))
            with Image.open(paths["emissive"]) as im:
                im = im.convert("RGB").resize(e_size, Image.Resampling.LANCZOS)
                # Ensure non-zero emissive signal only if texture isn't completely black
                if im.getextrema() != ((0, 0), (0, 0), (0, 0)):
                    im.save(e_out, "PNG", optimize=True)
                    info["emissivePath"] = str(e_out)

        # 6. TintMask (_t / RGBA) saved as lossless WebP for GLB binary injection
        if "tint" in paths:
            t_out = tex_out_dir / f"{slot}_t.webp"
            with Image.open(paths["tint"]) as im:
                rgba = im.convert("RGBA")
                tw, th = rgba.size
                tscale = min(1.0, tint_dim / max(tw, th))
                tsize = (max(64, int(round(tw * tscale))), max(64, int(round(th * tscale))))
                if rgba.size != tsize:
                    # Alpha is a fourth dye mask. Never premultiply the other masks by it.
                    rgba = Image.merge("RGBA", tuple(
                        channel.resize(tsize, Image.Resampling.LANCZOS) for channel in rgba.split()
                    ))
                rgba.save(t_out, "WEBP", lossless=True, exact=True)
            info["tintWebpPath"] = str(t_out)

        prepared[slot] = info

    return prepared


def write_blender_script(script_path: Path) -> None:
    script_path.write_text(
        r'''import bpy, glob, json, math, mathutils, os, sys

argv = sys.argv[sys.argv.index("--") + 1:]
cfg_path = argv[0]
with open(cfg_path, "r", encoding="utf-8") as f:
    cfg = json.load(f)

extract_dir = cfg["extractDir"]
tex_sets = cfg["textureSets"]
out_glb = cfg["outGlb"]
mesh_editable = cfg.get("meshEditable", True)

bpy.ops.wm.read_factory_settings(use_empty=True)

# Prefer top-level non-Closed FBX files; skip Triangulated/duplicates & proxy/cage helpers cleanly
raw_fbx = sorted([
    p for p in glob.glob(os.path.join(extract_dir, "**", "*.fbx"), recursive=True)
    if "__macosx" not in p.lower() and not any(x in os.path.basename(p).lower() for x in ("proxy", "cage", "collision", "lowpoly", "closed"))
])
non_tri_fbx = [p for p in raw_fbx if "triangulated" not in p.lower()]
all_fbx = non_tri_fbx if non_tri_fbx else raw_fbx
all_obj = sorted([
    p for p in glob.glob(os.path.join(extract_dir, "**", "*.obj"), recursive=True)
    if "__macosx" not in p.lower()
])

if all_fbx:
    for fbx_path in all_fbx:
        bpy.ops.import_scene.fbx(filepath=fbx_path, ignore_leaf_bones=True)
elif all_obj:
    for obj_path in all_obj:
        bpy.ops.wm.obj_import(filepath=obj_path)
else:
    raise RuntimeError("No FBX or OBJ mesh found inside archive")

# Convert armature-driven meshes cleanly and purge non-mesh bloat + FBX Take 001 actions
mesh_objs = [o for o in bpy.data.objects if o.type == "MESH"]
if not mesh_objs:
    raise RuntimeError("Imported scene contains zero mesh objects")

for act in list(bpy.data.actions):
    bpy.data.actions.remove(act)

for o in list(bpy.data.objects):
    if o.type == "MESH":
        o.animation_data_clear()
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
        for mod in list(o.modifiers):
            try:
                bpy.ops.object.modifier_apply(modifier=mod.name)
            except Exception:
                o.modifiers.remove(mod)
        if o.data.shape_keys:
            try:
                o.shape_key_clear()
            except Exception:
                pass
        o.select_set(False)
    else:
        bpy.data.objects.remove(o, do_unlink=True)

# Deterministically bake all object transforms (location/rotation/scale/delta) directly into mesh vertices
def bake_all_transforms():
    for o in bpy.data.objects:
        if o.type != "MESH":
            continue
        mw = o.matrix_world.copy()
        o.data = o.data.copy()
        o.data.transform(mw)
        o.data.update()
        o.matrix_basis.identity()
        o.delta_location = (0.0, 0.0, 0.0)
        o.delta_rotation_euler = (0.0, 0.0, 0.0)
        o.delta_scale = (1.0, 1.0, 1.0)
        o.location = (0.0, 0.0, 0.0)
        o.rotation_euler = (0.0, 0.0, 0.0)
        o.scale = (1.0, 1.0, 1.0)

bake_all_transforms()

# Auto-fix lying-down OBJ/FBX axes if model depth >> height
def compute_world_bounds():
    mn = mathutils.Vector((1e9, 1e9, 1e9))
    mx = mathutils.Vector((-1e9, -1e9, -1e9))
    for o in bpy.data.objects:
        if o.type != "MESH":
            continue
        for v in o.data.vertices:
            w = v.co
            mn.x = min(mn.x, w.x); mn.y = min(mn.y, w.y); mn.z = min(mn.z, w.z)
            mx.x = max(mx.x, w.x); mx.y = max(mx.y, w.y); mx.z = max(mx.z, w.z)
    return mn, mx

mn, mx = compute_world_bounds()
dx, dy, dz = mx.x - mn.x, mx.y - mn.y, mx.z - mn.z
if dz < dy * 0.72 and dy > 0.01:
    rot_m = mathutils.Matrix.Rotation(math.radians(90.0), 4, "X")
    for o in bpy.data.objects:
        if o.type == "MESH":
            o.data.transform(rot_m)
            o.data.update()
    mn, mx = compute_world_bounds()
    dx, dy, dz = mx.x - mn.x, mx.y - mn.y, mx.z - mn.z

# Center X/Y, place soles at Z=0, normalize standing height to ~1.85m cleanly in vertex coordinates
cx = (mn.x + mx.x) * 0.5
cy = (mn.y + mx.y) * 0.5
scale_f = 1.85 / max(dz, 1e-4)
norm_m = mathutils.Matrix.Scale(scale_f, 4) @ mathutils.Matrix.Translation((-cx, -cy, -mn.z))
for o in bpy.data.objects:
    if o.type == "MESH":
        o.data.transform(norm_m)
        o.data.update()

# Total tris count & gentle decimate ONLY if an extreme sculpt mesh exceeds 58,000 tris and editing is allowed
total_tris = sum(sum(max(0, len(p.vertices) - 2) for p in o.data.polygons) for o in bpy.data.objects if o.type == "MESH")
if mesh_editable and total_tris > 58000:
    ratio = max(0.25, 45000.0 / float(total_tris))
    for o in bpy.data.objects:
        if o.type == "MESH":
            mod = o.modifiers.new(name="WebOptDecimate", type="DECIMATE")
            mod.ratio = ratio
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier=mod.name)
    total_tris = sum(sum(max(0, len(p.vertices) - 2) for p in o.data.polygons) for o in bpy.data.objects if o.type == "MESH")

# Assign slots cleanly if mesh came without material (rare OBJ case)
for o in bpy.data.objects:
    if o.type == "MESH" and len(o.data.materials) == 0:
        guess = "helmet" if any(k in o.name.lower() for k in ("head", "helm")) else "body"
        mat = bpy.data.materials.get(guess) or bpy.data.materials.new(name=guess)
        o.data.materials.append(mat)

def pick_tex_slot(mat_name, obj_hints):
    text = (mat_name + " " + obj_hints).lower()
    if any(k in text for k in ("helm", "head")) and "helmet" in tex_sets:
        return "helmet"
    if "shadow" in text and "shadow" in tex_sets:
        return "shadow"
    if any(k in text for k in ("cloth", "cape", "skirt", "veil", "syandana")) and "cloth" in tex_sets:
        return "cloth"
    if any(k in text for k in ("extra", "wing", "legs", "armor", "lizzie", "tail", "acc")) and "extras" in tex_sets:
        return "extras"
    if "body" in tex_sets:
        return "body"
    # Fuzzy match by stem token
    for k, v in tex_sets.items():
        if k.lower() in text or v.get("stem", "").lower() in text:
            return k
    return next(iter(tex_sets.keys()), None)

mat_slot_map = {}
for o in bpy.data.objects:
    if o.type != "MESH":
        continue
    for slot in o.material_slots:
        if slot.material and slot.material.name not in mat_slot_map:
            mat_slot_map[slot.material.name] = pick_tex_slot(slot.material.name, o.name)

def load_img(path, colorspace):
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = colorspace
    return img

mat_meta = {}
for mat in bpy.data.materials:
    if not mat.users:
        continue
    slot_key = mat_slot_map.get(mat.name) or pick_tex_slot(mat.name, "")
    tinfo = tex_sets.get(slot_key) if slot_key else None
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    if tinfo:
        if tinfo.get("diffusePath"):
            dn = nt.nodes.new("ShaderNodeTexImage")
            dn.image = load_img(tinfo["diffusePath"], "sRGB")
            nt.links.new(dn.outputs["Color"], bsdf.inputs["Base Color"])
        if tinfo.get("roughnessPath"):
            rn = nt.nodes.new("ShaderNodeTexImage")
            rn.image = load_img(tinfo["roughnessPath"], "Non-Color")
            nt.links.new(rn.outputs["Color"], bsdf.inputs["Roughness"])
        if tinfo.get("metalnessPath"):
            sn = nt.nodes.new("ShaderNodeTexImage")
            sn.image = load_img(tinfo["metalnessPath"], "Non-Color")
            nt.links.new(sn.outputs["Color"], bsdf.inputs["Metallic"])
        if tinfo.get("normalPath"):
            nn = nt.nodes.new("ShaderNodeTexImage")
            nn.image = load_img(tinfo["normalPath"], "Non-Color")
            nm = nt.nodes.new("ShaderNodeNormalMap")
            nt.links.new(nn.outputs["Color"], nm.inputs["Color"])
            nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
        if tinfo.get("emissivePath"):
            en = nt.nodes.new("ShaderNodeTexImage")
            en.image = load_img(tinfo["emissivePath"], "sRGB")
            nt.links.new(en.outputs["Color"], bsdf.inputs["Emission Color"])
            bsdf.inputs["Emission Strength"].default_value = 2.1
        mat_meta[mat.name] = {
            "slot": slot_key,
            "tintWebpPath": tinfo.get("tintWebpPath", ""),
            "fullPbr": bool(tinfo.get("hasDiffuse") and (tinfo.get("hasRoughness") or tinfo.get("hasMetalness"))),
        }

bpy.ops.export_scene.gltf(
    filepath=out_glb,
    export_format="GLB",
    export_image_format="WEBP",
    export_image_quality=84,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
    export_normals=True,
    export_tangents=False,
    export_animations=False,
    export_materials="EXPORT",
    export_unused_images=False,
)

stats = {
    "tris": total_tris,
    "materials": mat_meta,
    "glbBytes": os.path.getsize(out_glb),
}
with open(cfg["statsOut"], "w", encoding="utf-8") as sf:
    json.dump(stats, sf)
''',
        encoding="utf-8",
    )


def inject_tintmasks_into_glb(glb_path: Path, mat_meta: dict[str, dict[str, Any]]) -> int:
    """Append lossless RGBA WebP TintMask images into GLB BIN and bind via material.extras.wfTintTexture."""
    raw = glb_path.read_bytes()
    magic, version, total_len = struct.unpack("<3I", raw[:12])
    if magic != 0x46546C67:
        raise ValueError("Invalid GLB magic")

    j_len, j_type = struct.unpack("<2I", raw[12:20])
    gltf = json.loads(raw[20 : 20 + j_len].decode("utf-8"))
    b_hdr = 20 + j_len
    b_len, b_type = struct.unpack("<2I", raw[b_hdr : b_hdr + 8])
    bin_data = bytearray(raw[b_hdr + 8 : b_hdr + 8 + b_len])

    # Pad existing bin_data to 4-byte boundary cleanly
    while len(bin_data) % 4 != 0:
        bin_data.append(0)

    ext_used = gltf.setdefault("extensionsUsed", [])
    if "EXT_texture_webp" not in ext_used:
        ext_used.append("EXT_texture_webp")
    ext_req = gltf.setdefault("extensionsRequired", [])
    if "EXT_texture_webp" not in ext_req:
        ext_req.append("EXT_texture_webp")

    buffer_views = gltf.setdefault("bufferViews", [])
    images = gltf.setdefault("images", [])
    textures = gltf.setdefault("textures", [])
    samplers = gltf.setdefault("samplers", [])
    if not samplers:
        samplers.append({"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497})

    webp_cache: dict[str, int] = {}
    injected = 0

    for mat in gltf.get("materials", []):
        mname = mat.get("name", "")
        meta = mat_meta.get(mname)
        if not meta:
            continue
        extras = mat.setdefault("extras", {})
        extras["wfSlot"] = meta.get("slot", "body")
        extras["wfFullPbr"] = bool(meta.get("fullPbr", False))

        tpath = meta.get("tintWebpPath") or ""
        if not tpath or not os.path.exists(tpath):
            continue

        if tpath not in webp_cache:
            img_bytes = Path(tpath).read_bytes()
            offset = len(bin_data)
            bin_data.extend(img_bytes)
            while len(bin_data) % 4 != 0:
                bin_data.append(0)
            bv_idx = len(buffer_views)
            buffer_views.append({"buffer": 0, "byteOffset": offset, "byteLength": len(img_bytes)})
            img_idx = len(images)
            images.append({"bufferView": bv_idx, "mimeType": "image/webp", "name": f"Tint_{extras['wfSlot']}"})
            tex_idx = len(textures)
            textures.append({
                "sampler": 0,
                "extensions": {"EXT_texture_webp": {"source": img_idx}},
            })
            webp_cache[tpath] = tex_idx
            injected += 1

        extras["wfTintTexture"] = webp_cache[tpath]

    if gltf.get("buffers"):
        gltf["buffers"][0]["byteLength"] = len(bin_data)

    json_bytes = bytearray(json.dumps(gltf, separators=(",", ":")).encode("utf-8"))
    while len(json_bytes) % 4 != 0:
        json_bytes.append(0x20)

    out = bytearray()
    new_total = 12 + 8 + len(json_bytes) + 8 + len(bin_data)
    out.extend(struct.pack("<3I", 0x46546C67, 2, new_total))
    out.extend(struct.pack("<2I", len(json_bytes), 0x4E4F534A))
    out.extend(json_bytes)
    out.extend(struct.pack("<2I", len(bin_data), 0x004E4942))
    out.extend(bin_data)
    glb_path.write_bytes(out)
    return injected


def process_one_frame(
    entry: FrameEntry,
    work_root: Path,
    out_models_dir: Path,
    blender_exe: str,
    blender_script: Path,
    keep_cache: bool,
) -> dict[str, Any]:
    out_glb = out_models_dir / f"{entry.slug}.glb"
    frame_work = work_root / entry.slug
    extract_dir = frame_work / "extracted"
    tex_dir = frame_work / "opt_tex"
    zip_path = frame_work / f"{entry.slug}.zip"

    try:
        frame_work.mkdir(parents=True, exist_ok=True)
        if not zip_path.exists():
            req = urllib.request.Request(entry.zip_url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=120) as resp, open(zip_path, "wb") as f:
                shutil.copyfileobj(resp, f)

        if extract_dir.exists():
            shutil.rmtree(extract_dir)
        extract_dir.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(zip_path) as zf:
            zf.extractall(extract_dir)

        tex_sets = build_optimized_texture_sets(extract_dir, tex_dir, entry.slug)
        cfg_path = frame_work / "cfg.json"
        stats_path = frame_work / "stats.json"
        cfg_path.write_text(
            json.dumps({
                "extractDir": str(extract_dir),
                "textureSets": tex_sets,
                "outGlb": str(out_glb),
                "statsOut": str(stats_path),
                "meshEditable": entry.mesh_editable,
            }),
            encoding="utf-8",
        )

        proc = subprocess.run(
            [blender_exe, "-b", "--python", str(blender_script), "--", str(cfg_path)],
            capture_output=True,
            text=True,
            timeout=180,
        )
        if proc.returncode != 0 or not out_glb.exists():
            return {
                "slug": entry.slug,
                "name": entry.name,
                "ok": False,
                "error": (proc.stderr or proc.stdout)[-800:],
            }

        stats = json.loads(stats_path.read_text(encoding="utf-8"))
        injected = inject_tintmasks_into_glb(out_glb, stats.get("materials", {}))
        final_bytes = out_glb.stat().st_size

        has_full_pbr = any(m.get("fullPbr") for m in stats.get("materials", {}).values())
        return {
            "slug": entry.slug,
            "name": entry.name,
            "ok": True,
            "tris": stats.get("tris", 0),
            "bytes": final_bytes,
            "slots": sorted({m.get("slot", "body") for m in stats.get("materials", {}).values()}),
            "tintMasks": injected,
            "fullPbr": has_full_pbr,
            "note": entry.note,
            "zipUrl": entry.zip_url,
        }
    except Exception as exc:
        return {
            "slug": entry.slug,
            "name": entry.name,
            "ok": False,
            "error": str(exc),
        }
    finally:
        if not keep_cache and frame_work.exists():
            shutil.rmtree(frame_work, ignore_errors=True)
        elif extract_dir.exists():
            # Clean extracted large files even when caching ZIP
            shutil.rmtree(extract_dir, ignore_errors=True)
            if tex_dir.exists():
                shutil.rmtree(tex_dir, ignore_errors=True)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo-root", default=os.getcwd())
    parser.add_argument("--work-dir", default=r"scratch\tennogen_work")
    parser.add_argument("--blender", default=DEFAULT_BLENDER)
    parser.add_argument("--only", help="Comma-separated slugs/names filter")
    parser.add_argument("--workers", type=int, default=3)
    parser.add_argument("--keep-cache", action="store_true")
    parser.add_argument("--skip-existing", action="store_true")
    args = parser.parse_args()

    repo = Path(args.repo_root).resolve()
    work_root = (repo / args.work_dir).resolve() if not Path(args.work_dir).is_absolute() else Path(args.work_dir)
    out_models = repo / "public" / "models" / "tennogen"
    out_models.mkdir(parents=True, exist_ok=True)
    work_root.mkdir(parents=True, exist_ok=True)

    blender_script = work_root / "blender_worker.py"
    write_blender_script(blender_script)

    entries = fetch_official_warframe_list()
    if args.only:
        filters = {x.strip().lower() for x in args.only.split(",") if x.strip()}
        entries = [e for e in entries if e.slug in filters or e.name.lower() in filters]

    if args.skip_existing:
        entries = [e for e in entries if not (out_models / f"{e.slug}.glb").exists()]

    print(f"Found {len(entries)} Warframe TennoGen base packages to process.")
    results: list[dict[str, Any]] = []

    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futs = [
            pool.submit(process_one_frame, e, work_root, out_models, args.blender, blender_script, args.keep_cache)
            for e in entries
        ]
        for fut in concurrent.futures.as_completed(futs):
            res = fut.result()
            results.append(res)
            status = "OK" if res.get("ok") else "FAIL"
            detail = f"{res.get('bytes',0)//1024}KB tris={res.get('tris',0)} pbr={res.get('fullPbr')} tints={res.get('tintMasks')}" if res.get("ok") else res.get("error", "")[:120]
            print(f"[{len(results)}/{len(entries)}] {status} {res['slug']}: {detail}", flush=True)

    results.sort(key=lambda r: r["name"])
    manifest_path = repo / "src" / "data" / "tennogenFrames.json"
    ok_rows = [r for r in results if r.get("ok")]

    # Merge if --only/--skip-existing was used so manifest retains existing OK entries
    if (args.only or args.skip_existing) and manifest_path.exists():
        try:
            prev = json.loads(manifest_path.read_text(encoding="utf-8"))
            by_slug = {f["slug"]: f for f in prev.get("frames", [])}
            for r in ok_rows:
                by_slug[r["slug"]] = r
            ok_rows = sorted(by_slug.values(), key=lambda r: r["name"])
        except Exception:
            pass

    manifest = {
        "sourceUrl": CONTENT_FILES_URL,
        "contentPolicyUrl": "https://www.warframe.com/contentpolicy",
        "licenseSummary": "Official Digital Extremes base Warframe TennoGen example meshes rendered on a non-commercial fan knowledge base under Warframe Content Policy (view-only, non-commercial, third-party creator skins excluded).",
        "totalConverted": len(ok_rows),
        "frames": ok_rows,
    }
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
    fails = [r for r in results if not r.get("ok")]
    print(f"Done: {len(ok_rows)} OK, {len(fails)} FAILED. Total GLB size: {sum(r.get('bytes',0) for r in ok_rows)/(1024*1024):.1f} MB")
    if fails:
        for f in fails:
            print("FAILED:", f["slug"], f.get("error"))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
