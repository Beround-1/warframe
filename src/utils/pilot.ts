import {
	AnimationMixer,
	DirectionalLight,
	HemisphereLight,
	PerspectiveCamera,
	Scene,
	WebGLRenderer,
	ACESFilmicToneMapping,
	PMREMGenerator,
	Mesh,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export async function mountPilot(panel: HTMLElement) {
	const stage = panel.querySelector<HTMLElement>('[data-stage]')!;
	const poster = stage.querySelector('img')!;
	const play = panel.querySelector<HTMLButtonElement>('[data-play]')!;
	const spin = panel.querySelector<HTMLButtonElement>('[data-spin]')!;
	const portrait = panel.querySelector<HTMLButtonElement>('[data-portrait]')!;
	const home = panel.querySelector<HTMLButtonElement>('[data-home]')!;
	const start = panel.querySelector<HTMLButtonElement>('[data-start]')!;
	const status = panel.querySelector<HTMLElement>('[data-status]')!;
	const canvas = document.createElement('canvas');
	const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
	if (!context) throw Error('WebGL2 unavailable');
	const gltf = await new GLTFLoader().loadAsync(panel.dataset.url!);
	if (!panel.isConnected) return;
	const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
	renderer.toneMapping = ACESFilmicToneMapping;
	renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
	const scene = new Scene();
	const room = new RoomEnvironment();
	const pmrem = new PMREMGenerator(renderer);
	const env = pmrem.fromScene(room, 0.04);
	room.dispose();
	pmrem.dispose();
	scene.environment = env.texture;
	scene.environmentIntensity = 0.55;
	const key = new DirectionalLight(0xffebd9, 2.6);
	key.position.set(-2, 4, 3);
	const rim = new DirectionalLight(
		panel.dataset.light ??
			(panel.dataset.pilot === 'Nadir'
				? 0x55baff
				: panel.dataset.pilot === 'Cirrus'
					? 0x4cffba
					: 0xff7585),
		3.4
	);
	rim.position.set(2, 1, -2);
	scene.add(key, rim, new HemisphereLight(0xfffaff, 0x97b7ef, 1.15), gltf.scene);
	const camera = new PerspectiveCamera(30, 1, 0.01, 30);
	camera.position.set(1.21, 1.65, 4.25);
	const controls = new OrbitControls(camera, canvas);
	controls.target.set(0, 0.87, 0);
	controls.enablePan = false;
	controls.minPolarAngle = 0.5;
	controls.maxPolarAngle = 1.76;
	controls.minDistance = 2;
	controls.maxDistance = 6;
	controls.update();
	controls.saveState();
	const mixer = new AnimationMixer(gltf.scene);
	mixer.clipAction(gltf.animations[0]).play();
	let visible = true,
		handle = 0,
		last = 0,
		disposed = false;
	const reduced = matchMedia('(prefers-reduced-motion: reduce)');
	const noMotion = () => reduced.matches || document.documentElement.dataset.wfMotion === 'off';
	let paused = noMotion(),
		rotating = false,
		closeup = false;
	function render() {
		if (!disposed) renderer.render(scene, camera);
	}
	function frame(time: number) {
		handle = 0;
		if (paused || !visible || document.hidden || disposed) return;
		const dt = last ? Math.min(0.06, (time - last) / 1000) : 0;
		mixer.update(dt);
		if (rotating) gltf.scene.rotation.y = (gltf.scene.rotation.y + (dt * Math.PI) / 13) % (2 * Math.PI);
		last = time;
		render();
		handle = requestAnimationFrame(frame);
	}
	function sync() {
		play.textContent = paused ? 'Включить движение' : 'Пауза';
		spin.setAttribute('aria-pressed', String(rotating));
		portrait.setAttribute('aria-pressed', String(closeup));
		last = 0;
		if (!handle && !paused && !disposed) handle = requestAnimationFrame(frame);
	}
	function preferences() {
		paused = noMotion();
		if (paused) rotating = false;
		sync();
	}
	const intersection = new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		sync();
	});
	intersection.observe(stage);
	const resize = new ResizeObserver(() => {
		const { clientWidth: w, clientHeight: h } = stage;
		if (!w || !h) return;
		camera.aspect = w / h;
		camera.updateProjectionMatrix();
		renderer.setSize(w, h, false);
		render();
	});
	resize.observe(stage);
	controls.addEventListener('change', render);
	canvas.tabIndex = 0;
	canvas.setAttribute(
		'aria-label',
		'Модель пилота ' +
			panel.dataset.pilot +
			'. Стрелки поворачивают, пробел включает паузу, Home сбрасывает вид.'
	);
	canvas.addEventListener('keydown', (e) => {
		if (e.key === ' ') play.click();
		else if (e.key === 'Home') home.click();
		else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
			gltf.scene.rotation.y += e.key === 'ArrowLeft' ? -0.16 : 0.16;
		else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
			camera.position.y += e.key === 'ArrowUp' ? 0.16 : -0.16;
			controls.update();
		} else return;
		e.preventDefault();
		render();
	});
	play.onclick = () => {
		paused = !paused;
		sync();
	};
	spin.onclick = () => {
		rotating = !rotating;
		if (rotating) paused = false;
		sync();
	};
	portrait.onclick = () => {
		closeup = !closeup;
		const offset = camera.position.clone().sub(controls.target).normalize();
		controls.target.set(0, closeup ? 1.41 : 0.87, 0);
		camera.position.copy(controls.target).addScaledVector(offset, closeup ? 2.05 : 4.49);
		controls.update();
		sync();
		render();
	};
	home.onclick = () => {
		rotating = closeup = false;
		gltf.scene.rotation.y = 0;
		controls.reset();
		sync();
		render();
	};
	status.textContent = 'Потяни для поворота · стрелки · пробел для паузы';
	poster.hidden = start.hidden = true;
	portrait.hidden = spin.hidden = home.hidden = play.hidden = false;
	stage.appendChild(canvas);
	canvas.focus({ preventScroll: true });
	document.addEventListener('visibilitychange', sync);
	window.addEventListener('wf:settings-changed', preferences);
	reduced.addEventListener('change', preferences);
	function dispose() {
		if (disposed) return;
		disposed = true;
		window.removeEventListener('pagehide', onHide);
		play.onclick = spin.onclick = portrait.onclick = home.onclick = null;
		cancelAnimationFrame(handle);
		document.removeEventListener('visibilitychange', sync);
		window.removeEventListener('wf:settings-changed', preferences);
		reduced.removeEventListener('change', preferences);
		resize.disconnect();
		intersection.disconnect();
		controls.dispose();
		mixer.stopAllAction();
		gltf.scene.traverse((obj) => {
			if (obj instanceof Mesh) {
				obj.geometry.dispose();
				for (const material of [obj.material].flat()) material.dispose();
			}
		});
		env.dispose();
		renderer.dispose();
		canvas.remove();
	}
	canvas.addEventListener('webglcontextlost', () => {
		dispose();
		poster.hidden = start.hidden = start.disabled = false;
		portrait.hidden = spin.hidden = home.hidden = play.hidden = true;
		status.textContent = 'Графический контекст потерян. Можно повторить загрузку.';
	});
	function onHide(e: PageTransitionEvent) {
		if (!e.persisted) dispose();
	}
	window.addEventListener('pagehide', onHide);
	sync();
	return dispose;
}
