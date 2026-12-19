import { defaults, type Styling } from '../utils/studio';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader, type GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type ArsenalFrameId = string;

export interface FashionPalette {
	primary: string;
	secondary: string;
	tertiary: string;
	accents: string;
	emissive: string;
	tintStrength: number; // 0 = raw original DE PBR, 1 = 4-channel TintMask Fashion Frame
}

export interface ArsenalPreset extends FashionPalette {
	id: string;
	label: string;
}

export const FRAME_DEFAULT_PALETTES: Record<string, FashionPalette> = {
	excalibur: {
		primary: '#c9cfd8',
		secondary: '#252c38',
		tertiary: '#6e7b8b',
		accents: '#9ea8b6',
		emissive: '#38d9f5',
		tintStrength: 0,
	},
	mag: {
		primary: '#3c718f',
		secondary: '#1d2633',
		tertiary: '#596e82',
		accents: '#c5d4e2',
		emissive: '#42e8ff',
		tintStrength: 0,
	},
	volt: {
		primary: '#273d70',
		secondary: '#cfd6e2',
		tertiary: '#455168',
		accents: '#a4b2c4',
		emissive: '#4dc2ff',
		tintStrength: 0,
	},
};

export const FALLBACK_SCULPT_PALETTE: FashionPalette = {
	primary: '#8f9aa8',
	secondary: '#242b36',
	tertiary: '#4d5868',
	accents: '#d1b060',
	emissive: '#4be3ff',
	tintStrength: 0.92,
};

export const FASHION_PRESETS: ArsenalPreset[] = [
	{
		id: 'original',
		label: 'Оригинал',
		primary: '#c9cfd8',
		secondary: '#252c38',
		tertiary: '#6e7b8b',
		accents: '#b4c0ce',
		emissive: '#4be3ff',
		tintStrength: 0,
	},
	{
		id: 'orokin-prime',
		label: 'Орокин Прайм',
		primary: '#ece8df',
		secondary: '#1e232d',
		tertiary: '#7e8999',
		accents: '#d9b44a',
		emissive: '#5ce1ff',
		tintStrength: 1,
	},
	{
		id: 'umbra',
		label: 'Умбра',
		primary: '#1f232c',
		secondary: '#11141a',
		tertiary: '#3a4250',
		accents: '#cca44b',
		emissive: '#ff4d6d',
		tintStrength: 1,
	},
	{
		id: 'void',
		label: 'Бездна',
		primary: '#274657',
		secondary: '#101b24',
		tertiary: '#4c6f82',
		accents: '#86f3d8',
		emissive: '#6bf7cf',
		tintStrength: 1,
	},
	{
		id: 'grineer',
		label: 'Гринир',
		primary: '#596146',
		secondary: '#242821',
		tertiary: '#7d563c',
		accents: '#bf8e46',
		emissive: '#ff7b29',
		tintStrength: 1,
	},
	{
		id: 'stalker',
		label: 'Сталкер',
		primary: '#161820',
		secondary: '#0a0b10',
		tertiary: '#2b303c',
		accents: '#8f1624',
		emissive: '#ff2438',
		tintStrength: 1,
	},
	{
		id: 'infested',
		label: 'Заражённый',
		primary: '#42182d',
		secondary: '#171019',
		tertiary: '#7c5c69',
		accents: '#d19b47',
		emissive: '#59f269',
		tintStrength: 1,
	},
];

export type ArsenalCameraView = 'full' | 'head' | 'back';
export type ArsenalAttachmentKind = 'syandana' | 'blade';

export interface ArsenalStageHandle {
	style: (config: Styling) => void;
	capture: (width: number, height: number) => HTMLCanvasElement;

	setFrame: (slug: string, options?: { preferRawPbr?: boolean }) => void;
	setColors: (palette: FashionPalette) => void;
	setAutoSpin: (enabled: boolean) => void;
	resetCamera: () => void;
	setPortrait: (enabled: boolean) => void;
	setCameraView: (view: ArsenalCameraView) => void;
	setAttachment: (kind: ArsenalAttachmentKind, enabled: boolean) => void;
	dispose: () => void;
}

export interface MountArsenalStageOptions {
	host: HTMLElement;
	baseUrl: string;
	initialFrame: string;
	studio?: boolean;
	onFrameLoaded?: (slug: string) => void;
	onLoadProgress?: (pct: number | null) => void;
	onError?: (err: unknown) => void;
	onFallback?: () => void;
}

interface FashionUniformBlock {
	wfTint0: { value: THREE.Color };
	wfTint1: { value: THREE.Color };
	wfTint2: { value: THREE.Color };
	wfTint3: { value: THREE.Color };
	wfTintMix: { value: number };
}

function joinBase(baseUrl: string, path: string): string {
	const b = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
	return `${b}${path.replace(/^\/+/, '')}`;
}

function prefersReducedMotion(): boolean {
	if (typeof window === 'undefined') return false;
	if (document.documentElement.dataset.wfMotion === 'off') return true;
	return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

function isCompactViewport(): boolean {
	if (typeof window === 'undefined') return false;
	return window.innerWidth <= 820 || (navigator.maxTouchPoints > 0 && window.innerWidth <= 1024);
}

function createSoftGlowTexture(): THREE.CanvasTexture {
	const canvas = document.createElement('canvas');
	canvas.width = 64;
	canvas.height = 64;
	const ctx = canvas.getContext('2d');
	if (ctx) {
		const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
		grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
		grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.72)');
		grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
		ctx.fillStyle = grad;
		ctx.fillRect(0, 0, 64, 64);
	}
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	return tex;
}

