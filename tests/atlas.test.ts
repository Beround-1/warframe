import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import {
	destinations,
	bodies,
	findPlaces,
	missions,
	worldBody,
	type BodyId,
} from '../src/components/star-chart/origin.ts';
import { type Fissure } from '../src/utils/fissures.ts';

test('each world has a distinct map pin, a node catalogue and both texture resolutions', async () => {
	assert.equal(bodies.size, destinations.length);
	for (const world of Object.values(worldBody)) assert.ok(bodies.has(world));
	for (const body of destinations) {
		assert.ok(missions(body.id, []).length);
		for (const pos of [...body.wide, ...body.tall]) assert.ok(pos > 0 && pos < 100);
		if (body.map)
			for (const dir of ['', 'overview/']) await access('public/textures/origin/' + dir + body.map + '.webp');
	}
});

test('new live nodes and multiple fissures on one node stay selectable without duplicates', () => {
	const base: Fissure = {
		node: 'Bendar Cluster (Earth)',
		tier: 'Lith',
		id: '1',
		mission: 'Стычка',
		enemy: '',
		startsAt: 1,
		expiresAt: 2,
		mode: 'storm',
	};
	const active = new Map<BodyId, Fissure[]>([['Earth', [base, { ...base, id: '2', tier: 'Meso' }]]]);
	const nodes = missions('Earth', active.get('Earth')!);
	assert.equal(nodes.filter((node) => node.name === 'Bendar Cluster').length, 1);
	assert.equal(nodes.find((node) => node.name === 'Bendar Cluster')?.fissures.length, 2);
	assert.equal(findPlaces('земля meso', active)[0].name, 'Bendar Cluster');
	assert.ok(findPlaces('Цетус', active).some((item) => item.name === 'Cetus'));
	assert.equal(findPlaces('Persto', active)[0].body.id, 'Deimos');
	assert.equal(findPlaces('неттакоймиссии', active).length, 0);
});

test('atelier exports are self-contained glTFs with all four editable materials', async () => {
	for (const id of ['excalibur', 'mag', 'volt']) {
		const data = await readFile('public/models/atelier/' + id + '.glb');
		assert.equal(data.toString('ascii', 0, 4), 'glTF');
		assert.equal(data.readUInt32LE(8), data.length);
		const gltf = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)));
		assert.equal(gltf.buffers[0].uri, undefined);
		const names = gltf.materials.map((mat: { name: string }) => mat.name);
		for (const key of ['Primary', 'Secondary', 'Trim', 'Energy']) assert.ok(names.includes(key));
	}
});
