import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	blank,
	bonusChance,
	exportBackup,
	journal,
	parseBackup,
	pickPlan,
	readLimit,
	routePerformance,
	validPersonal,
	type Deal,
	type RunSession,
} from '../src/utils/desk.ts';
import { DAY, HOUR, type Relic, type Quote } from '../src/utils/tenno.ts';
const t = Date.UTC(2026, 11, 16, 15);
const r: Relic = {
	tier: 'Axi',
	id: 'Axi A1',
	sources: [],
	rewards: [
		{ key: 'part', chances: [10, 10, 10, 10], bound: false },
		{ key: 'forma', chances: [90, 90, 90, 90], bound: true },
	],
};
const route = {
	f: {
		tier: 'Omnia',
		id: 'a',
		node: 'Example',
		mission: 'Capture',
		enemy: 'Corpus',
		startsAt: t - 1,
		expiresAt: t + 30 * 60000,
		mode: 'normal' as const,
	},
	duration: 3,
};
test('a plan uses only complete cycles, stock, mode, expiry and reliable estimates', () => {
	const p = { ...blank(), budget: 24 },
		options = { acquire: 2, rank: 2 },
		items = [{ r, value: { ev: 10, missing: 0 } }];
	const best = pickPlan(p, options, [route], items, t, false)[0];
	assert.deepEqual([best.runs, best.minutes, best.expected, best.traces], [4, 20, 40, 200]);
	assert.equal(pickPlan({ ...p, budget: 80 }, options, [route], items, t, false)[0].runs, 6);
	assert.equal(
		pickPlan({ ...p, onlyMine: true, stock: { 'Axi A1': 2 } }, options, [route], items, t, false)[0]
			.expected,
		20
	);
	assert.equal(pickPlan({ ...p, onlyMine: true }, options, [route], items, t, false).length, 0);
	assert.equal(pickPlan(p, options, [route], items, t, true).length, 0);
	assert.equal(pickPlan(p, options, [route], items, t + 29 * 60000, false).length, 0);
	assert.equal(pickPlan({ ...p, mode: 'storm' }, options, [route], items, t, false).length, 0);
	assert.equal(
		pickPlan(p, options, [route], [{ r, value: { ev: 999, missing: 0.01 } }], t, false).length,
		0
	);
	assert.ok(
		Math.abs(
			bonusChance(r, 0, 4, 2, { part: { price: 100, stale: false } })!.probability - (1 - 0.9 ** 8)
		) < 1e-10
	);
});
test('journal includes right edge and excludes old or future transactions, protects backup input', () => {
	const base: Deal = { at: t, id: 'one', price: 10, units: 2, side: 'sell', name: 'Test' };
	const deals: Deal[] = [
		base,
		{ ...base, id: 'two', at: t - DAY, side: 'buy' },
		{ ...base, id: '3', price: 3, side: 'buy', at: t - HOUR },
		{ ...base, id: '4', at: t + 1 },
	];
	const j = journal(deals, 1, t);
	assert.deepEqual(
		[j.sell, j.buy, j.net, j.list.length, j.buckets[22].buy, j.buckets[23].sell],
		[20, 6, 14, 2, 6, 20]
	);
	assert.equal(journal(deals, 7, t).net, -6);
	assert.equal(validPersonal({ ...blank(), deals, stock: { 'Requiem Eterna': 1 } }), true);
	assert.equal(validPersonal({ ...blank(), deals: [base, base] }), false);
	assert.equal(validPersonal({ ...blank(), deals: [{ ...base, units: -1 }] }), false);
	assert.equal(validPersonal({ ...blank(), deals: [{ ...base, slug: 'constructor' }] }), false);
});
test('limits switch sides, observe minimum lots and reject crossed or expired quotes', () => {
	const limit = { slug: 'a', direction: 'buy' as const, price: 20 };
	const q: Quote = { ask: 15, askUnits: 3, bid: 10, t, buyers: 3, sellers: 5 };
	const check = (quote: Quote) => readLimit(limit, { a: [quote] }, undefined, undefined, t);
	assert.equal(check(q).met, true);
	assert.equal(check(q).units, 3);
	assert.equal(
		readLimit({ ...limit, direction: 'sell' }, { a: [q] }, undefined, undefined, t).met,
		false
	);
	assert.equal(check({ ...q, bid: 30 }).met, false);
	assert.equal(check({ ...q, t: t - 6 * HOUR }).met, false);
});
test('run sessions aggregate actual plat/hour across acquire, open, and trade time, and backup preserves all state', () => {
	const sellDeal: Deal = {
		id: 'sale1',
		at: t - 3600_000,
		name: 'Volt Prime Blueprint',
		units: 1,
		price: 45,
		side: 'sell',
		slug: 'volt_prime_blueprint',
	};
	const run: RunSession = {
		id: 'run1',
		at: t - 2 * 3600_000,
		relicId: 'Axi A1',
		mission: 'Захват · Hepit',
		runs: 4,
		expectedPlat: 40,
		acquireMin: 10,
		openMin: 15,
		tradeMin: 5,
		drops: ['Volt Prime Blueprint'],
		actualPlat: 15,
		dealIds: ['sale1'],
	};
	const perf = routePerformance([run], [sellDeal], 7, t);
	assert.equal(perf.routes.length, 1);
	assert.equal(perf.routes[0].actualPlat, 60);
	assert.equal(perf.routes[0].totalMin, 30);
	assert.equal(perf.routes[0].actualRate, 120);
	assert.equal(perf.totals.expectedPlat, 40);

	const personal = { ...blank(), deals: [sellDeal], runs: [run] };
	const farm = { days: 7 as const, rank: 3, party: 4, run: 4, acquire: 2, daily: true };
	const kits = { volt: { parts: [{ name: 'Intensify', rank: 5, slot: 'match' }], reactor: true, aura: 0 } };
	const exported = exportBackup(personal, ['volt_prime_blueprint'], farm, kits);
	const imported = parseBackup(JSON.parse(JSON.stringify(exported)), () => true);
	assert.ok(imported);
	assert.equal(imported.format, 'tenno-personal-2');
	assert.deepEqual(imported.favorites, ['volt_prime_blueprint']);
	assert.deepEqual(imported.farm, farm);
	assert.deepEqual(imported.kits, kits);
	assert.equal(imported.data.runs?.length, 1);

	const legacy = parseBackup({ format: 'tenno-personal-1', data: personal }, () => true);
	assert.ok(legacy);
	assert.equal(legacy.format, 'tenno-personal-1');
	assert.equal(parseBackup({ format: 'tenno-personal-2', data: { ...personal, goal: -5 } }, () => true), undefined);
	assert.equal(parseBackup({ format: 'tenno-personal-2', data: personal, kits: { volt: 'bad' } }, () => false), undefined);
});