function installTintShader(mat: THREE.MeshStandardMaterial, shared: FashionUniformBlock): void {
	const tintMap = mat.userData?.wfTintMap as THREE.Texture | undefined;
	if (!tintMap || mat.userData.__wfShaderPatched) return;
	mat.userData.__wfShaderPatched = true;
	mat.customProgramCacheKey = () => 'wf-tennogen-tint-v3';

	mat.onBeforeCompile = (shader) => {
		shader.uniforms.wfTintMap = { value: tintMap };
		shader.uniforms.wfTint0 = shared.wfTint0;
		shader.uniforms.wfTint1 = shared.wfTint1;
		shader.uniforms.wfTint2 = shared.wfTint2;
		shader.uniforms.wfTint3 = shared.wfTint3;
		shader.uniforms.wfTintMix = shared.wfTintMix;

		shader.fragmentShader =
			`
			uniform sampler2D wfTintMap;
			uniform vec3 wfTint0;
			uniform vec3 wfTint1;
			uniform vec3 wfTint2;
			uniform vec3 wfTint3;
			uniform float wfTintMix;
			` + shader.fragmentShader;

		// Packed TennoGen energy maps can have a bright green utility channel.
		// Use the red mask for intensity and the chosen energy colour for hue.
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <emissivemap_fragment>',
			`#ifdef USE_EMISSIVEMAP
				totalEmissiveRadiance *= texture2D(emissiveMap, vEmissiveMapUv).r;
			#endif`
		);

		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <map_fragment>',
			`
			#include <map_fragment>
			#ifdef USE_MAP
				vec4 wfTm = texture2D(wfTintMap, vMapUv);
				// Older WebP exports lost unassociated RGB in fully transparent texels.
    // Approximate these zones from the neutral albedo, preserving available masks.
    float tone = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722));
    vec3 inferred = mix(wfTint1,wfTint2,smoothstep(.025,.082,tone));
    inferred = mix(inferred,wfTint0,smoothstep(.11,.175,tone));
    // Neutral fallback textures have a constant blue-grey base, not gold trim.
    if (distance(diffuseColor.rgb, vec3(.319,.332,.371)) < .014) {
        inferred = wfTint2;
    } else {
        inferred = mix(inferred,wfTint3,smoothstep(.22,.29,tone));
    }
    vec3 wfTintCol = vec3(1.0);
				wfTintCol = mix(wfTintCol, wfTint0, wfTm.r);
				wfTintCol = mix(wfTintCol, wfTint1, wfTm.g);
				wfTintCol = mix(wfTintCol, wfTint2, wfTm.b);
				wfTintCol = mix(wfTintCol, wfTint3, wfTm.a);
				float wfMaskCov = clamp(wfTm.r + wfTm.g + wfTm.b + wfTm.a, 0.0, 1.0);
				// Compensate Warframe DE neutral ~0.55 base albedo luminance for tinted plates
				vec3 wfBoosted = mix(inferred, wfTintCol, wfMaskCov) * 1.48;
				diffuseColor.rgb *= mix(vec3(1.0), wfBoosted, wfTintMix);
			#endif
			`
		);
	};
	mat.needsUpdate = true;
}

function applyPaletteToModel(
	root: THREE.Object3D,
	palette: FashionPalette,
	shared: FashionUniformBlock
): void {
	shared.wfTint0.value.set(palette.primary);
	shared.wfTint1.value.set(palette.secondary);
	shared.wfTint2.value.set(palette.tertiary);
	shared.wfTint3.value.set(palette.accents);
	shared.wfTintMix.value = palette.tintStrength;

	const energy = new THREE.Color(palette.emissive);
	const primary = new THREE.Color(palette.primary);
	const secondary = new THREE.Color(palette.secondary);
	const trim = new THREE.Color(palette.accents);

	root.traverse((obj) => {
		if (!(obj instanceof THREE.Mesh)) return;
		const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
		for (const mat of mats) {
			if (!(mat instanceof THREE.MeshStandardMaterial)) continue;

			// TennoGen PBR materials with embedded TintMask
			if (mat.userData?.wfTintMap) {
				if (mat.emissiveMap) {
					mat.emissive.copy(energy);
					mat.emissiveIntensity = 1.95;
				}
				continue;
			}

			// Fallback / procedural material slot names
			const key = mat.name.toLowerCase();
			if (key.includes('primary')) mat.color.copy(primary);
			else if (key.includes('secondary')) mat.color.copy(secondary);
			else if (key.includes('trim')) mat.color.copy(trim);
			else if (key.includes('energy')) {
				mat.color.copy(energy);
				mat.emissive.copy(energy);
				mat.emissiveIntensity = 1.65;
			} else if (mat.emissiveMap) {
				mat.emissive.copy(energy);
				mat.emissiveIntensity = 1.85;
			}
		}
	});
}

