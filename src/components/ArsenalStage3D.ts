import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type ArsenalFrameId = 'excalibur' | 'mag' | 'volt';

export interface FashionPalette {
	primary: string;
	secondary: string;
	trim: string;
	energy: string;
}

export interface ArsenalPreset extends FashionPalette {
	id: string;
	label: string;
}

export const FRAME_DEFAULT_PALETTES: Record<ArsenalFrameId, FashionPalette> = {
	excalibur: {
		primary: '#c4cad2',
		secondary: '#262d38',
		trim: '#8d99a6',
		energy: '#4be3ff',
	},
	mag: {
		primary: '#356c8c',
		secondary: '#1c2430',
		trim: '#bfd0df',
		energy: '#42e8ff',
	},
	volt: {
		primary: '#263a6e',
		secondary: '#d0d6e0',
		trim: '#9aa8ba',
		energy: '#4dc2ff',
	},
};

export const FASHION_PRESETS: ArsenalPreset[] = [
	{
		id: 'classic',
		label: 'Классика',
		primary: '#c4cad2',
		secondary: '#262d38',
		trim: '#8d99a6',
		energy: '#4be3ff',
	},
	{
		id: 'orokin-prime',
		label: 'Орокин Прайм',
		primary: '#e8e4dc',
		secondary: '#1c202b',
		trim: '#d4af37',
		energy: '#5ce1ff',
	},
	{
		id: 'umbra',
		label: 'Умбра',
		primary: '#1e222b',
		secondary: '#11141a',
		trim: '#c9a34a',
		energy: '#ff5268',
	},
	{
		id: 'void',
		label: 'Бездна',
		primary: '#274352',
		secondary: '#0f1821',
		trim: '#92f0dc',
		energy: '#6bf7cf',
	},
];

export interface ArsenalStageHandle {
	setFrame: (id: ArsenalFrameId) => void;
	setColors: (palette: FashionPalette) => void;
	setAutoSpin: (enabled: boolean) => void;
	resetCamera: () => void;
	setPortrait: (enabled: boolean) => void;
	dispose: () => void;
}

export interface MountArsenalStageOptions {
	host: HTMLElement;
	baseUrl: string;
	initialFrame: ArsenalFrameId;
	onFrameLoaded?: (id: ArsenalFrameId) => void;
	onError?: (err: unknown) => void;
	onFallback?: () => void;
}

const FRAME_PATHS: Record<ArsenalFrameId, string> = {
	excalibur: 'models/atelier/excalibur.glb',
	mag: 'models/atelier/mag.glb',
	volt: 'models/atelier/volt.glb',
};

