import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	frames,
	library,
	starter,
	validKit,
	cost,
	fitSlots,
	bundles,
	setKeys,
} from '../src/utils/workbench.ts';
import { loadouts } from '../src/data/loadouts.ts';
import type { Board } from '../src/utils/daily.ts';

test('every guide opens with all eight mods, unique variants, and a valid set of slots', () => {
	assert.equal(new Set(frames.map((f) => f.id)).size, frames.length);
	assert.equal(new Set(library.map((x) => x.name)).size, library.length);
	for (const g of loadouts) {
		const frame = frames.find((f) => f.id === g.id)!;
		assert.ok(frame, g.id);
		const kit = starter(frame, g.mods);
		assert.equal(kit.parts.length, 8, g.id);
		assert.ok(validKit(frame, kit), g.id);
		assert.deepEqual(fitSlots(kit, frame), kit);
		assert.ok(kit.parts.filter((p) => p.slot === 'match').length <= frame.polarities.length);
	}
});

test('builder checks polarity costs and rejects malformed ranks, duplicate mod families and augments for a different frame', () => {
	const frame = frames.find((f) => f.id === 'volt')!;
	const k = starter(frame, ['Primed Continuity', 'Continuity']);
	assert.equal(k.parts.length, 1);
	const p = k.parts[0];
	const mod = library.find((x) => x.name === p.name)!;
	const drain = mod.drain + p.rank;
	assert.equal(cost(mod, { ...p, slot: 'match' }), Math.ceil(drain / 2));
	assert.equal(cost(mod, { ...p, slot: 'other' }), Math.round(drain * 1.25));
	assert.equal(validKit(frame, { ...k, parts: [p, { ...p, name: 'Continuity', rank: 0 }] }), false);
	assert.equal(validKit(frame, { ...k, parts: [{ ...p, rank: mod.max + 1 }] }), false);
	assert.equal(
		validKit(frame, {
			...k,
			parts: [{ ...p, rank: 0, name: library.find((x) => x.frame && x.frame !== frame.base)!.name }],
		}),
		false
	);
	assert.equal(validKit(frame, { ...k, aura: Infinity }), false);
});

test('set totals require all four single pieces on the same day and reject crossed prices', () => {
	const ids = ['set', ...setKeys].map((s) => 'volt_prime_' + s);
	const items = Object.fromEntries(ids.map((slug) => [slug, { slug, ru: slug, name: slug }]));
	const c = { items, relics: [], tracked: [] };
	const board: Board = {
		dates: [100, 200],
		variants: Object.fromEntries(ids.map((s) => [s, '||'])),
		rows: Object.fromEntries(
			ids.map((s, i) => [
				s,
				[
					[10, 9],
					[i ? 15 : 55, 10],
				],
			])
		),
	};
	const pick = () => bundles(board, c)[0];
	assert.equal(pick().diff, 5);
	for (const pair of [null, [15, 10, 2], [15, 20]] as const) {
		board.rows[ids[1]][1] = pair ? [...pair] : null;
		assert.equal(pick().total, undefined);
		assert.equal(pick().diff, undefined);
	}
});

import { fitRanks } from '../src/utils/workbench.ts';
test('automatic rank fitting preserves mods and polarities, minimizes lost ranks, and reports impossible budgets', () => {
	const f = frames.find((x) => x.id === 'volt')!;
	const input = starter(f, loadouts.find((g) => g.id === 'volt')!.mods);
	const out = fitRanks(input)!;
	const total = (k: typeof input) =>
		k.parts.reduce(
			(s, p) =>
				s +
				cost(
					library.find((m) => m.name === p.name)!,
					p
				),
			0
		);
	assert.ok(total(out) <= 60);
	assert.deepEqual(
		out.parts.map((p) => [p.name, p.slot]),
		input.parts.map((p) => [p.name, p.slot])
	);
	assert.ok(out.parts.every((p, i) => p.rank <= input.parts[i].rank));
	assert.deepEqual(fitRanks(out), out);
	const heavy = library.filter((m) => !m.frame && m.drain > 5).slice(0, 8);
	const tight = starter(
		f,
		heavy.map((x) => x.name)
	);
	tight.reactor = false;
	tight.parts.forEach((x) => (x.slot = 'other'));
	assert.equal(fitRanks(tight), undefined);
});
