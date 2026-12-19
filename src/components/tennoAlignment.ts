import * as THREE from 'three';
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
export function alignTennoGen(root: THREE.Group, slug: string) {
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