function joinBase(baseUrl: string, path: string): string {
	const b = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
	return `${b}${path.replace(/^\/+/, '')}`;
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

function applyPaletteToModel(root: THREE.Object3D, palette: FashionPalette): void {
	const primary = new THREE.Color(palette.primary);
	const secondary = new THREE.Color(palette.secondary);
	const trim = new THREE.Color(palette.trim);
	const energy = new THREE.Color(palette.energy);

	root.traverse((obj) => {
		if (!(obj instanceof THREE.Mesh)) return;
		const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
		for (const mat of mats) {
			if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
			const key = mat.name.toLowerCase();
			if (key.includes('primary')) {
				mat.color.copy(primary);
			} else if (key.includes('secondary')) {
				mat.color.copy(secondary);
			} else if (key.includes('trim')) {
				mat.color.copy(trim);
			} else if (key.includes('energy')) {
				mat.color.copy(energy);
				mat.emissive.copy(energy);
				mat.emissiveIntensity = 1.65;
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

function cloneMaterials(root: THREE.Object3D): void {
	root.traverse((obj) => {
		if (!(obj instanceof THREE.Mesh)) return;
		if (Array.isArray(obj.material)) {
			obj.material = obj.material.map((m) => m.clone());
		} else if (obj.material) {
			obj.material = obj.material.clone();
		}
		obj.castShadow = true;
		obj.receiveShadow = true;
	});
}

function disposeObject(root: THREE.Object3D): void {
	root.traverse((obj) => {
		if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
			obj.geometry.dispose();
			const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
			for (const m of mats) {
				m?.dispose();
			}
		}
	});
}

export function mountArsenalStage(opts: MountArsenalStageOptions): ArsenalStageHandle | null {
	const { host, baseUrl } = opts;
	const width = Math.max(host.clientWidth, 260);
	const height = Math.max(host.clientHeight, 320);
	let renderer: THREE.WebGLRenderer;
	try {
		renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
	} catch (error) {
		opts.onError?.(error);
		opts.onFallback?.();
		return null;
	}
	renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
	renderer.setSize(width, height);
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 0.95;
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
	scene.environmentIntensity = 0.68;

	const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
	const defaultCamPos = new THREE.Vector3(1.04, 1.26, 3.55);
	const defaultTarget = new THREE.Vector3(0, 1.09, 0);
	camera.position.copy(defaultCamPos);

	const controls = new OrbitControls(camera, renderer.domElement);
	controls.enableDamping = true;
	controls.dampingFactor = 0.07;
	controls.enablePan = false;
	controls.minDistance = 0.94;
	controls.maxDistance = 4.65;
	controls.minPolarAngle = Math.PI * 0.22;
	controls.maxPolarAngle = Math.PI * 0.56;
	controls.target.copy(defaultTarget);
	controls.autoRotate = false;
	controls.update();

	// Heroic 3-point + Orokin Void floor rim lighting
	const hemi = new THREE.HemisphereLight(0xd9ebff, 0x1a2030, 0.65);
	scene.add(hemi);

	const keyLight = new THREE.DirectionalLight(0xffedd5, 2.35);
	keyLight.position.set(2.4, 4.2, 3.0);
	keyLight.castShadow = true;
	keyLight.shadow.mapSize.set(1024, 1024);
	keyLight.shadow.camera.near = 0.5;
	keyLight.shadow.camera.far = 12;
	keyLight.shadow.camera.left = -2.2;
	keyLight.shadow.camera.right = 2.2;
	keyLight.shadow.camera.top = 3.0;
	keyLight.shadow.camera.bottom = -1.0;
	keyLight.shadow.bias = -0.0005;
	scene.add(keyLight);

	const rimLight = new THREE.DirectionalLight(0x78d7ff, 3.6);
	rimLight.position.set(-2.6, 2.4, -2.5);
	scene.add(rimLight);

	const voidGlowLight = new THREE.PointLight(0x4be3ff, 0.49, 4.5, 1.8);
	voidGlowLight.position.set(0, 0.45, 0.15);
	scene.add(voidGlowLight);

	const edge = new THREE.DirectionalLight(0xffcca0, 2.2);
	edge.position.set(1.6, 1.95, -3.25);
	scene.add(edge);
	const stageRoot = new THREE.Group();
	scene.add(stageRoot);

	const pedestalSlot = new THREE.Group();
	const frameSlot = new THREE.Group();
	const fxSlot = new THREE.Group();
	stageRoot.add(pedestalSlot, frameSlot, fxSlot);

	// Rising Void particles around the pedestal
	const glowTex = createSoftGlowTexture();
	const particleCount = 72;
	const pPositions = new Float32Array(particleCount * 3);
	const pPhases = new Float32Array(particleCount);
	const pRadii = new Float32Array(particleCount);
	const pSpeeds = new Float32Array(particleCount);
	for (let i = 0; i < particleCount; i++) {
		const angle = (i / particleCount) * Math.PI * 2 + (i % 7) * 0.4;
		const r = 0.52 + ((i * 37) % 100) / 145;
		pRadii[i] = r;
		pPhases[i] = ((i * 53) % 100) / 100;
		pSpeeds[i] = 0.11 + ((i * 19) % 10) * 0.012;
		pPositions[i * 3] = Math.cos(angle) * r;
		pPositions[i * 3 + 1] = 0.18 + pPhases[i] * 2.15;
		pPositions[i * 3 + 2] = Math.sin(angle) * r;
	}
	const particleGeo = new THREE.BufferGeometry();
	particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
	const particleMat = new THREE.PointsMaterial({
		size: 0.046,
		map: glowTex,
		transparent: true,
		opacity: 0.8,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
		color: new THREE.Color(FRAME_DEFAULT_PALETTES[opts.initialFrame].energy),
	});
	const particles = new THREE.Points(particleGeo, particleMat);
	stageRoot.add(particles);

	const loader = new GLTFLoader();
	const frameCache = new Map<ArsenalFrameId, THREE.Group>();

	let pedestalObj: THREE.Group | null = null;
	let daisTopY = 0.18;
	let currentFrameId: ArsenalFrameId = opts.initialFrame;
	let currentPalette: FashionPalette = { ...FRAME_DEFAULT_PALETTES[opts.initialFrame] };
	let activeModel: THREE.Group | null = null;
	let userAutoSpin = false;
	let disposed = false;
	let rafId = 0;
	const loading = new Set<ArsenalFrameId>();
	let attached: ArsenalFrameId | null = null;
	let visible = true;
	let dirty = true;
	let moveTo: { position: THREE.Vector3; target: THREE.Vector3 } | null = null;
	let lastTime = performance.now();

	// Per-frame floating elemental geometry FX
	let magRings: THREE.Mesh[] = [];
	let voltArcs: THREE.Mesh[] = [];
	let excalHalo: THREE.Mesh | null = null;

	const rebuildFrameFx = (id: ArsenalFrameId, energyHex: string) => {
		while (fxSlot.children.length > 0) {
			const child = fxSlot.children[0];
			fxSlot.remove(child);
			disposeObject(child);
		}
		magRings = [];
		voltArcs = [];
		excalHalo = null;

		const eColor = new THREE.Color(energyHex);

		if (id === 'excalibur') {
			const haloGeo = new THREE.TorusGeometry(0.475, 0.003, 12, 64, Math.PI * 1.15);
			const haloMat = new THREE.MeshBasicMaterial({
				color: eColor,
				transparent: true,
				opacity: 0.65,
				blending: THREE.AdditiveBlending,
				depthWrite: false,
			});
			const halo = new THREE.Mesh(haloGeo, haloMat);
			halo.position.set(0, daisTopY + 1.28, -0.29);
			halo.rotation.z = -Math.PI * 0.08;
			fxSlot.add(halo);
			excalHalo = halo;
		} else if (id === 'mag') {
			for (let i = 0; i < 2; i++) {
				const geo = new THREE.TorusGeometry(0.68 + i * 0.16, 0.0035, 10, 72);
				const mat = new THREE.MeshBasicMaterial({
					color: eColor,
					transparent: true,
					opacity: 0.68 - i * 0.18,
					blending: THREE.AdditiveBlending,
					depthWrite: false,
				});
				const mesh = new THREE.Mesh(geo, mat);
				mesh.position.set(0, daisTopY + 1.02 + i * 0.16, 0);
				mesh.rotation.x = Math.PI * (0.42 + i * 0.12);
				mesh.rotation.y = i === 0 ? 0.34 : -0.38;
				fxSlot.add(mesh);
				magRings.push(mesh);
			}
		} else if (id === 'volt') {
			for (let i = 0; i < 3; i++) {
				const geo = new THREE.TorusGeometry(0.56 + i * 0.12, 0.0035, 8, 48, Math.PI * 0.72);
				const mat = new THREE.MeshBasicMaterial({
					color: eColor,
					transparent: true,
					opacity: 0.75,
					blending: THREE.AdditiveBlending,
					depthWrite: false,
				});
				const mesh = new THREE.Mesh(geo, mat);
				mesh.position.set(0, daisTopY + 0.65 + i * 0.38, 0);
				mesh.rotation.x = Math.PI * 0.5;
				mesh.rotation.z = i * 2.1;
				fxSlot.add(mesh);
				voltArcs.push(mesh);
			}
		}
	};

	const syncEnergyEffects = (hex: string) => {
		dirty = true;
		host.style.setProperty('--signal', hex);
		const color = new THREE.Color(hex);
		particleMat.color.copy(color);
		voidGlowLight.color.copy(color);
		rimLight.color.copy(color).lerp(new THREE.Color(0xffffff), 0.25);
		if (pedestalObj) {
			applyEnergyTintToPedestal(pedestalObj, hex);
		}
		for (const m of [...magRings, ...voltArcs, ...(excalHalo ? [excalHalo] : [])]) {
			const mat = m.material;
			if (mat instanceof THREE.MeshBasicMaterial) {
				mat.color.copy(color);
			}
		}
	};

	const attachFrame = (id: ArsenalFrameId, source: THREE.Group) => {
		if (disposed) return;
		if (activeModel) {
			frameSlot.remove(activeModel);
		}
		activeModel = source;
		attached = id;
		// Always measure the cached source in local coordinates before placing it.
		activeModel.position.set(0, 0, 0);
		activeModel.scale.setScalar(1);
		const box = new THREE.Box3().setFromObject(activeModel, true);
		const scale = 1.84 / Math.max(box.max.y - box.min.y, 0.5);
		activeModel.scale.setScalar(scale);
		activeModel.position.set(0, daisTopY - box.min.y * scale, 0);
		frameSlot.add(activeModel);
		applyPaletteToModel(activeModel, currentPalette);
		rebuildFrameFx(id, currentPalette.energy);
		syncEnergyEffects(currentPalette.energy);
		opts.onFrameLoaded?.(id);
	};

	const loadFrameModel = (id: ArsenalFrameId) => {
		const cached = frameCache.get(id);
		if (cached) {
			attachFrame(id, cached);
			return;
		}
		if (loading.has(id)) return;
		loading.add(id);
		loader.load(
			joinBase(baseUrl, FRAME_PATHS[id]),
			(gltf) => {
				loading.delete(id);
				if (disposed) {
					disposeObject(gltf.scene);
					return;
				}
				const group = gltf.scene;
				cloneMaterials(group);
				frameCache.set(id, group);
				if (currentFrameId === id) {
					attachFrame(id, group);
				}
			},
			undefined,
			(err) => {
				loading.delete(id);
				if (!disposed && currentFrameId === id) opts.onFallback?.();
				opts.onError?.(err);
			}
		);
	};

	// Load Orokin Arsenal dais & arch pedestal first, compute exact floor elevation
	loader.load(
		joinBase(baseUrl, 'models/arsenal_pedestal.glb'),
		(gltf) => {
			if (disposed) {
				disposeObject(gltf.scene);
				return;
			}
			const ped = gltf.scene;
			cloneMaterials(ped);

			const rawBox = new THREE.Box3().setFromObject(ped);
			const pedWidth = Math.max(rawBox.max.x - rawBox.min.x, 0.5);
			const pedScale = 1.57 / pedWidth;
			// Keep the viewing arc clear when orbiting behind a suit.
			ped.traverse((part) => {
				if (!(part instanceof THREE.Mesh)) return;
				if (/^(rib_|trim_|crest_gem|crown)/.test(part.name)) part.visible = false;
				else if (!part.material.name.toLowerCase().includes('energy')) {
					part.material.color.set(/gold/.test(part.name) ? 0xb19362 : 0x233143);
					part.material.metalness = 0.55;
				}
			});
			ped.scale.setScalar(pedScale);
			ped.updateMatrixWorld(true);

			const box = new THREE.Box3().setFromObject(ped);
			const cx = (box.min.x + box.max.x) * 0.5;
			const cz = (box.min.z + box.max.z) * 0.5;
			ped.position.set(-cx, -box.min.y, -cz);
			ped.updateMatrixWorld(true);

			// Raycast center downward to find the dais top surface cleanly
			const raycaster = new THREE.Raycaster(new THREE.Vector3(0, 4, 0), new THREE.Vector3(0, -1, 0));
			const hits = raycaster.intersectObject(ped, true);
			const validHit = hits.find((h) => h.point.y < 0.75);
			if (validHit) {
				daisTopY = validHit.point.y;
			} else {
				daisTopY = 0.16;
			}

			pedestalObj = ped;
			pedestalSlot.add(ped);
			applyEnergyTintToPedestal(ped, currentPalette.energy);

			// Reposition active frame cleanly if it loaded before pedestal
			dirty = true;
			if (activeModel && attached === currentFrameId) {
				attachFrame(currentFrameId, activeModel);
			}
		},
		undefined,
		(err) => {
			opts.onError?.(err);
		}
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
	function setPortrait(enabled: boolean) {
		moveTo = enabled
			? {
					position: new THREE.Vector3(0.33, 1.6, 1.42),
					target: new THREE.Vector3(0, 1.55, 0),
				}
			: { position: defaultCamPos, target: defaultTarget };
		invalidate();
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
		const reduced = motionQuery.matches || document.documentElement.dataset.wfMotion === 'off';
		if (!dirty && !moveTo && (reduced || now - lastTime < 31)) return;
		dirty = false;
		const dt = Math.min((now - lastTime) / 1000, 0.05);
		lastTime = now;

		if (moveTo) {
			const alpha = reduced ? 1 : 1 - Math.exp(-dt * 9);
			camera.position.lerp(moveTo.position, alpha);
			controls.target.lerp(moveTo.target, alpha);
			if (camera.position.distanceToSquared(moveTo.position) < 1e-6) moveTo = null;
		}
		if (!reduced) {
			if (userAutoSpin) frameSlot.rotation.y += dt * 0.38;
			const t = now * 0.001;
			// Gentle particle drift upward in spiral
			const pos = particleGeo.getAttribute('position') as THREE.BufferAttribute;
			for (let i = 0; i < particleCount; i++) {
				pPhases[i] = (pPhases[i] + dt * pSpeeds[i]) % 1;
				const y = 0.16 + pPhases[i] * 2.15;
				const baseAngle = (i / particleCount) * Math.PI * 2 + t * 0.25;
				pos.setXYZ(i, Math.cos(baseAngle) * pRadii[i], y, Math.sin(baseAngle) * pRadii[i]);
			}
			pos.needsUpdate = true;

			for (let i = 0; i < magRings.length; i++) {
				magRings[i].rotation.z += dt * (i === 0 ? 0.65 : -0.48);
			}
			for (let i = 0; i < voltArcs.length; i++) {
				voltArcs[i].rotation.z += dt * (1.8 + i * 0.45);
			}
			if (excalHalo) {
				excalHalo.rotation.y = Math.sin(t * 1.1) * 0.16;
			}
		}

		controls.update();
		renderer.render(scene, camera);
	};
	rafId = requestAnimationFrame(animate);

	return {
		setFrame(id: ArsenalFrameId) {
			if (attached === id && currentFrameId === id) return;
			currentFrameId = id;
			loadFrameModel(id);
		},
		setColors(palette: FashionPalette) {
			currentPalette = { ...palette };
			if (activeModel) {
				applyPaletteToModel(activeModel, currentPalette);
			}
			syncEnergyEffects(currentPalette.energy);
		},
		setAutoSpin(enabled: boolean) {
			userAutoSpin = enabled;
			invalidate();
		},
		setPortrait,
		resetCamera() {
			frameSlot.rotation.y = 0;
			setPortrait(false);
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
			if (pedestalObj) disposeObject(pedestalObj);
			frameCache.forEach((grp) => disposeObject(grp));
			frameCache.clear();
			disposeObject(fxSlot);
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
