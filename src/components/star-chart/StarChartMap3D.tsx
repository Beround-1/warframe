import { useEffect, useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { withBase } from '../../utils/url';
import { countdown } from '../terminal/model';

export type MapWorldId = 'cetus' | 'earth' | 'vallis' | 'cambion' | 'duviri' | 'zariman';

export type MapWorldInput = {
	id: MapWorldId;
	hub: string;
	planet: string;
	phaseLabel: string;
	tone: 'warm' | 'cool' | 'void' | 'crimson' | 'gold';
	state: string;
	expiry?: number;
};

type Props = {
	worlds: MapWorldInput[];
	selected: MapWorldId;
	now: number;
	onSelect: (id: MapWorldId) => void;
};

const TONE_HEX: Record<MapWorldInput['tone'], number> = {
	warm: 0xffa63d,
	cool: 0x38bdf8,
	crimson: 0xff4538,
	gold: 0xfacc15,
	void: 0x2dd4bf,
};

const DUVIRI_SPIRAL_HEX: Record<string, number> = {
	joy: 0xffd15c,
	anger: 0xff415c,
	envy: 0x2ce8b5,
	sorrow: 0x4ca6ff,
	fear: 0x52f2ff,
};

/** Build a soft radial glow texture on an offscreen 2D canvas for flares and Void rifts. */
function makeGlowTexture(
	inner: string,
	mid: string,
	outer: string,
	anamorphic = false
): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	canvas.width = anamorphic ? 512 : 256;
	canvas.height = 256;
	const ctx = canvas.getContext('2d')!;
	const cx = canvas.width / 2;
	const cy = canvas.height / 2;
	const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 126);
	grad.addColorStop(0, inner);
	grad.addColorStop(0.28, mid);
	grad.addColorStop(1, outer);
	ctx.fillStyle = grad;
	ctx.fillRect(0, 0, canvas.width, canvas.height);
	if (anamorphic) {
		const streak = ctx.createLinearGradient(0, cy, canvas.width, cy);
		streak.addColorStop(0, 'rgba(255,255,255,0)');
		streak.addColorStop(0.25, mid);
		streak.addColorStop(0.5, inner);
		streak.addColorStop(0.75, mid);
		streak.addColorStop(1, 'rgba(255,255,255,0)');
		ctx.fillStyle = streak;
		ctx.fillRect(0, cy - 5, canvas.width, 10);
	}
	return canvas;
}

