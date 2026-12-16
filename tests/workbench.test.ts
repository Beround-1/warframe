import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	frames,
	library,
	starter,
	validKit,
	cost,
	auraBonus,
	kitCapacity,
	kitDrain,
	computeStats,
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

test('aura, exilus, special mod restrictions and final stats match in-game Warframe rules', () => {
	const volt = frames.find((f) => f.id === 'volt')!;
	const energySiphon = library.find((m) => m.name === 'Energy Siphon')!;
	const steelCharge = library.find((m) => m.name === 'Steel Charge')!;
	assert.equal(auraBonus(energySiphon, { name: 'Energy Siphon', rank: 5, slot: 'match' }), 14);
	assert.equal(auraBonus(energySiphon, { name: 'Energy Siphon', rank: 5, slot: 'none' }), 7);
	assert.equal(auraBonus(energySiphon, { name: 'Energy Siphon', rank: 5, slot: 'other' }), 5);
	assert.equal(auraBonus(steelCharge, { name: 'Steel Charge', rank: 5, slot: 'match' }), 18);
	assert.equal(auraBonus(steelCharge, { name: 'Steel Charge', rank: 5, slot: 'other' }), 7);

	const kit = starter(
		volt,
		['Vitality', 'Redirection', 'Intensify', 'Continuity', 'Streamline', 'Stretch', 'Flow', 'Augur Message'],
		'Energy Siphon',
		'Rush'
	);
	assert.equal(validKit(volt, kit), true);
	assert.equal(kitCapacity(kit), 60 + 5); // Volt auraPolarity is madurai, Energy Siphon is naramon -> 5
	assert.ok(kitDrain(kit) > 0);
	const stats = computeStats(volt, kit);
	// Volt R30: HP 270 (+100% -> 540), Shield 455 (+100% -> 910), Armor 105, Energy 100 (+100% -> 200), Sprint 1 (+30% -> 1.3)
	assert.equal(stats.health, 540);
	assert.equal(stats.shield, 910);
	assert.equal(stats.armor, 105);
	assert.equal(stats.energy, 200);
	assert.equal(stats.sprint, 1.3);
	assert.equal(stats.strength, 130);
	assert.equal(stats.duration, 154);
	assert.equal(stats.efficiency, 130);
	assert.equal(stats.range, 145);

	// Exilus rejects non-exilus and duplicate family across main + exilus
	assert.equal(
		validKit(volt, { ...kit, exilus: { name: 'Intensify', rank: 5, slot: 'none' } }),
		false
	);
	assert.equal(
		validKit(volt, {
			...kit,
			parts: [{ name: 'Rush', rank: 5, slot: 'none' }],
			exilus: { name: 'Rush', rank: 5, slot: 'none' },
		}),
		false
	);

	// Special mod restrictions: Steel Fiber vs Umbral Fiber, Precision Intensify vs Intensify, Hatred trio allowed
	assert.equal(
		validKit(volt, starter(volt, ['Steel Fiber', 'Umbral Fiber'])),
		true // starter skips duplicate family so length becomes 1
	);
	assert.equal(starter(volt, ['Steel Fiber', 'Umbral Fiber']).parts.length, 1);
	assert.equal(starter(volt, ['Precision Intensify', 'Intensify']).parts.length, 1);
	assert.equal(
		starter(volt, ["Amar's Hatred", "Boreal's Hatred", "Nira's Hatred"]).parts.length,
		3
	);

	// 3 Umbral mods on Excalibur Umbra (+75% Umbral Intensify -> +77% Str; +80% Umbral Vitality/Fiber -> +180% HP/Armor)
	const umbra = frames.find((f) => f.id === 'excalibur_umbra')!;
	const umbraKit = starter(umbra, ['Umbral Intensify', 'Umbral Vitality', 'Umbral Fiber']);
	const uStats = computeStats(umbra, umbraKit);
	assert.equal(uStats.umbraCount, 3);
	assert.equal(uStats.strength, 177);
	assert.equal(uStats.health, Math.round(270 * 2.8));
	assert.equal(uStats.armor, Math.round(315 * 2.8));

	// Catalyzing Shields x0.20 + Efficiency cap 175%
	const capKit = starter(volt, ['Catalyzing Shields', 'Streamline', 'Fleeting Expertise']);
	const capStats = computeStats(volt, capKit);
	assert.equal(capStats.shield, Math.round(455 * 0.2));
	assert.equal(capStats.efficiencyRaw, 190);
	assert.equal(capStats.efficiency, 175);
});
