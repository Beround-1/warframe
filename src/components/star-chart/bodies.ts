import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Destination } from './origin';
import { atlasTextures, displayColor, globeMaterial, halo } from './surface';
import { withBase } from '../../utils/url';

export function randomSequence(seed: number) {
	return () => {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 4294967296;
	};
}

export function releaseScene(root: THREE.Object3D) {
	root.traverse((obj) => {
		if (obj instanceof THREE.InstancedMesh) obj.dispose();
		if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
			obj.geometry.dispose();
			const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
			for (const mat of materials) mat.dispose();
		}
	});
}

function ringSystem(textures: ReturnType<typeof atlasTextures>) {
	const geo = new THREE.RingGeometry(1.21, 2.12, 144);
	const coord = new THREE.Vector3();
	const uv = geo.getAttribute('uv');
	const pos = geo.getAttribute('position');
	for (let i = 0; i < pos.count; i++) {
		const r = coord.fromBufferAttribute(pos, i).length();
		uv.setXY(i, (r - 1.21) / 0.91, 0.5);
	}
	const ring = new THREE.Mesh(
		geo,
		new THREE.MeshBasicMaterial({
			map: textures.map('planets/saturn_ring.png'),
			color: 0xfff2d0,
			side: THREE.DoubleSide,
			transparent: true,
			depthWrite: false,
			opacity: 0.94,
			forceSinglePass: true,
		})
	);
	ring.rotation.order = 'ZXY';
	ring.rotation.x = 1.26;
	ring.rotation.z = 0.33;
	const rng = randomSequence(5751);
	const ice = [];
	for (let i = 0; i < 6200; i++) {
		const a = rng() * Math.PI * 2;
		const r = 1.23 + rng() * 0.86;
		if (r > 1.72 && r < 1.81) continue;
		ice.push(Math.cos(a) * r, Math.sin(a) * r, (rng() - 0.5) * 0.035);
	}
	const grit = new THREE.BufferGeometry();
	grit.setAttribute('position', new THREE.Float32BufferAttribute(ice, 3));
	const particles = new THREE.Points(
		grit,
		new THREE.PointsMaterial({
			color: 0xffe8b5,
			size: 1.15,
			transparent: true,
			opacity: 0.44,
			depthWrite: false,
			sizeAttenuation: false,
		})
	);
	ring.add(particles);
	return ring;
}

function iceRingSystem() {
	const geo = new THREE.RingGeometry(1.26, 1.54, 112);
	const ring = new THREE.Mesh(
		geo,
		new THREE.MeshBasicMaterial({
			color: 0xa2e1ff,
			side: THREE.DoubleSide,
			transparent: true,
			depthWrite: false,
			opacity: 0.24,
			forceSinglePass: true,
		})
	);
	ring.rotation.order = 'ZXY';
	ring.rotation.x = 1.48;
	ring.rotation.z = 0.12;
	return ring;
}

function surfaceGeometry(id?: string) {
	const geometry = new THREE.SphereGeometry(1, 84, 56);
	const strength: Record<string, number> = {
		Deimos: 0.1,
		Phobos: 0.105,
		Ceres: 0.044,
		Lua: 0.022,
		'Kuva Fortress': 0.16,
	};
	const amount = id ? strength[id] : 0;
	if (!amount) return geometry;
	const v = new THREE.Vector3();
	const positions = geometry.getAttribute('position');
	for (let i = 0; i < positions.count; i++) {
		v.fromBufferAttribute(positions, i);
		const ridge =
			Math.sin(v.x * 6 + v.z * 3) * Math.cos(v.y * 7 - v.x * 2) +
			Math.sin(v.z * 17 + v.x * 11) * Math.cos(v.y * 14) * 0.38;
		v.multiplyScalar(1 + amount * ridge);
		if (id === 'Phobos' || id === 'Kuva Fortress') v.y *= 0.72;
		positions.setXYZ(i, v.x, v.y, v.z);
	}
	geometry.computeVertexNormals();
	return geometry;
}

// Shattered lunar plates cling close inside the Lua Orokin containment rings.
function fragments(seed: number, count: number) {
	const random = randomSequence(seed);
	const geometry = new THREE.DodecahedronGeometry();
	const rock = new THREE.MeshStandardMaterial({
		roughness: 0.72,
		metalness: 0.24,
		flatShading: true,
	});
	const dust = new THREE.InstancedMesh(geometry, rock, count);
	const item = new THREE.Object3D();
	for (let i = 0; i < count; i++) {
		const angle = random() * Math.PI * 2;
		const dist = 0.99 + random() ** 1.7 * 0.15;
		item.position
			.set(Math.cos(angle), (random() - 0.5) * 1.1, Math.sin(angle))
			.normalize()
			.multiplyScalar(dist);
		const sz = 0.008 + random() ** 3 * 0.032;
		item.scale.set(sz, sz * 1.35, sz * 0.68);
		item.lookAt(0, 0, 0);
		item.rotateZ(random() * 0.47);
		item.updateMatrix();
		dust.setMatrixAt(i, item.matrix);
		dust.setColorAt(i, new THREE.Color(i % 7 === 2 ? 0xe5be7a : 0xb2bcc8));
	}
	return dust;
}