function applyEnergyTintToPedestal(root: THREE.Object3D, energyHex: string): void {
	const energy = new THREE.Color(energyHex);
	root.traverse((obj) => {
		if (!(obj instanceof THREE.Mesh)) return;
		const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
		for (const mat of mats) {
			if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
			const isGlow =
				mat.name.toLowerCase().includes('energy') || mat.emissive.r + mat.emissive.g + mat.emissive.b > 0.15;
			if (isGlow) {
				mat.color.copy(energy);
				mat.emissive.copy(energy);
				mat.emissiveIntensity = 1.45;
			}
		}
	});
}

function disposeObject(root: THREE.Object3D): void {
	const seenMats = new Set<THREE.Material>();
	const seenTex = new Set<THREE.Texture>();
	const collectTex = (t: unknown) => {
		if (t instanceof THREE.Texture) seenTex.add(t);
	};

	root.traverse((obj) => {
		if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
			obj.geometry?.dispose();
			const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
			for (const m of mats) {
				if (!m || seenMats.has(m)) continue;
				seenMats.add(m);
				if (m instanceof THREE.MeshStandardMaterial) {
					collectTex(m.map);
					collectTex(m.normalMap);
					collectTex(m.roughnessMap);
					collectTex(m.metalnessMap);
					collectTex(m.emissiveMap);
					collectTex(m.userData?.wfTintMap);
				}
				m.dispose();
			}
		}
	});
	seenTex.forEach((t) => t.dispose());
}

// Some SDK scenes include unmounted accessories in a different scale or axis.
// Keep the wearable mesh set together before computing the camera bounds.
const detached: Record<string, RegExp> = {
	follie: /^InkblotArmBrush/,
	temple: /^(?!Temple)|^TempleSpeaker/,
	yareli: /^(Fingers|Thumb)/,
	zephyr: /^TenguRDangle/,
	oraxia: /^Oraxia(Inner|Outer)/,
	lavos: /^TGenLavos(Snake|Flask[AB]|FlaskGlass)/,
	ivara: /^ArcherBow/,
	styanax: /^StyanaxExalted/,
	oberon: /^PaladinFlaps/,
	wukong: /^MonkeyKing/,
};
function alignTennoGen(root: THREE.Group, slug: string) {
	const zUp = ['follie', 'temple', 'yareli', 'zephyr', 'oraxia'].includes(slug);
	const loose: THREE.Mesh[] = [];
	root.traverse((part) => {
		if (!(part instanceof THREE.Mesh)) return;
		if (detached[slug]?.test(part.name)) {
			loose.push(part);
			return;
		}
		if (slug === 'limbo' || slug === 'nyx') {
			// These exports already contain world-space vertices, including the helmet.
			part.position.set(0, 0, 0);
			part.quaternion.identity();
			part.scale.setScalar(1);
		}
		if (slug === 'ivara' && /^ArcherHelmet(Helm|FL|FR)/.test(part.name)) {
			part.position.add(new THREE.Vector3(0, -0.36, 0.15));
		}
		if (zUp) part.rotateX(-Math.PI / 2);
	});
	for (const part of loose) part.removeFromParent();
}

