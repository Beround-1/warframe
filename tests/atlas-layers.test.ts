import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { bodies, type BodyId } from '../src/components/star-chart/origin.ts';
import { dropsByWorld, resources, regional, profitable } from '../src/components/star-chart/layers.ts';
import type { Relic } from '../src/utils/tenno.ts';
import type { Fissure } from '../src/utils/fissures.ts';

test('resource overlays only reference selectable regions', () => {
	for (const regions of Object.values(resources))
		for (const id of regions) assert.ok(bodies.has(id as BodyId));
	assert.ok(regional('Earth').includes('Нейроды'));
	assert.deepEqual(resources['Кристалл аргона'], ['Void']);
});

const relic: Relic = { id: 'Lith A1', tier: 'Lith', rewards: [], sources: [] };
test('relic results keep rotations, sort chances and skip unknown nodes', () => {
	const sources = ['Mantle · Earth', 'Atlantis · Earth', 'Mantle · Earth', 'Mantle · Elsewhere'].map(
		(node, i) => ({ node, chance: i + 1, rotation: String(i), mission: 'Capture' })
	);
	const rows = dropsByWorld([{ ...relic, sources }]);
	assert.equal(rows.size, 1);
	assert.deepEqual(
		rows.get('Earth')?.map((r) => r.rotation),
		['2', '0']
	);
});

test('profit excludes incompatible and expiring fissures and normalizes time', () => {
	const prices = { reference: false, ranked: [{ r: relic, value: { ev: 6, missing: 0 } }] };
	const event: Fissure = {
		node: 'Mantle (Earth)',
		id: 'a',
		mission: 'Захват',
		tier: 'Lith',
		mode: 'normal',
		enemy: 'Grineer',
		startsAt: 0,
		expiresAt: 400000,
	};
	const events = [event, { ...event, id: 'b', tier: 'Axi' }, { ...event, id: 'c', expiresAt: 120000 }];
	const rows = profitable(events, prices, 0, () => 2);
	assert.deepEqual(
		rows.map((r) => r.f.id),
		['a']
	);
	assert.equal(rows[0].rate, 180);
});

test('bundled node rewards contain percentages and keep relics in the live catalogue', async () => {
	const data = JSON.parse(await readFile('public/atlas-rewards.json', 'utf8')) as Record<
		string,
		[string, string, number][]
	>;
	assert.ok(data['Cassini (Saturn)'].length);
	for (const rows of Object.values(data))
		for (const [, name, chance] of rows) {
			assert.ok(chance > 0 && chance <= 100);
			assert.doesNotMatch(name, /\bRelic\b/i);
		}
});
