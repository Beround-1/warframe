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

// Broken plates, outlying fragments and industrial spires share a single draw.
function fragments(fortress: boolean, seed: number, count: number) {
	const random = randomSequence(seed);
	const geometry = fortress ? new THREE.BoxGeometry() : new THREE.DodecahedronGeometry();
	const rock = new THREE.MeshStandardMaterial({
		roughness: 0.74,
		metalness: fortress ? 0.58 : 0.18,
		flatShading: true,
	});
	const dust = new THREE.InstancedMesh(geometry, rock, count);
	const item = new THREE.Object3D();
	for (let i = 0; i < count; i++) {
		const angle = random() * Math.PI * 2;
		const dist = fortress ? 0.84 + random() * 0.26 : 1.03 + random() ** 2 * 0.53;
		item.position
			.set(Math.cos(angle), (random() - 0.5) * 1.24, Math.sin(angle))
			.normalize()
			.multiplyScalar(dist);
		const sz = 0.012 + random() ** 4 * (fortress ? 0.22 : 0.07);
		item.scale.set(sz, sz * 1.4, sz * (fortress ? 2 : 0.72));
		item.lookAt(0, 0, 0);
		item.rotateZ(random() * 0.47);
		item.updateMatrix();
		dust.setMatrixAt(i, item.matrix);
		dust.setColorAt(
			i,
			new THREE.Color(fortress ? (i % 21 === 2 ? 0xff3127 : 0x504952) : i % 9 === 2 ? 0xe4b471 : 0xa4988b)
		);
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
	if (skin) solid.add(new THREE.Mesh(surfaceGeometry(id), skin));
	if (id === 'Saturn') solid.add(ringSystem(textures));
	if (id === 'Lua' || id === 'Kuva Fortress') solid.add(fragments(id === 'Kuva Fortress', 353, 230));
	const tendrils = id === 'Deimos' ? growths(solid) : null;
	let disposed = false;
	if (id === 'Zariman' || id === 'Duviri') {
		const isShip = id === 'Zariman';
		modelLoader.load(
			withBase('/models/' + id.toLowerCase() + '.glb'),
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
				hull.scale.setScalar((isShip ? 2.6 : 2.17) / Math.max(size.x, size.y, size.z));
				hull.rotation.set(0.18, isShip ? -0.95 : 0, isShip ? -0.88 : -0.14);
				hull.traverse((mesh) => {
					if (!(mesh instanceof THREE.Mesh)) return;
					const mat = mesh.material;
					if (mat.name === 'ZarimanStone' || mat.name === 'DuviriBronze') {
						mat.color.set(0x66778b);
						mat.metalness = 0.37;
					}
					if (mat.name === 'OrokinGold' || mat.name === 'DuviriGold') {
						mat.color.set(0xe0b675);
						mat.metalness = 0.52;
					}
				});
				solid.add(hull);
				refresh();
			},
			undefined,
			() => {
				/* The rift remains navigable if the mesh is offline. */
			}
		);
	}
	if (id === 'Void') haze.scale.set(3.5, 1.7, 1);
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
		animate(time: number, spin: number, tilt: number, focus: number, x: number, phaseColor?: string) {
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
					THREE.MathUtils.lerp(-0.85 * Math.tanh(x / 52), -0.66, focus),
					0.47,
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
					if (skin) skin.uniforms.rim.value = tint.value;
				}
			}
		},
		dispose() {
			disposed = true;
		},
	};
}