export function mountArsenalStage(opts: MountArsenalStageOptions): ArsenalStageHandle | null {
	const { host, baseUrl } = opts;
	const compact = isCompactViewport();
	const width = Math.max(host.clientWidth || 520, 260);
	const height = Math.max(host.clientHeight || 560, 320);
	let renderer: THREE.WebGLRenderer;
	try {
		renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
	} catch (error) {
		opts.onError?.(error);
		opts.onFallback?.();
		return null;
	}
	renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, compact ? 1.5 : 2));
	renderer.setSize(width, height);
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.18;
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFShadowMap;
	renderer.domElement.style.display = 'block';
	renderer.domElement.style.position = 'absolute';
	renderer.domElement.style.inset = '0';
	renderer.domElement.style.width = '100%';
	renderer.domElement.style.height = '100%';

	host.innerHTML = '';
	host.appendChild(renderer.domElement);

	const scene = new THREE.Scene();

	const pmrem = new THREE.PMREMGenerator(renderer);
	const room = new RoomEnvironment();
	const envRT = pmrem.fromScene(room, 0.04);
	room.dispose();
	scene.environment = envRT.texture;
	scene.environmentIntensity = opts.studio ? 0.52 : 0.92;

	const camera = new THREE.PerspectiveCamera(33, width / height, 0.1, 40);
	const defaultCamPos = new THREE.Vector3(0.45, 1.46, 3.32);
	const defaultTarget = new THREE.Vector3(0, 1.08, 0);
	if (opts.studio) defaultCamPos.set(0.54, 1.24, 3.96);
	camera.position.copy(defaultCamPos);

	const controls = new OrbitControls(camera, renderer.domElement);
	controls.enableDamping = true;
	controls.dampingFactor = 0.07;
	controls.enablePan = !!opts.studio;
	controls.screenSpacePanning = true;
	controls.minDistance = 1.55;
	controls.maxDistance = opts.studio ? 8 : 4.8;
	controls.minPolarAngle = Math.PI * 0.18;
	controls.maxPolarAngle = Math.PI * 0.57;
	controls.target.copy(defaultTarget);
	controls.autoRotate = !opts.studio && !prefersReducedMotion();
	controls.autoRotateSpeed = 0.68;
	controls.update();

	// 3-point Orokin Studio + Void floor illumination
	const hemi = new THREE.HemisphereLight(0xe4f1ff, 0x1a2030, 0.72);
	scene.add(hemi);

	const shadowSize = compact ? 512 : 1024;
	const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.25);
	keyLight.position.set(2.4, 4.2, 3.1);
	keyLight.castShadow = true;
	keyLight.shadow.mapSize.set(shadowSize, shadowSize);
	keyLight.shadow.camera.near = 0.5;
	keyLight.shadow.camera.far = 12;
	keyLight.shadow.camera.left = -2.2;
	keyLight.shadow.camera.right = 2.2;
	keyLight.shadow.camera.top = 3.0;
	keyLight.shadow.camera.bottom = -1.0;
	keyLight.shadow.bias = -0.0005;
	scene.add(keyLight);

	const fillLight = new THREE.DirectionalLight(0xcfe4ff, 0.85);
	fillLight.position.set(-2.5, 1.9, 2.2);
	scene.add(fillLight);

	const rimLight = new THREE.DirectionalLight(0x78d7ff, 1.6);
	rimLight.position.set(-2.4, 2.6, -2.6);
	scene.add(rimLight);

	const voidGlowLight = new THREE.PointLight(0x4be3ff, opts.studio ? 0.52 : 1.9, 4.8, 1.8);
	voidGlowLight.position.set(0, 0.45, 0.25);
	scene.add(voidGlowLight);

	const edge = new THREE.DirectionalLight(0xffcca0, 2.2);
	edge.position.set(1.6, 1.95, -3.25);
	scene.add(edge);
	const stageRoot = new THREE.Group();
	scene.add(stageRoot);

	const pedestalSlot = new THREE.Group();
	const frameSlot = new THREE.Group();
	const attachmentsSlot = new THREE.Group();
	stageRoot.add(pedestalSlot, frameSlot);
	frameSlot.add(attachmentsSlot);

	// Holographic Orokin Arsenal projection rings orbiting the dais
	const holoRingInnerMat = new THREE.MeshBasicMaterial({
		color: 0x4be3ff,
		transparent: true,
		opacity: 0.42,
		side: THREE.DoubleSide,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
	});
	const holoRingOuterMat = new THREE.MeshBasicMaterial({
		color: 0x4be3ff,
		transparent: true,
		opacity: 0.24,
		side: THREE.DoubleSide,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
	});
	const holoRingInner = new THREE.Mesh(
		new THREE.RingGeometry(0.92, 0.945, 72, 1, 0.25, Math.PI * 1.45),
		holoRingInnerMat
	);
	holoRingInner.rotation.x = -Math.PI * 0.5;
	holoRingInner.position.y = 0.19;
	const holoRingOuter = new THREE.Mesh(
		new THREE.RingGeometry(1.18, 1.21, 84, 1, 1.1, Math.PI * 1.2),
		holoRingOuterMat
	);
	holoRingOuter.rotation.x = -Math.PI * 0.5;
	holoRingOuter.position.y = 0.11;
	pedestalSlot.add(holoRingInner, holoRingOuter);

	// Subtle Void motes rising around the Orokin pedestal
	const glowTex = createSoftGlowTexture();
	const particleCount = compact ? 36 : 72;
	const pPositions = new Float32Array(particleCount * 3);
	const pPhases = new Float32Array(particleCount);
	const pRadii = new Float32Array(particleCount);
	const pSpeeds = new Float32Array(particleCount);
	for (let i = 0; i < particleCount; i++) {
		const angle = (i / particleCount) * Math.PI * 2 + (i % 7) * 0.4;
		const r = 0.54 + ((i * 37) % 100) / 145;
		pRadii[i] = r;
		pPhases[i] = ((i * 53) % 100) / 100;
		pSpeeds[i] = 0.1 + ((i * 19) % 10) * 0.011;
		pPositions[i * 3] = Math.cos(angle) * r;
		pPositions[i * 3 + 1] = 0.18 + pPhases[i] * 2.15;
		pPositions[i * 3 + 2] = Math.sin(angle) * r;
	}
	const particleGeo = new THREE.BufferGeometry();
	particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
	const initialPal = FRAME_DEFAULT_PALETTES[opts.initialFrame] ?? FALLBACK_SCULPT_PALETTE;
	const particleMat = new THREE.PointsMaterial({
		size: 0.075,
		map: glowTex,
		transparent: true,
		opacity: 0.72,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
		color: new THREE.Color(initialPal.emissive),
	});
	const particles = new THREE.Points(particleGeo, particleMat);
	stageRoot.add(particles);

	const dracoLoader = new DRACOLoader();
	dracoLoader.setDecoderPath(joinBase(baseUrl, 'draco/'));

	const loader = new GLTFLoader();
	loader.setDRACOLoader(dracoLoader);
	loader.register((parser: GLTFParser) => ({
		name: 'WF_TINTMASK_EXT',
		async afterRoot(gltf) {
			const matDefs = (parser.json?.materials ?? []) as Array<{ extras?: Record<string, unknown> }>;
			const seen = new Set<THREE.Material>();
			const tasks: Promise<void>[] = [];
			gltf.scene.traverse((obj) => {
				if (!(obj instanceof THREE.Mesh)) return;
				const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
				for (const m of mats) {
					if (!m || seen.has(m)) continue;
					seen.add(m);
					const ref = parser.associations.get(m);
					const matIndex = ref?.materials;
					if (typeof matIndex !== 'number') continue;
					const extras = matDefs[matIndex]?.extras;
					if (!extras) continue;
					m.userData.wfSlot = extras.wfSlot ?? 'body';
					m.userData.wfFullPbr = Boolean(extras.wfFullPbr);
					const tintIdx = extras.wfTintTexture;
					if (typeof tintIdx === 'number') {
						tasks.push(
							parser.getDependency('texture', tintIdx).then((tex: THREE.Texture) => {
								if (!tex) return;
								tex.colorSpace = THREE.NoColorSpace;
								tex.flipY = false;
								tex.needsUpdate = true;
								m.userData.wfTintMap = tex;
							})
						);
					}
				}
			});
			if (tasks.length) await Promise.all(tasks);
		},
	}));

	const MAX_CACHED_FRAMES = 3;
	const frameCache = new Map<string, THREE.Group>();

	const sharedUniforms: FashionUniformBlock = {
		wfTint0: { value: new THREE.Color(initialPal.primary) },
		wfTint1: { value: new THREE.Color(initialPal.secondary) },
		wfTint2: { value: new THREE.Color(initialPal.tertiary) },
		wfTint3: { value: new THREE.Color(initialPal.accents) },
		wfTintMix: { value: initialPal.tintStrength },
	};

	let pedestalObj: THREE.Group | null = null;
	let daisTopY = 0.18;
	let currentFrameId = opts.initialFrame;
	let currentPalette: FashionPalette = { ...initialPal };
	let activeModel: THREE.Group | null = null;
	let userAutoSpin = !opts.studio;
	let styling: Styling = { ...defaults };
	let loadedSlug = '';
	const originals = new WeakMap<
		THREE.MeshStandardMaterial,
		[number, number, THREE.Texture | null, THREE.Texture | null]
	>();
	function finish() {
		if (!activeModel) return;
		activeModel.traverse((obj) => {
			if (!(obj instanceof THREE.Mesh)) return;
			for (const mat of [obj.material].flat()) {
				if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
				if (!originals.has(mat))
					originals.set(mat, [mat.metalness, mat.roughness, mat.metalnessMap, mat.roughnessMap]);
				const [m, r, mm, rm] = originals.get(mat)!;
				const raw = styling.finish === 'native';
				const metal = raw ? mm : null,
					rough = raw ? rm : null;
				if (mat.metalnessMap !== metal || mat.roughnessMap !== rough) mat.needsUpdate = true;
				mat.metalnessMap = metal;
				mat.roughnessMap = rough;
				mat.metalness = raw ? m : styling.finish === 'metal' ? 0.91 : 0.06;
				mat.roughness = raw
					? r
					: styling.finish === 'satin'
						? 0.81
						: styling.finish === 'ceramic'
							? 0.21
							: 0.32;
			}
		});
	}
	function style(config: Styling) {
		styling = config;
		const [key, fill, edgeColor] = {
			day: [0xfff5e4, 0xcfe4ff, 0xffcca0],
			void: [0x92cdff, 0x807bfd, 0x46f8ff],
			amber: [0xffb567, 0xde837b, 0xffde91],
			neon: [0xff6ca8, 0x33ccff, 0xc473ff],
		}[config.light];
		keyLight.color.set(key);
		fillLight.color.set(fill);
		edge.color.set(edgeColor);
		keyLight.position.x = config.light === 'amber' ? -3 : 2.4;
		renderer.toneMappingExposure = config.exposure;
		pedestalSlot.visible = config.pedestal;
		particles.visible = config.fx !== 'none';
		particleMat.size = config.fx === 'vortex' ? 0.135 : config.fx === 'frost' ? 0.055 : 0.075;
		particleMat.opacity = config.fx === 'vortex' ? 0.98 : 0.72;
		finish();
		dirty = true;
	}

	let disposed = false;
	let rafId = 0;
	let loadSeq = 0;
	let visible = true;
	let dirty = true;
	let moveTo: { position: THREE.Vector3; target: THREE.Vector3 } | null = null;
	let lastTime = performance.now();
	let backAnchorZ = -0.14;
	const attachmentState: Record<ArsenalAttachmentKind, boolean> = { syandana: false, blade: false };
	const attachmentModels: Partial<Record<ArsenalAttachmentKind, THREE.Group>> = {};
	const attachmentLoading = new Set<ArsenalAttachmentKind>();

	const layoutAttachments = () => {
		const sy = attachmentModels.syandana;
		if (sy) {
			sy.visible = attachmentState.syandana;
			sy.position.set(0, daisTopY + 1.44, backAnchorZ - 0.015);
		}
		const bl = attachmentModels.blade;
		if (bl) {
			bl.visible = attachmentState.blade;
			bl.position.set(0, daisTopY + 1.24, backAnchorZ - (attachmentState.syandana ? 0.07 : 0.03));
		}
	};

	const loadAttachment = (kind: ArsenalAttachmentKind) => {
		if (attachmentModels[kind] || attachmentLoading.has(kind)) return;
		attachmentLoading.add(kind);
		const file = kind === 'syandana' ? 'models/syandana_orokin.glb' : 'models/skana_blade.glb';
		loader.load(
			joinBase(baseUrl, file),
			(gltf) => {
				attachmentLoading.delete(kind);
				if (disposed) {
					disposeObject(gltf.scene);
					return;
				}
				const grp = gltf.scene;
				grp.traverse((obj) => {
					if (!(obj instanceof THREE.Mesh)) return;
					obj.castShadow = true;
					obj.receiveShadow = true;
				});
				grp.scale.setScalar(kind === 'syandana' ? 0.92 : 1.05);
				attachmentModels[kind] = grp;
				attachmentsSlot.add(grp);
				applyPaletteToModel(grp, currentPalette, sharedUniforms);
				layoutAttachments();
				dirty = true;
			},
			undefined,
			() => {
				attachmentLoading.delete(kind);
			}
		);
	};

	const syncEnergyEffects = (hex: string) => {
		dirty = true;
		host.style.setProperty('--signal', hex);
		const color = new THREE.Color(hex);
		particleMat.color.copy(color);
		holoRingInnerMat.color.copy(color);
		holoRingOuterMat.color.copy(color);
		voidGlowLight.color.copy(color);
		rimLight.color.copy(color).lerp(new THREE.Color(0xffffff), 0.28);
		if (pedestalObj) {
			applyEnergyTintToPedestal(pedestalObj, hex);
		}
	};

	const prepareFrameMeshes = (root: THREE.Group) => {
		root.traverse((obj) => {
			if (!(obj instanceof THREE.Mesh)) return;
			obj.castShadow = true;
			obj.receiveShadow = true;
			const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
			for (const m of mats) {
				if (m instanceof THREE.MeshStandardMaterial && m.userData?.wfTintMap) {
					installTintShader(m, sharedUniforms);
				}
			}
		});
	};

	const attachFrame = (slug: string, source: THREE.Group) => {
		if (disposed) return;
		if (activeModel) {
			frameSlot.remove(activeModel);
		}
		activeModel = source;
		loadedSlug = slug;
		if (opts.studio) finish();
		frameSlot.add(activeModel);

		// Reset position/scale cleanly before computing world bounds
		activeModel.position.set(0, 0, 0);
		activeModel.scale.setScalar(1);
		activeModel.updateMatrixWorld(true);

		const box = new THREE.Box3().setFromObject(activeModel);
		const heightVal = Math.max(box.max.y - box.min.y, 0.001);
		const normScale = 1.85 / heightVal;
		activeModel.scale.setScalar(normScale);
		activeModel.updateMatrixWorld(true);

		const scaledBox = new THREE.Box3().setFromObject(activeModel);
		const cx = (scaledBox.min.x + scaledBox.max.x) * 0.5;
		const cz = (scaledBox.min.z + scaledBox.max.z) * 0.5;
		activeModel.position.set(-cx, daisTopY - scaledBox.min.y, -cz);
		activeModel.updateMatrixWorld(true);

		const dorsalRay = new THREE.Raycaster(
			new THREE.Vector3(0, daisTopY + 1.38, -1.5),
			new THREE.Vector3(0, 0, 1)
		);
		const dorsalHit = dorsalRay.intersectObject(activeModel, true)[0];
		backAnchorZ = dorsalHit ? Math.max(-0.34, Math.min(-0.08, dorsalHit.point.z)) : -0.14;
		layoutAttachments();

		applyPaletteToModel(activeModel, currentPalette, sharedUniforms);
		Object.values(attachmentModels).forEach((grp) => {
			if (grp) applyPaletteToModel(grp, currentPalette, sharedUniforms);
		});
		syncEnergyEffects(currentPalette.emissive);
		dirty = true;
		opts.onLoadProgress?.(null);
		opts.onFrameLoaded?.(slug);
	};

	const disposeFrame = (model: THREE.Group) => {
		model.traverse((o) => {
			if (o instanceof THREE.Mesh)
				for (const m of [o.material].flat()) {
					const orig = originals.get(m);
					if (!orig) continue;
					m.metalnessMap = orig[2];
					m.roughnessMap = orig[3];
				}
		});
		disposeObject(model);
	};
	const cacheFrame = (slug: string, group: THREE.Group) => {
		if (frameCache.has(slug)) {
			frameCache.delete(slug);
		}
		frameCache.set(slug, group);
		while (frameCache.size > MAX_CACHED_FRAMES) {
			const oldestKey = frameCache.keys().next().value;
			if (!oldestKey || oldestKey === currentFrameId) break;
			const oldGroup = frameCache.get(oldestKey);
			frameCache.delete(oldestKey);
			if (oldGroup && oldGroup !== activeModel) {
				disposeFrame(oldGroup);
			}
		}
	};

	const loadFrameModel = (slug: string) => {
		const seq = ++loadSeq;
		const cached = frameCache.get(slug);
		if (cached) {
			// Touch LRU position
			frameCache.delete(slug);
			frameCache.set(slug, cached);
			attachFrame(slug, cached);
			return;
		}

		opts.onLoadProgress?.(5);
		const modelUrl = joinBase(baseUrl, `models/tennogen/${slug}.glb`);
		loader.load(
			modelUrl,
			(gltf) => {
				if (disposed) {
					disposeObject(gltf.scene);
					return;
				}
				if (seq !== loadSeq) {
					disposeObject(gltf.scene);
					return;
				}
				const group = gltf.scene;
				alignTennoGen(group, slug);
				prepareFrameMeshes(group);
				cacheFrame(slug, group);
				if (seq === loadSeq && currentFrameId === slug) {
					attachFrame(slug, group);
				}
			},
			(ev) => {
				if (seq !== loadSeq || disposed) return;
				if (ev.lengthComputable && ev.total > 0) {
					opts.onLoadProgress?.(Math.min(98, Math.max(8, Math.round((ev.loaded / ev.total) * 100))));
				}
			},
			(err) => {
				console.error('[ArsenalStage3D] loadFrameModel error:', err);
				if (seq !== loadSeq) return;
				opts.onLoadProgress?.(null);
				opts.onError?.(err);
			}
		);
	};

	// Load Orokin dais pedestal first and raycast dais elevation
	loader.load(
		joinBase(baseUrl, 'models/arsenal_pedestal.glb'),
		(gltf) => {
			if (disposed) {
				disposeObject(gltf.scene);
				return;
			}
			const ped = gltf.scene;
			ped.traverse((o) => {
				if (o instanceof THREE.Mesh) {
					o.castShadow = true;
					o.receiveShadow = true;
					if (opts.studio)
						for (const m of [o.material].flat()) {
							if (
								m instanceof THREE.MeshStandardMaterial &&
								!m.name.toLowerCase().includes('energy') &&
								m.emissive.r + m.emissive.g + m.emissive.b <= 0.15
							) {
								m.color.multiplyScalar(0.12);
								m.metalness = 0.65;
								m.roughness = 0.4;
							}
						}
				}
			});

			const rawBox = new THREE.Box3().setFromObject(ped);
			const pedWidth = Math.max(rawBox.max.x - rawBox.min.x, 0.5);
			ped.scale.setScalar(2.45 / pedWidth);
			ped.updateMatrixWorld(true);

			const box = new THREE.Box3().setFromObject(ped);
			const cx = (box.min.x + box.max.x) * 0.5;
			const cz = (box.min.z + box.max.z) * 0.5;
			ped.position.set(-cx, -box.min.y, -cz);
			ped.updateMatrixWorld(true);

			const raycaster = new THREE.Raycaster(new THREE.Vector3(0, 4, 0), new THREE.Vector3(0, -1, 0));
			const hits = raycaster.intersectObject(ped, true);
			const validHit = hits.find((h) => h.point.y < 0.75);
			daisTopY = validHit ? validHit.point.y : 0.16;

			pedestalObj = ped;
			pedestalSlot.add(ped);
			applyEnergyTintToPedestal(ped, currentPalette.emissive);

			if (activeModel && loadedSlug === currentFrameId) {
				attachFrame(currentFrameId, activeModel);
			}
		},
		undefined,
		(err) => opts.onError?.(err)
	);

	loadFrameModel(currentFrameId);

	const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
	const invalidate = () => {
		dirty = true;
	};
	const observer = new MutationObserver(invalidate);
	observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-wf-motion'] });
	motionQuery.addEventListener('change', invalidate);
	const visibility = new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		invalidate();
	});
	visibility.observe(host);
	controls.addEventListener('change', invalidate);
	controls.addEventListener('start', () => {
		moveTo = null;
	});
	function setCameraView(view: ArsenalCameraView) {
		if (view === 'head') {
			moveTo = {
				position: new THREE.Vector3(0.33, 1.75, 1.65),
				target: new THREE.Vector3(0, 1.66, 0),
			};
		} else if (view === 'back') {
			moveTo = {
				position: new THREE.Vector3(0.38, 1.44, opts.studio ? -3.96 : -2.95),
				target: new THREE.Vector3(0, 1.15, 0),
			};
		} else {
			moveTo = { position: defaultCamPos.clone(), target: defaultTarget.clone() };
		}
		invalidate();
	}
	function setPortrait(enabled: boolean) {
		setCameraView(enabled ? 'head' : 'full');
	}
	const lost = () => {
		visible = false;
		opts.onFallback?.();
	};
	renderer.domElement.addEventListener('webglcontextlost', lost);
	const resizeObserver = new ResizeObserver((entries) => {
		if (disposed) return;
		const rect = entries[0]?.contentRect;
		if (!rect || rect.width < 10 || rect.height < 10) return;
		camera.aspect = rect.width / rect.height;
		camera.updateProjectionMatrix();
		renderer.setSize(rect.width, rect.height, false);
		renderer.render(scene, camera);
	});
	resizeObserver.observe(host);

	const animate = (now: number) => {
		if (disposed) return;
		rafId = requestAnimationFrame(animate);
		if (!visible || document.hidden) return;
		const reduced = prefersReducedMotion();
		controls.autoRotate = (opts.studio || !reduced) && userAutoSpin;
		const dt = Math.min((now - lastTime) / 1000, 0.05);
		lastTime = now;

		if (moveTo) {
			const k = reduced ? 1 : 1 - Math.exp(-8 * dt);
			camera.position.lerp(moveTo.position, k);
			controls.target.lerp(moveTo.target, k);
			if (
				camera.position.distanceTo(moveTo.position) < 0.015 &&
				controls.target.distanceTo(moveTo.target) < 0.015
			) {
				camera.position.copy(moveTo.position);
				controls.target.copy(moveTo.target);
				moveTo = null;
			}
			dirty = true;
		}

		if (
			(reduced || (opts.studio && !userAutoSpin && styling.fx === 'none')) &&
			!dirty &&
			!controls.autoRotate
		)
			return;
		dirty = false;

		if (!reduced) {
			const t = now * 0.001;
			holoRingInner.rotation.z = t * 0.24;
			holoRingOuter.rotation.z = -t * 0.16;
			frameSlot.position.y = Math.sin(t * 1.45) * 0.006;
			const pos = particleGeo.getAttribute('position') as THREE.BufferAttribute;
			for (let i = 0; i < particleCount; i++) {
				pPhases[i] = (pPhases[i] + dt * pSpeeds[i]) % 1;
				const y = 0.16 + (styling.fx === 'frost' ? 1 - pPhases[i] : pPhases[i]) * 2.15;
				if (styling.fx === 'vortex') {
					const a = pPhases[i] * 10 + t * 1.2 + (i % 2) * Math.PI;
					const r = 0.52 + 0.09 * Math.sin(a * 2 + t);
					pos.setXYZ(i, Math.cos(a) * r, y, Math.sin(a) * r);
					continue;
				}
				const baseAngle = (i / particleCount) * Math.PI * 2 + t * 0.25;
				pos.setXYZ(i, Math.cos(baseAngle) * pRadii[i], y, Math.sin(baseAngle) * pRadii[i]);
			}
			pos.needsUpdate = true;
		} else {
			frameSlot.position.y = 0;
		}

		controls.update();
		renderer.render(scene, camera);
	};
	rafId = requestAnimationFrame(animate);

	return {
		style,
		capture(w, h) {
			if (
				!activeModel ||
				loadedSlug !== currentFrameId ||
				(!pedestalObj && pedestalSlot.visible) ||
				Object.keys(attachmentState).some(
					(k) => attachmentState[k as ArsenalAttachmentKind] && !attachmentModels[k as ArsenalAttachmentKind]
				)
			)
				throw Error('Модель ещё не готова');
			const previous = renderer.getSize(new THREE.Vector2()),
				ratio = renderer.getPixelRatio(),
				aspect = camera.aspect;
			const out = document.createElement('canvas');
			out.width = w;
			out.height = h;
			const ctx = out.getContext('2d');
			if (!ctx) throw Error('Недостаточно памяти');
			try {
				camera.aspect = w / h;
				camera.updateProjectionMatrix();
				renderer.setDrawingBufferSize(w, h, 1);
				const gl = renderer.getContext();
				if (gl.drawingBufferWidth !== w || gl.drawingBufferHeight !== h) throw Error('Разрешение недоступно');
				renderer.render(scene, camera);
				ctx.drawImage(renderer.domElement, 0, 0);
				return out;
			} finally {
				camera.aspect = aspect;
				camera.updateProjectionMatrix();
				renderer.setDrawingBufferSize(previous.x, previous.y, ratio);
				renderer.render(scene, camera);
			}
		},
		setFrame(slug: string) {
			currentFrameId = slug;
			loadFrameModel(slug);
		},
		setColors(palette: FashionPalette) {
			currentPalette = { ...palette };
			if (activeModel) {
				applyPaletteToModel(activeModel, currentPalette, sharedUniforms);
			}
			Object.values(attachmentModels).forEach((grp) => {
				if (grp) applyPaletteToModel(grp, currentPalette, sharedUniforms);
			});
			syncEnergyEffects(currentPalette.emissive);
		},
		setAutoSpin(enabled: boolean) {
			userAutoSpin = enabled;
			invalidate();
		},
		setPortrait,
		setCameraView,
		setAttachment(kind: ArsenalAttachmentKind, enabled: boolean) {
			attachmentState[kind] = enabled;
			if (enabled && !attachmentModels[kind]) {
				loadAttachment(kind);
			} else {
				layoutAttachments();
				invalidate();
			}
		},
		resetCamera() {
			frameSlot.rotation.y = 0;
			setCameraView('full');
		},
		dispose() {
			if (disposed) return;
			disposed = true;
			if (rafId) cancelAnimationFrame(rafId);
			observer.disconnect();
			visibility.disconnect();
			motionQuery.removeEventListener('change', invalidate);
			renderer.domElement.removeEventListener('webglcontextlost', lost);
			resizeObserver.disconnect();
			controls.dispose();
			dracoLoader.dispose();
			if (pedestalObj) disposeObject(pedestalObj);
			Object.values(attachmentModels).forEach((grp) => {
				if (grp) disposeObject(grp);
			});
			holoRingInner.geometry.dispose();
			holoRingOuter.geometry.dispose();
			holoRingInnerMat.dispose();
			holoRingOuterMat.dispose();
			frameCache.forEach(disposeFrame);
			frameCache.clear();
			particleGeo.dispose();
			particleMat.dispose();
			glowTex.dispose();
			envRT.dispose();
			pmrem.dispose();
			renderer.dispose();
			renderer.domElement.remove();
		},
	};
}