export function StarChartMap3D({ worlds, selected, now, onSelect }: Props) {
	const hostRef = useRef<HTMLDivElement>(null);
	const pinsRef = useRef<Record<string, HTMLButtonElement | null>>({});
	const worldsRef = useRef(worlds);
	const selectedRef = useRef(selected);
	const onSelectRef = useRef(onSelect);
	worldsRef.current = worlds;
	selectedRef.current = selected;
	onSelectRef.current = onSelect;

	const [ready, setReady] = useState(false);
	const [webglError, setWebglError] = useState(false);
	const resetViewRef = useRef<(() => void) | null>(null);
	const focusWorldRef = useRef<((id: MapWorldId) => void) | null>(null);
	const mountedRef = useRef(false);

	useEffect(() => {
		if (!mountedRef.current) {
			mountedRef.current = true;
			return;
		}
		focusWorldRef.current?.(selected);
	}, [selected]);

	useEffect(() => {
		const host = hostRef.current;
		if (!host) return;
		let disposed = false;
		let rafId = 0;
		let cleanup: (() => void) | undefined;

		(async () => {
			try {
				const [THREE, { OrbitControls }, { GLTFLoader }] = await Promise.all([
					import('three'),
					import('three/examples/jsm/controls/OrbitControls.js'),
					import('three/examples/jsm/loaders/GLTFLoader.js'),
				]);
				if (disposed || !host.isConnected) return;

				const canvas = document.createElement('canvas');
				const ctx = canvas.getContext('webgl2', { antialias: true, alpha: true });
				if (!ctx) {
					setWebglError(true);
					return;
				}

				const renderer = new THREE.WebGLRenderer({
					canvas,
					context: ctx,
					antialias: true,
					alpha: true,
					powerPreference: 'high-performance',
				});
				renderer.toneMapping = THREE.ACESFilmicToneMapping;
				renderer.toneMappingExposure = 1.18;
				renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
				host.replaceChildren(canvas);

				const scene = new THREE.Scene();

				const camera = new THREE.PerspectiveCamera(
					40,
					Math.max(host.clientWidth, 320) / Math.max(host.clientHeight, 320),
					0.1,
					220
				);
				const isNarrow = host.clientWidth < 520;
				const DEFAULT_POS = new THREE.Vector3(0, isNarrow ? 21.5 : 15.8, isNarrow ? 30.5 : 23.2);
				const DEFAULT_TARGET = new THREE.Vector3(0, 0.2, 0.4);
				camera.position.copy(DEFAULT_POS);

				const controls = new OrbitControls(camera, canvas);
				controls.target.copy(DEFAULT_TARGET);
				controls.enableDamping = true;
				controls.dampingFactor = 0.06;
				controls.minDistance = 4.2;
				controls.maxDistance = 36;
				controls.maxPolarAngle = Math.PI * 0.48;
				controls.minPolarAngle = 0.18;
				controls.update();

				// Lighting: Strong central Solar point light (authentic day/night terminators!) + cool Void fill
				const sunLight = new THREE.PointLight(0xffe7ba, 95, 0, 1.35);
				sunLight.position.set(0, 0.4, 0);
				const hemi = new THREE.HemisphereLight(0x6bd5ff, 0x091320, 0.45);
				const rim = new THREE.DirectionalLight(0x4dd7ff, 0.65);
				rim.position.set(-14, 9, -12);
				scene.add(sunLight, hemi, rim);

				// Starfield background
				const starCount = 650;
				const starPos = new Float32Array(starCount * 3);
				for (let i = 0; i < starCount; i++) {
					const r = 34 + Math.random() * 48;
					const theta = Math.random() * Math.PI * 2;
					const phi = Math.acos(2 * Math.random() - 1);
					starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
					starPos[i * 3 + 1] = r * Math.cos(phi) * 0.65;
					starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
				}
				const starGeo = new THREE.BufferGeometry();
				starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
				scene.add(
					new THREE.Points(
						starGeo,
						new THREE.PointsMaterial({
							color: 0xcbe8ff,
							size: 0.16,
							transparent: true,
							opacity: 0.65,
						})
					)
				);

				// Central Sun + anamorphic golden solar flare (per StarChartLateGame.jpg)
				const sunCore = new THREE.Mesh(
					new THREE.SphereGeometry(0.62, 24, 24),
					new THREE.MeshBasicMaterial({ color: 0xfff0c2 })
				);
				scene.add(sunCore);

				const sunFlareTex = new THREE.CanvasTexture(
					makeGlowTexture('rgba(255,244,205,0.95)', 'rgba(255,180,82,0.42)', 'rgba(255,150,50,0)', true)
				);
				const sunFlare = new THREE.Sprite(
					new THREE.SpriteMaterial({
						map: sunFlareTex,
						transparent: true,
						blending: THREE.AdditiveBlending,
						depthWrite: false,
					})
				);
				sunFlare.scale.set(9.5, 4.8, 1);
				scene.add(sunFlare);

				// Elliptical dotted Orrery rings & radial sector lines (authentic Warframe Star Chart!)
				const orbitRadii = [
					[3.6, 2.7],
					[5.8, 4.3],
					[8.3, 6.2],
					[10.9, 8.1],
					[13.6, 10.1],
				];
				for (let idx = 0; idx < orbitRadii.length; idx++) {
					const [rx, rz] = orbitRadii[idx];
					const segs = 128;
					const pts = new Float32Array(segs * 3);
					for (let i = 0; i < segs; i++) {
						const a = (i / segs) * Math.PI * 2;
						pts[i * 3] = Math.cos(a) * rx;
						pts[i * 3 + 1] = 0;
						pts[i * 3 + 2] = Math.sin(a) * rz;
					}
					const geo = new THREE.BufferGeometry();
					geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
					scene.add(
						new THREE.Points(
							geo,
							new THREE.PointsMaterial({
								color: idx === orbitRadii.length - 1 ? 0x62efff : 0x89b7d9,
								size: 0.08,
								transparent: true,
								opacity: idx === orbitRadii.length - 1 ? 0.55 : 0.34,
							})
						)
					);
				}

				// Radial sector spokes
				const spokePts: number[] = [];
				for (let i = 0; i < 12; i++) {
					const a = (i / 12) * Math.PI * 2;
					spokePts.push(Math.cos(a) * 1.4, 0, Math.sin(a) * 1.05);
					spokePts.push(Math.cos(a) * 14.5, 0, Math.sin(a) * 10.8);
				}
				const spokeGeo = new THREE.BufferGeometry();
				spokeGeo.setAttribute('position', new THREE.Float32BufferAttribute(spokePts, 3));
				scene.add(
					new THREE.LineSegments(
						spokeGeo,
						new THREE.LineBasicMaterial({ color: 0x8cc2e6, transparent: true, opacity: 0.11 })
					)
				);

				// Load textures
				const texLoader = new THREE.TextureLoader();
				const loadTex = (path: string, srgb = true) => {
					const t = texLoader.load(withBase(path));
					t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
					return t;
				};
				const earthDayTex = loadTex('/textures/planets/earth_day.jpg');
				const earthNightTex = loadTex('/textures/planets/earth_night.jpg');
				const earthCloudsTex = loadTex('/textures/planets/earth_clouds.png');
				const venusTex = loadTex('/textures/planets/venus.jpg');
				const marsTex = loadTex('/textures/planets/mars.jpg');
				const jupiterTex = loadTex('/textures/planets/jupiter.jpg');
				const saturnTex = loadTex('/textures/planets/saturn.jpg');
				const saturnRingTex = loadTex('/textures/planets/saturn_ring.png');

				const pickables: Array<{ mesh: import('three').Object3D; id: MapWorldId }> = [];
				const worldAnchors = new Map<MapWorldId, import('three').Object3D>();
				const worldRings = new Map<MapWorldId, import('three').Mesh>();

				const makeSelectorRing = (radius: number, id: MapWorldId) => {
					const ring = new THREE.Mesh(
						new THREE.RingGeometry(radius * 1.24, radius * 1.35, 48),
						new THREE.MeshBasicMaterial({
							color: 0xffffff,
							side: THREE.DoubleSide,
							transparent: true,
							opacity: 0.45,
						})
					);
					ring.rotation.x = -Math.PI / 2;
					worldRings.set(id, ring);
					return ring;
				};

				// 1. EARTH (Cetus + Earth Forest) at right-inner orbit (matching StarChartLateGame.jpg)
				const earthGroup = new THREE.Group();
				earthGroup.position.set(4.8, 0, 1.5);
				const earthMesh = new THREE.Mesh(
					new THREE.SphereGeometry(1.05, 40, 32),
					new THREE.MeshStandardMaterial({
						map: earthDayTex,
						emissiveMap: earthNightTex,
						emissive: new THREE.Color(0xffb56b),
						emissiveIntensity: 0.45,
						roughness: 0.72,
						metalness: 0.08,
					})
				);
				const earthClouds = new THREE.Mesh(
					new THREE.SphereGeometry(1.08, 36, 28),
					new THREE.MeshStandardMaterial({
						map: earthCloudsTex,
						transparent: true,
						opacity: 0.52,
						depthWrite: false,
						roughness: 0.9,
					})
				);
				const earthAtmos = new THREE.Mesh(
					new THREE.SphereGeometry(1.13, 32, 24),
					new THREE.MeshBasicMaterial({
						color: 0x4db8ff,
						transparent: true,
						opacity: 0.14,
						side: THREE.BackSide,
					})
				);
				earthGroup.add(earthMesh, earthClouds, earthAtmos, makeSelectorRing(1.15, 'cetus'));
				// Secondary anchor for Earth Forest node clearly separated above-left of Earth
				const earthForestAnchor = new THREE.Object3D();
				earthForestAnchor.position.set(-0.9, 1.6, -0.5);
				earthGroup.add(earthForestAnchor);
				scene.add(earthGroup);
				worldAnchors.set('cetus', earthGroup);
				worldAnchors.set('earth', earthForestAnchor);
				pickables.push({ mesh: earthMesh, id: 'cetus' });

				// 2. VENUS (Fortuna / Orb Vallis) at lower center-left orbit (cleanly separated from Duviri)
				const venusGroup = new THREE.Group();
				venusGroup.position.set(-2.2, 0, 4.3);
				const venusMesh = new THREE.Mesh(
					new THREE.SphereGeometry(0.86, 36, 28),
					new THREE.MeshStandardMaterial({
						map: venusTex,
						color: 0xe6be8a,
						roughness: 0.78,
						metalness: 0.06,
					})
				);
				const venusHalo = new THREE.Mesh(
					new THREE.SphereGeometry(0.92, 32, 24),
					new THREE.MeshBasicMaterial({
						color: 0xf4c27a,
						transparent: true,
						opacity: 0.12,
						side: THREE.BackSide,
					})
				);
				venusGroup.add(venusMesh, venusHalo, makeSelectorRing(0.95, 'vallis'));
				scene.add(venusGroup);
				worldAnchors.set('vallis', venusGroup);
				pickables.push({ mesh: venusMesh, id: 'vallis' });

				// 3. Ambient Context Planets (Mercury, Mars, Jupiter, Saturn, Void Rift)
				const marsMesh = new THREE.Mesh(
					new THREE.SphereGeometry(0.55, 28, 22),
					new THREE.MeshStandardMaterial({ map: marsTex, roughness: 0.85 })
				);
				marsMesh.position.set(2.4, 0, -4.4);
				scene.add(marsMesh);

				const mercuryMesh = new THREE.Mesh(
					new THREE.SphereGeometry(0.42, 24, 18),
					new THREE.MeshStandardMaterial({ color: 0x8f877b, roughness: 0.9 })
				);
				mercuryMesh.position.set(-3.4, 0, 0.7);
				scene.add(mercuryMesh);

				const jupiterMesh = new THREE.Mesh(
					new THREE.SphereGeometry(1.32, 36, 28),
					new THREE.MeshStandardMaterial({ map: jupiterTex, roughness: 0.72 })
				);
				jupiterMesh.position.set(-7.6, 0, 0.6);
				scene.add(jupiterMesh);

				const saturnGroup = new THREE.Group();
				saturnGroup.position.set(-6.4, 0, 5.2);
				const saturnMesh = new THREE.Mesh(
					new THREE.SphereGeometry(0.92, 32, 24),
					new THREE.MeshStandardMaterial({ map: saturnTex, roughness: 0.76 })
				);
				const saturnRings = new THREE.Mesh(
					new THREE.RingGeometry(1.18, 1.98, 48),
					new THREE.MeshBasicMaterial({
						map: saturnRingTex,
						side: THREE.DoubleSide,
						transparent: true,
						opacity: 0.82,
					})
				);
				saturnRings.rotation.x = Math.PI * 0.42;
				saturnRings.rotation.y = 0.22;
				saturnGroup.add(saturnMesh, saturnRings);
				scene.add(saturnGroup);

				// Void Rift on far left (per StarChartLateGame.jpg)
				const voidFlareTex = new THREE.CanvasTexture(
					makeGlowTexture('rgba(220,250,255,0.95)', 'rgba(85,220,255,0.38)', 'rgba(40,120,220,0)', true)
				);
				const voidRift = new THREE.Sprite(
					new THREE.SpriteMaterial({
						map: voidFlareTex,
						transparent: true,
						blending: THREE.AdditiveBlending,
						depthWrite: false,
					})
				);
				voidRift.position.set(-11.4, 0.2, 0.2);
				voidRift.scale.set(5.0, 2.2, 1);
				scene.add(voidRift);

				// 4. GLB Models built with Sculta: Deimos, Zariman 10-0, Duviri
				const gltfLoader = new GLTFLoader();
				const deimosGroup = new THREE.Group();
				deimosGroup.position.set(6.2, 0.15, -4.4);
				deimosGroup.add(makeSelectorRing(1.05, 'cambion'));
				scene.add(deimosGroup);
				worldAnchors.set('cambion', deimosGroup);

				const zarimanGroup = new THREE.Group();
				zarimanGroup.position.set(-8.6, 0.45, -4.2);
				zarimanGroup.add(makeSelectorRing(1.15, 'zariman'));
				const zarimanRift = new THREE.Sprite(
					new THREE.SpriteMaterial({
						map: voidFlareTex,
						transparent: true,
						blending: THREE.AdditiveBlending,
						depthWrite: false,
					})
				);
				zarimanRift.scale.set(4.0, 4.0, 1);
				zarimanGroup.add(zarimanRift);
				scene.add(zarimanGroup);
				worldAnchors.set('zariman', zarimanGroup);

				const duviriGroup = new THREE.Group();
				duviriGroup.position.set(5.8, 0.4, 5.6);
				duviriGroup.add(makeSelectorRing(1.1, 'duviri'));
				scene.add(duviriGroup);
				worldAnchors.set('duviri', duviriGroup);

				// Dynamic material handles for live cycle tinting
				const deimosGlowMats: import('three').MeshStandardMaterial[] = [];
				const duviriGlowMats: import('three').MeshStandardMaterial[] = [];

				const loadModel = async (
					url: string,
					target: import('three').Group,
					worldId: MapWorldId,
					scaleTarget: number,
					onMaterial?: (mat: import('three').MeshStandardMaterial) => void
				) => {
					const gltf = await gltfLoader.loadAsync(withBase(url));
					if (disposed) return;
					const model = gltf.scene;
					const box = new THREE.Box3().setFromObject(model);
					const size = box.getSize(new THREE.Vector3());
					const center = box.getCenter(new THREE.Vector3());
					model.position.sub(center);
					const s = scaleTarget / (Math.max(size.x, size.y, size.z) || 1);
					model.scale.setScalar(s);
					model.traverse((obj) => {
						if (obj instanceof THREE.Mesh) {
							pickables.push({ mesh: obj, id: worldId });
							const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
							for (const m of mats) {
								if (m instanceof THREE.MeshStandardMaterial) onMaterial?.(m);
							}
						}
					});
					target.add(model);
				};

				void Promise.all([
					loadModel('/models/deimos.glb', deimosGroup, 'cambion', 2.0, (m) => {
						if (m.name === 'InfestedGlow' || m.name === 'TendrilGlow') deimosGlowMats.push(m);
					}),
					loadModel('/models/zariman.glb', zarimanGroup, 'zariman', 2.25),
					loadModel('/models/duviri.glb', duviriGroup, 'duviri', 2.0, (m) => {
						if (m.name === 'DuviriSpiral') duviriGlowMats.push(m);
					}),
				]).catch(() => {});

				// Camera glide target
				let glideTarget: import('three').Vector3 | null = null;
				let glidePos: import('three').Vector3 | null = null;
				focusWorldRef.current = (id: MapWorldId) => {
					const anchor = worldAnchors.get(id);
					if (!anchor) return;
					const wp = new THREE.Vector3();
					anchor.getWorldPosition(wp);
					glideTarget = wp.clone();
					const dir = wp.lengthSq() > 0.01 ? wp.clone().normalize() : new THREE.Vector3(0, 0, 1);
					glidePos = wp
						.clone()
						.add(new THREE.Vector3(dir.x * 3.8, 3.8, dir.z * 3.8 + 4.4));
				};
				resetViewRef.current = () => {
					glideTarget = DEFAULT_TARGET.clone();
					glidePos = DEFAULT_POS.clone();
				};

				// Click / raycast selection on planets
				const raycaster = new THREE.Raycaster();
				const pointer = new THREE.Vector2();
				let downX = 0;
				let downY = 0;
				const onPointerDown = (e: PointerEvent) => {
					downX = e.clientX;
					downY = e.clientY;
					glideTarget = null;
					glidePos = null;
				};
				const onPointerUp = (e: PointerEvent) => {
					if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
					const rect = canvas.getBoundingClientRect();
					pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
					pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
					raycaster.setFromCamera(pointer, camera);
					const hits = raycaster.intersectObjects(
						pickables.map((p) => p.mesh),
						false
					);
					if (hits.length) {
						const found = pickables.find((p) => p.mesh === hits[0].object);
						if (found) onSelectRef.current(found.id);
					}
				};
				canvas.addEventListener('pointerdown', onPointerDown);
				canvas.addEventListener('pointerup', onPointerUp);

				const resize = () => {
					const w = host.clientWidth;
					const h = host.clientHeight;
					if (!w || !h) return;
					camera.aspect = w / h;
					camera.updateProjectionMatrix();
					renderer.setSize(w, h, false);
				};
				const ro = new ResizeObserver(resize);
				ro.observe(host);
				resize();

				const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
				const tmpVec = new THREE.Vector3();
				let lastTime = 0;

				const tick = (t: number) => {
					if (disposed) return;
					rafId = requestAnimationFrame(tick);
					const dt = lastTime ? Math.min(0.05, (t - lastTime) / 1000) : 0;
					lastTime = t;

					if (!reduced && !document.hidden) {
						earthMesh.rotation.y += dt * 0.08;
						earthClouds.rotation.y += dt * 0.11;
						venusMesh.rotation.y += dt * 0.06;
						marsMesh.rotation.y += dt * 0.07;
						jupiterMesh.rotation.y += dt * 0.09;
						saturnMesh.rotation.y += dt * 0.07;
						deimosGroup.rotation.y += dt * 0.12;
						zarimanGroup.position.y = 0.5 + Math.sin(t * 0.0011) * 0.12;
						duviriGroup.rotation.y = Math.sin(t * 0.0005) * 0.25;
						duviriGroup.position.y = 0.45 + Math.cos(t * 0.001) * 0.1;
					}

					// Smooth camera fly-to
					if (glideTarget && glidePos) {
						controls.target.lerp(glideTarget, 0.08);
						camera.position.lerp(glidePos, 0.08);
						if (controls.target.distanceTo(glideTarget) < 0.04 && camera.position.distanceTo(glidePos) < 0.06) {
							glideTarget = null;
							glidePos = null;
						}
					}

					// Live phase tinting on Deimos, Duviri & selection rings
					const currentWorlds = worldsRef.current;
					for (const w of currentWorlds) {
						const ring = worldRings.get(w.id);
						if (ring) {
							const mat = ring.material as import('three').MeshBasicMaterial;
							const isSel = w.id === selectedRef.current;
							mat.color.setHex(isSel ? 0xff4263 : TONE_HEX[w.tone]);
							mat.opacity = isSel ? 0.92 : 0.42;
						}
						if (w.id === 'cambion') {
							const c = w.state === 'vome' ? 0x38d9f5 : 0xff5a16;
							for (const m of deimosGlowMats) {
								m.color.setHex(c);
								m.emissive.setHex(c);
							}
						}
						if (w.id === 'duviri') {
							const c = DUVIRI_SPIRAL_HEX[w.state] ?? 0x52f2ff;
							for (const m of duviriGlowMats) {
								m.color.setHex(c);
								m.emissive.setHex(c);
							}
						}
					}

					controls.update();
					renderer.render(scene, camera);

					// Project 3D anchors to 2D overlay labels with dynamic bounds & anti-overlap
					const width = host.clientWidth;
					const height = host.clientHeight;
					const placed: Array<{ x: number; y: number; w: number; h: number }> = [];
					for (const w of currentWorlds) {
						const el = pinsRef.current[w.id];
						const anchor = worldAnchors.get(w.id);
						if (!el || !anchor) continue;
						anchor.getWorldPosition(tmpVec);
						tmpVec.y += w.id === 'cetus' ? -0.95 : w.id === 'earth' ? 0.55 : 1.2;
						tmpVec.project(camera);
						const inFront = tmpVec.z > -1 && tmpVec.z < 1;
						const inView = Math.abs(tmpVec.x) <= 1.06 && Math.abs(tmpVec.y) <= 1.06;
						const visible = inFront && inView;
						const pw = el.offsetWidth || 104;
						const ph = el.offsetHeight || 34;
						const px = (tmpVec.x * 0.5 + 0.5) * width;
						const py = (-tmpVec.y * 0.5 + 0.5) * height;
						let cx = Math.max(pw / 2 + 8, Math.min(width - pw / 2 - 8, px));
						let cy = Math.max(58, Math.min(height - ph / 2 - 8, py));
						if (visible) {
							for (const prev of placed) {
								const dx = cx - prev.x;
								const dy = cy - prev.y;
								const minW = (pw + prev.w) / 2 + 6;
								const minH = (ph + prev.h) / 2 + 4;
								if (Math.abs(dx) < minW && Math.abs(dy) < minH) {
									cy = dy >= 0 ? Math.min(height - ph / 2 - 8, prev.y + minH) : Math.max(58, prev.y - minH);
								}
							}
							placed.push({ x: cx, y: cy, w: pw, h: ph });
						}
						el.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) translate(-50%, -50%)`;
						el.style.opacity = visible ? '1' : '0';
						el.style.pointerEvents = visible ? 'auto' : 'none';
					}
				};

				setReady(true);
				rafId = requestAnimationFrame(tick);

				cleanup = () => {
					cancelAnimationFrame(rafId);
					ro.disconnect();
					canvas.removeEventListener('pointerdown', onPointerDown);
					canvas.removeEventListener('pointerup', onPointerUp);
					controls.dispose();
					renderer.dispose();
					canvas.remove();
				};
			} catch {
				if (!disposed) setWebglError(true);
			}
		})();

		return () => {
			disposed = true;
			cleanup?.();
		};
	}, []);

	return (
		<div className="scMap scMap3d" role="region" aria-label="3D Звёздная карта Системы Источника">
			<div className="scCanvasHost" ref={hostRef} />

			<div className="scMapTop">
				<div className="scMapTitle">
					<span>ORIGIN SYSTEM</span>
					<small>
						{webglError
							? '3D недоступно'
							: ready
								? 'Тяните для обзора · колёсико — зум · клик по планете'
								: 'Загрузка 3D-карты…'}
					</small>
				</div>

				<button
					type="button"
					className="scResetCam"
					onClick={() => resetViewRef.current?.()}
					title="Сбросить камеру на всю Систему"
				>
					<Maximize2 size={14} /> Обзор системы
				</button>
			</div>

			<div className="scPinLayer">
				{worlds.map((w) => {
					const isSelected = w.id === selected;
					return (
						<button
							key={w.id}
							ref={(el) => {
								pinsRef.current[w.id] = el;
							}}
							type="button"
							className={
								'scPin' + (isSelected ? ' is-selected' : '') + ' tone-' + w.tone
							}
							aria-pressed={isSelected}
							onClick={() => onSelect(w.id)}
						>
							<span className="scDiamond" aria-hidden="true" />
							<span className="scPinText">
								<b>{w.hub}</b>
								<small>
									{w.phaseLabel} · {w.expiry ? countdown(w.expiry, now) : '--:--:--'}
								</small>
							</span>
						</button>
					);
				})}
			</div>
		</div>
	);
}
