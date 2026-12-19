import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { alignTennoGen } from './tennoAlignment';
import { release } from './terminal/bridgeScene';
export function hall(
	canvas: HTMLCanvasElement,
	people: { name: string; frame: string }[],
	select: (name: string) => void,
	fail: () => void
) {
	const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
	const scene = new T.Scene(),
		camera = new T.PerspectiveCamera(38, 1, 0.1, 90);
	const controls = new OrbitControls(camera, canvas);
	controls.enablePan = false;
	controls.minDistance = 3;
	controls.maxDistance = 16;
	controls.maxPolarAngle = Math.PI * 0.49;
	controls.minPolarAngle = 0.55;
	controls.target.set(0, 1.58, 0);
	const draco = new DRACOLoader().setDecoderPath('/draco/'),
		loader = new GLTFLoader().setDRACOLoader(draco);
	const cyan = new T.MeshBasicMaterial({ color: 0x81eeff }),
		gold = new T.MeshBasicMaterial({ color: 0xf5c689 }),
		metal = new T.MeshStandardMaterial({ color: 0x26354d, metalness: 0.32, roughness: 0.68 });
	function mesh(g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number) {
		const obj = new T.Mesh(g, m);
		obj.position.set(x, y, z);
		scene.add(obj);
		return obj;
	}
	function ring(x: number, y: number, z: number, r: number, mat: T.Material) {
		mesh(new T.TorusGeometry(r, 0.012, 6, 112), mat, x, y, z).rotation.x = Math.PI / 2;
	}
	scene.add(new T.HemisphereLight(0xe5faff, 0xb2bdff, 1.75));
	const key = new T.DirectionalLight(0xffdda6, 3),
		edge = new T.DirectionalLight(0x57eaff, 2.4);
	key.position.set(-3, 6, 4);
	edge.position.set(1, 3, -5);
	scene.add(key, edge);
	mesh(new T.CylinderGeometry(6, 5, 0.42, 64), metal, 0, -0.23, 0);
	for (const r of [3.3, 3.37, 5.6, 5.95]) ring(0, 0, 0, r, r < 4 ? gold : cyan);
	for (let i = 0; i < 20; i++) {
		const a = (i * Math.PI) / 10,
			x = Math.sin(a) * 5.8,
			z = Math.cos(a) * 5.8;
		if (z > -0.5) continue;
		mesh(new T.CylinderGeometry(0.045, 0.19, 5, 6), metal, x, 2.5, z);
		mesh(new T.CylinderGeometry(0.018, 0.022, 4, 6), gold, x * 0.97, 2.5, z * 0.97);
	}
	ring(0, 4.7, 0, 5.8, cyan);
	const avatars: T.Group[] = [];
	let alive = true,
		drag = 0;
	people.forEach(({ frame, name }, i) => {
		const x = (i - (people.length - 1) / 2) * 1.85,
			z = -Math.abs(x) * 0.38;
		mesh(new T.CylinderGeometry(0.89, 1, 0.2, 48), metal, x, 0.09, z);
		ring(x, 0.2, z, 0.84, cyan);
		ring(x, 0.2, z, 0.73, gold);
		loader.load(
			'/models/tennogen/' + frame + '.glb',
			({ scene: model }) => {
				if (!alive) return release(model);
				alignTennoGen(model, frame);
				const box = new T.Box3().setFromObject(model),
					center = box.getCenter(new T.Vector3()),
					s = 2.55 / (box.max.y - box.min.y);
				model.scale.multiplyScalar(s);
				model.position.set(x - center.x * s, 0.2 - box.min.y * s, z - center.z * s);
				const group = new T.Group();
				group.add(model);
				group.userData.name = name;
				scene.add(group);
				avatars.push(group);
				draw();
			},
			undefined,
			() => {
				if (alive) fail();
			}
		);
	});
	const ray = new T.Raycaster();
	function start(e: PointerEvent) {
		drag = e.clientX;
	}
	function hit(e: PointerEvent) {
		if (Math.abs(e.clientX - drag) > 6) return;
		const rect = canvas.getBoundingClientRect();
		ray.setFromCamera(
			new T.Vector2(
				((e.clientX - rect.left) * 2) / rect.width - 1,
				1 - ((e.clientY - rect.top) * 2) / rect.height
			),
			camera
		);
		let obj: T.Object3D | undefined = ray.intersectObjects(avatars, true)[0]?.object;
		while (obj && !obj.userData.name) obj = obj.parent || undefined;
		if (obj) select(obj.userData.name);
	}
	function draw() {
		if (alive) renderer.render(scene, camera);
	}
	function reset() {
		const w = canvas.clientWidth,
			h = canvas.clientHeight;
		if (!w || !h) return;
		renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
		renderer.setSize(w, h, false);
		camera.aspect = w / h;
		camera.position.set(0, 2.3, Math.max(7.3, (people.length * 2.9) / camera.aspect));
		camera.updateProjectionMatrix();
		controls.update();
		draw();
	}
	const ro = new ResizeObserver(reset);
	ro.observe(canvas);
	reset();
	canvas.addEventListener('pointerdown', start);
	canvas.addEventListener('pointerup', hit);
	canvas.addEventListener('dblclick', reset);
	controls.addEventListener('change', draw);
	return () => {
		alive = false;
		ro.disconnect();
		canvas.removeEventListener('pointerdown', start);
		canvas.removeEventListener('pointerup', hit);
		canvas.removeEventListener('dblclick', reset);
		controls.dispose();
		release(scene);
		draco.dispose();
		renderer.dispose();
	};
}
