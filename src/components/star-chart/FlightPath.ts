import * as T from 'three';
import type { BodyId } from './origin';
import { maxStops } from './flight';
export function createFlightPath() {
	const group = new T.Group();
	const segments = 48;
	const track = new T.BufferGeometry();
	const vertices = new T.BufferAttribute(new Float32Array(3 * (segments * maxStops + 1)), 3);
	track.setAttribute('position', vertices);
	const line = new T.Line(
		track,
		new T.LineBasicMaterial({ color: 0xffdd90, transparent: true, opacity: 0.95, depthWrite: false })
	);
	line.frustumCulled = false;
	group.add(line);
	const beacon = new T.Mesh(new T.OctahedronGeometry(5), new T.MeshBasicMaterial({ color: 0xfff8dd }));
	group.add(beacon);
	const rings = Array.from({ length: maxStops }, () => {
		const ring = new T.Mesh(
			new T.RingGeometry(0.956, 1, 72),
			new T.MeshBasicMaterial({ color: 0xffca74, transparent: true, opacity: 0.84, depthWrite: false })
		);
		group.add(ring);
		return ring;
	});
	function place(ids: BodyId[], worlds: { body: { id: BodyId }; x: number; y: number; radius: number }[]) {
		const points = ids.map((id) => worlds.find((w) => w.body.id === id)!);
		group.visible = points.length > 0;
		rings.forEach((ring, i) => {
			const p = points[i];
			ring.visible = !!p;
			if (!p) return;
			ring.scale.setScalar(p.radius + 9);
			ring.position.set(p.x, p.y, -2);
		});
		const length = (points.length - 1) * segments;
		beacon.visible = line.visible = length > 0;
		if (length <= 0) return;
		for (let j = 1; j < points.length; j++) {
			const a = points[j - 1],
				b = points[j];
			for (let i = 0; i <= segments; i++) {
				const t = i / segments,
					bend = Math.sin(Math.PI * t) * 0.15;
				vertices.setXYZ(
					(j - 1) * segments + i,
					a.x + (b.x - a.x) * t - (b.y - a.y) * bend,
					a.y + (b.y - a.y) * t + (b.x - a.x) * bend,
					-4
				);
			}
		}
		vertices.needsUpdate = true;
		track.setDrawRange(0, length + 1);
	}
	function move(time: number) {
		if (!group.visible || !beacon.visible) return;
		const u = ((time * segments) / 2.5) % (track.drawRange.count - 1);
		const i = Math.floor(u),
			t = u - i;
		beacon.position.set(
			vertices.getX(i) * (1 - t) + vertices.getX(i + 1) * t,
			vertices.getY(i) * (1 - t) + vertices.getY(i + 1) * t,
			5
		);
		beacon.rotation.z = time;
	}
	return { group, place, move };
}