function growths(group: THREE.Group) {
	const random = randomSequence(731);
	const glow = new THREE.MeshBasicMaterial({ color: 0xff6f15 });
	const crust = new THREE.MeshStandardMaterial({ color: 0x642925, roughness: 0.55 });
	const offset = new THREE.Vector3();
	for (let i = 0; i < 19; i++) {
		const angle = i * 2.4;
		const length = 0.43 + random() * 0.64;
		const points = Array.from({ length: 12 }, (_, j) => {
			const t = j / 11,
				a = angle + t * 2.1;
			return new THREE.Vector3(
				0.55 + t * length,
				Math.sin(a) * (0.72 - 0.4 * t) - t * 0.49 + 0.13 * Math.sin(t * 7 + angle * 0.4),
				Math.cos(a) * (0.78 - 0.27 * t)
			);
		});
		const curve = new THREE.CatmullRomCurve3(points);
		const pipe = new THREE.TubeGeometry(curve, 26, i % 4 === 1 ? 0.019 : 0.03 + random() * 0.08, 8);
		const positions = pipe.getAttribute('position');
		for (let j = 0; j <= 26; j++) {
			const center = curve.getPointAt(j / 26);
			for (let k = 0; k < 9; k++) {
				const v = j * 9 + k;
				offset
					.fromBufferAttribute(positions, v)
					.sub(center)
					.multiplyScalar((1 - j / 26) ** 1.25)
					.add(center);
				positions.setXYZ(v, offset.x, offset.y, offset.z);
			}
		}
		group.add(new THREE.Mesh(pipe, i % 4 === 1 ? glow : crust));
	}
	return glow;
}

const modelLoader = new GLTFLoader();

