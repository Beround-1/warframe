import * as T from 'three';
import { alignTennoGen } from '../tennoAlignment';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { withBase } from '../../utils/url';

export function release(root: T.Object3D) {
	root.traverse((obj) => {
		if (!(
			obj instanceof T.Mesh ||
			obj instanceof T.Line ||
			obj instanceof T.Points ||
			obj instanceof T.Sprite
		))
			return;
		if (!(obj instanceof T.Sprite)) obj.geometry.dispose();
		for (const mat of [obj.material].flat()) {
			for (const value of Object.values(mat)) if (value instanceof T.Texture) value.dispose();
			mat.dispose();
		}
	});
	root.removeFromParent();
}
export function mountBridge(el: HTMLElement, fallback: () => void) {
	const canvas = el.querySelector('canvas')!;
	const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
	const scene = new T.Scene();
	const camera = new T.OrthographicCamera(-1, 1, 50, -50, 0.1, 300);
	camera.position.z = 100;
	const loader = new GLTFLoader();
	const draco = new DRACOLoader().setDecoderPath(withBase('/draco/'));
	loader.setDRACOLoader(draco);
	const system = new T.Group(),
		dial = new T.Group(),
		stand = new T.Group();
	scene.add(system, dial, stand, new T.HemisphereLight(0xc1e4ff, 0x757286, 1.8));
	for (const [x, y, z, color, power] of [
		[-4, 4, 2, 0xffe0af, 3],
		[3, 3, -3, 0x54eaff, 6],
		[1, 0, 3, 0x80c6ff, 1.6],
	]) {
		const light = new T.DirectionalLight(
			power === 6 && el.dataset.accent ? el.dataset.accent : color,
			power * Number(el.dataset.light || 1)
		);
		light.position.set(x, y, z);
		scene.add(light);
	}
	const glowCanvas = document.createElement('canvas');
	glowCanvas.width = glowCanvas.height = 128;
	const ctx = glowCanvas.getContext('2d')!;
	const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
	gradient.addColorStop(0, '#fff');
	gradient.addColorStop(0.18, '#ffffff88');
	gradient.addColorStop(0.55, '#ffffff22');
	gradient.addColorStop(1, '#ffffff00');
	ctx.fillStyle = gradient;
	ctx.fillRect(0, 0, 128, 128);
	const texture = new T.CanvasTexture(glowCanvas);
	function glow(parent: T.Object3D, size: number, color: number) {
		const sprite = new T.Sprite(
			new T.SpriteMaterial({ map: texture, blending: T.AdditiveBlending, color, depthWrite: false })
		);
		sprite.scale.setScalar(size);
		parent.add(sprite);
		return sprite;
	}
	const core = new T.Mesh(new T.SphereGeometry(1.28, 32, 24), new T.MeshBasicMaterial({ color: 0xfff7cd }));
	system.add(core);
	glow(core, 13, 0xffaf3d);
	const planets: T.Group[] = [];
	for (let i = 0; i < 7; i++) {
		const ring = new T.Group();
		const r = 3.3 + i * 1.95;
		const line = new T.Mesh(
			new T.RingGeometry(r - 0.072, r + 0.072, 160),
			new T.MeshBasicMaterial({
				color: 0x7deaff,
				transparent: true,
				opacity: 0.72,
				side: T.DoubleSide,
				depthWrite: false,
			})
		);
		const planet = new T.Mesh(
			new T.SphereGeometry([0.24, 0.34, 0.47, 0.32, 0.85, 0.7, 0.49][i], 24, 16),
			new T.MeshBasicMaterial({ color: i === 2 ? 0xffd47d : 0xacfaff })
		);
		planet.position.x = r;
		glow(planet, 3.8, i === 2 ? 0xffb644 : 0x23ceff);
		ring.add(line, planet);
		ring.rotation.x = i * 0.018;
		ring.rotation.z = i * 2.39;
		system.add(ring);
		planets.push(ring);
	}
	system.rotation.set(-1.13, 0, 0.1);
	dial.rotation.x = 0.16;
	const beam = glow(dial, 20, 0x35bfff);
	beam.scale.set(12, 24, 1);
	beam.position.y = 5;
	// A small formation crossing the upper viewing window.
	const convoy = new T.Group();
	for (let i = 0; i < 3; i++) {
		const hull = new T.Mesh(
			new T.ConeGeometry(0.26, 3.4, 5),
			new T.MeshStandardMaterial({ color: 0x405276, metalness: 0.45 })
		);
		hull.rotation.z = -Math.PI / 2;
		hull.position.set(-i * 4, i === 1 ? 1.2 : -i * 0.55, 0);
		const exhaust = glow(hull, 1, 0x33dfff);
		exhaust.position.y = -1.7;
		convoy.add(hull);
	}
	convoy.position.set(0, 30, 0);
	scene.add(convoy);
	const dust = [];
	for (let i = 0; i < 240; i++)
		dust.push((Math.random() - 0.5) * 22, Math.random() * 17, (Math.random() - 0.5) * 14);
	dial.add(
		new T.Points(
			new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(dust, 3)),
			new T.PointsMaterial({ color: 0x8beaff, size: 0.11, transparent: true, opacity: 0.75 })
		)
	);
	let alive = true,
		paused = el.dataset.paused === 'true',
		revision = 0,
		raf = 0,
		last = 0,
		time = 0,
		px = 0,
		py = 0,
		tx = 0,
		ty = 0;
	function render() {
		if (alive && !document.hidden) renderer.render(scene, camera);
	}
	loader.load(
		withBase('/models/orbiter.glb'),
		({ scene: model }) => {
			if (!alive) return release(model);
			model.scale.setScalar(24);
			dial.add(model);
			render();
		},
		undefined,
		() => {}
	);
	function select(slug: string) {
		const version = ++revision;
		loader.load(
			withBase('/models/tennogen/' + slug + '.glb'),
			({ scene: model }) => {
				if (!alive || revision !== version) return release(model);
				if (stand.children.length) release(stand.children[0]);
				alignTennoGen(model, slug);
				const bounds = new T.Box3().setFromObject(model);
				const center = bounds.getCenter(new T.Vector3());
				const scale = 46 / (bounds.max.y - bounds.min.y);
				model.scale.multiplyScalar(scale);
				model.position.set(-center.x, -bounds.min.y, -center.z).multiplyScalar(scale);
				stand.add(model);
				render();
			},
			undefined,
			() => {
				if (alive && revision === version) fallback();
			}
		);
	}
	select(el.dataset.pilot!);
	function resize() {
		const width = el.clientWidth,
			height = el.clientHeight;
		const aspect = width / height;
		const small = width <= 760;
		camera.right = 50 * aspect;
		camera.left = -camera.right;
		camera.updateProjectionMatrix();
		renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5, 1900 / width));
		renderer.setSize(width, height, false);
		const size = Math.min(1, aspect * 0.92);
		system.position.set(small ? -aspect * 19 : 0, -8, 0);
		dial.position.set(system.position.x, small ? -19 : -24, 0);
		stand.position.set(aspect * (small ? 24 : 30), small ? -20 : -28, 0);
		stand.scale.setScalar(small ? Math.min(0.72, aspect * 1.1) : size);
		dial.scale.setScalar(small ? Math.min(0.75, aspect * 1.1) : size * 1.18);
		system.scale.setScalar(small ? Math.min(0.75, aspect * 0.99) : size * 1.24);
		render();
	}
	const observer = new ResizeObserver(resize);
	observer.observe(el);
	resize();
	function move(e: PointerEvent) {
		if (e.pointerType !== 'mouse' || paused) return;
		const rect = el.getBoundingClientRect();
		tx = (e.clientX - rect.left) / rect.width - 0.5;
		ty = (e.clientY - rect.top) / rect.height - 0.5;
	}
	function reset() {
		tx = ty = 0;
	}
	el.addEventListener('pointermove', move);
	el.addEventListener('pointerleave', reset);
	function animate(now: number) {
		if (!alive || paused || document.hidden) return;
		raf = requestAnimationFrame(animate);
		if (now - last < 32) return;
		const dt = Math.min(0.08, (now - last) / 1000);
		time += dt;
		convoy.position.set(
			camera.right * (((time / 23 + 0.47) % 1) * 1.68 - 0.84),
			30 + Math.sin(time * 0.12) * 3,
			0
		);
		last = now;
		px += (tx - px) * 0.09;
		py += (ty - py) * 0.09;
		el.style.setProperty('--dx', px * 14 + 'px');
		el.style.setProperty('--dy', py * 9 + 'px');
		camera.position.x = -px * 2;
		camera.position.y = py * 1.25;
		planets.forEach((p, i) => (p.rotation.z += (dt * 0.64) / (1 + i * 0.55)));
		system.rotation.x = -1.13 + py * 0.24;
		stand.rotation.y = -0.35 + px * 0.45 + Math.sin(time * 0.48) * 0.09;
		dial.rotation.y = time * 0.085;
		beam.material.opacity = 0.75 + 0.12 * Math.sin(time * 2);
		render();
	}
	function restart() {
		cancelAnimationFrame(raf);
		render();
		if (!paused && !document.hidden) raf = requestAnimationFrame(animate);
	}
	document.addEventListener('visibilitychange', restart);
	canvas.addEventListener('webglcontextlost', fallback);
	stand.rotation.y = -0.35;
	restart();
	return {
		select,
		approach(arsenal: boolean) {
			const target = arsenal ? stand : system;
			const start = performance.now();
			cancelAnimationFrame(raf);
			function moveIn(now: number) {
				if (!alive) return;
				const t = Math.min(1, Math.max(0, (now - start) / 440));
				const phase = t * t * (3 - 2 * t);
				camera.zoom = 1 + phase * (arsenal ? 1 : 2);
				camera.position.x = target.position.x * phase;
				camera.position.y = (target.position.y + (arsenal ? 22 * stand.scale.x : 0)) * phase;
				camera.updateProjectionMatrix();
				render();
				if (t < 1) raf = requestAnimationFrame(moveIn);
			}
			raf = requestAnimationFrame(moveIn);
		},
		resetView() {
			camera.zoom = 1;
			camera.position.set(0, 0, 100);
			camera.updateProjectionMatrix();
			restart();
		},
		pause(value: boolean) {
			paused = value;
			restart();
		},
		dispose() {
			alive = false;
			cancelAnimationFrame(raf);
			observer.disconnect();
			el.removeEventListener('pointermove', move);
			el.removeEventListener('pointerleave', reset);
			document.removeEventListener('visibilitychange', restart);
			canvas.removeEventListener('webglcontextlost', fallback);
			release(scene);
			draco.dispose();
			renderer.dispose();
		},
	};
}