export function createBody(
	body: Destination | null,
	textures: ReturnType<typeof atlasTextures>,
	refresh: () => void
) {
	const id = body?.id;
	const root = new THREE.Group();
	const solid = new THREE.Group();
	const portal = body?.map === '';
	const haze = halo(body?.rim ?? '#ffc76a', !body ? 'sol' : portal ? 'portal' : 'rim');
	const skin = portal ? null : globeMaterial(body, textures);
	root.add(haze, solid);
	if (skin) {
		const core = new THREE.Mesh(surfaceGeometry(id), skin);
		if (id === 'Kuva Fortress') core.scale.setScalar(0.84);
		solid.add(core);
	}
	const rings = id === 'Saturn' ? ringSystem(textures) : null;
	if (rings) solid.add(rings);
	if (id === 'Uranus') solid.add(iceRingSystem());
	if (id === 'Lua') solid.add(fragments(353, 110));
	const tendrils = id === 'Deimos' ? growths(solid) : null;
	let disposed = false;
	let moodMat: THREE.MeshStandardMaterial | null = null;
	const attachModel = (
		path: string,
		scaleTarget: number,
		rot: [number, number, number],
		onMat?: (mat: THREE.MeshStandardMaterial) => void
	) => {
		modelLoader.load(
			withBase(path),
			({ scene }) => {
				if (disposed) {
					releaseScene(scene);
					return;
				}
				const box = new THREE.Box3().setFromObject(scene);
				const size = box.getSize(new THREE.Vector3());
				scene.position.sub(box.getCenter(new THREE.Vector3()));
				const hull = new THREE.Group();
				hull.add(scene);
				hull.scale.setScalar(scaleTarget / Math.max(size.x, size.y, size.z));
				hull.rotation.set(rot[0], rot[1], rot[2]);
				hull.traverse((mesh) => {
					if (!(mesh instanceof THREE.Mesh) || !(mesh.material instanceof THREE.MeshStandardMaterial)) return;
					onMat?.(mesh.material);
				});
				solid.add(hull);
				refresh();
			},
			undefined,
			() => {
				/* Keep the celestial node navigable if an optional mesh fails to load. */
			}
		);
	};
	const flotilla = new THREE.Group();
	if (id === 'Earth' || id === 'Venus' || id === 'Saturn') {
		root.add(flotilla);
		modelLoader.load(
			withBase('/models/solar_relay.glb'),
			({ scene }) => {
				if (disposed) return releaseScene(scene);
				scene.scale.setScalar(0.21);
				scene.rotation.set(0.4, 0.6, 0.28);
				flotilla.add(scene);
				const ship = new THREE.Mesh(
					new THREE.ConeGeometry(0.025, 0.17, 5),
					new THREE.MeshStandardMaterial({ color: 0x91cfe6, emissive: 0x16406c })
				);
				ship.rotation.z = -1.1;
				ship.position.set(0.22, -0.12, 0.05);
				flotilla.add(ship);
				refresh();
			},
			undefined,
			() => {}
		);
	}
	if (id === 'Zariman') {
		attachModel('/models/zariman.glb', 2.08, [0.16, -0.78, -0.46], (mat) => {
			if (mat.name === 'ZarimanStone') {
				mat.color.set(0x323e4d);
				mat.metalness = 0.56;
				mat.roughness = 0.38;
			} else if (mat.name === 'OrokinGold') {
				mat.color.set(0xd9b368);
				mat.metalness = 0.78;
				mat.roughness = 0.24;
			} else if (mat.name === 'OrokinSteel') {
				mat.color.set(0x7c8c9e);
				mat.metalness = 0.72;
				mat.roughness = 0.28;
			}
		});
	} else if (id === 'Duviri') {
		attachModel('/models/duviri.glb', 1.9, [0.34, -0.45, -0.08], (mat) => {
			if (mat.name === 'DuviriBronze') {
				mat.color.set(0x28323b);
				mat.metalness = 0.38;
				mat.roughness = 0.62;
			} else if (mat.name === 'DuviriMarble') {
				mat.color.set(0xd6dce2);
				mat.roughness = 0.42;
			} else if (mat.name === 'DuviriGold') {
				mat.color.set(0xe4b86a);
				mat.metalness = 0.78;
				mat.roughness = 0.24;
			} else if (mat.name === 'DuviriSpiral') {
				moodMat = mat;
			}
		});
	} else if (id === 'Void') {
		attachModel('/models/void_tower.glb', 1.78, [0.22, -0.42, -0.14], (mat) => {
			if (mat.name === 'OrokinWhite') {
				mat.color.set(0xe0e6ec);
				mat.roughness = 0.36;
			} else if (mat.name === 'OrokinGold') {
				mat.color.set(0xe0b76a);
				mat.metalness = 0.82;
				mat.roughness = 0.22;
			}
		});
	} else if (id === 'Kuva Fortress') {
		attachModel('/models/kuva_bastion.glb', 2.02, [0.16, -0.25, -0.18], (mat) => {
			if (mat.name === 'GrineerIron') {
				mat.color.set(0x3a3e44);
				mat.metalness = 0.74;
				mat.roughness = 0.42;
			}
		});
	} else if (id === 'Lua') {
		attachModel('/models/lua_rings.glb', 2.24, [0.18, 0.25, -0.12]);
	}
	if (id === 'Void') haze.scale.set(2.1, 1.35, 1);
	if (id === 'Deimos') {
		solid.rotation.z = -0.48;
		haze.scale.setScalar(1.39);
	}
	if (id === 'Earth') solid.rotation.y = -1.48;
	if (id === 'Jupiter') solid.rotation.z = -0.13;
	if (id === 'Uranus') solid.rotation.z = 1.23;
	const start = solid.rotation.clone();
	let lastColor: string | undefined;
	return {
		root,
		animate(time: number, spin: number, tilt: number, focus: number, x: number, phaseColor?: string, y = 0) {
			if (rings) {
				rings.children[0].visible = focus > 0.3;
				rings.children[0].rotation.z = time * 0.08;
			}
			flotilla.visible = focus > 0.5;
			const path = time * 0.086 + 0.67;
			flotilla.position.set(Math.sin(path) * 1.39, Math.cos(path) * 0.58 + 0.27, Math.cos(path) * 1.55);
			flotilla.rotation.y = time * 0.19;
			const drift =
				portal || id === 'Saturn' || id === 'Deimos'
					? Math.sin(time * 0.26) * 0.16
					: time * (id === 'Earth' ? 0.028 : 0.047);
			solid.rotation.y = start.y + drift + spin;
			solid.rotation.x = start.x + tilt;
			if (skin) {
				skin.uniforms.time.value = time;
				// Retain a lit crescent in overview and a broad three-quarter key at every destination.
				skin.uniforms.key.value.set(
					THREE.MathUtils.lerp(
						-x / Math.max(1, Math.hypot(x, y)),
						-0.66 + 0.13 * Math.sin(time * 0.11),
						focus
					),
					THREE.MathUtils.lerp(-y / Math.max(1, Math.hypot(x, y)), 0.47, focus),
					0.29 + focus * 0.22
				);
			}
			haze.material.uniforms.time.value = time;
			if (phaseColor) {
				const tint = haze.material.uniforms.tint;
				if (lastColor !== phaseColor) {
					tint.value = displayColor(phaseColor);
					lastColor = phaseColor;
					tendrils?.color.set(phaseColor);
					if (moodMat) {
						moodMat.color.set(phaseColor);
						moodMat.emissive.set(phaseColor);
					}
					if (skin) skin.uniforms.rim.value = tint.value;
				}
			}
		},
		dispose() {
			disposed = true;
		},
	};
}
