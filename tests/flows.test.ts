import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	DAY,
	HOUR,
	comparisonSummary,
	fits,
	live,
	metrics,
	valueOfRelic,
	type Feed,
	type Relic,
} from '../src/utils/tenno.ts';
import { parseFissures } from '../src/utils/fissures.ts';
import { basket, outlookDiagnosis } from '../src/utils/analysis.ts';
import {
	blank,
	journal,
	pickPlan,
	readLimit,
	routePerformance,
	type Deal,
	type RunSession,
} from '../src/utils/desk.ts';
import { buildFor } from '../src/data/farmBuilds.ts';
import { loadouts } from '../src/data/loadouts.ts';
import { computeStats, frames, starter, validKit } from '../src/utils/workbench.ts';
import { openStore } from '../server/store.ts';

const now = Date.UTC(2026, 11, 16, 18);

test('Flow 1: Today -> Fissure -> Relic -> Price -> Build', () => {
	const fissures = parseFissures([
		{
			id: 'f1',
			node: 'Hepit (Void)',
			tier: 'Lith',
			missionType: 'Capture',
			enemy: 'Corpus',
			activation: new Date(now - 10 * 60_000).toISOString(),
			expiry: new Date(now + 45 * 60_000).toISOString(),
		},
	]);
	const active = live(fissures, now);
	assert.equal(active.length, 1);

	const relic: Relic = {
		id: 'Lith V1',
		tier: 'Lith',
		sources: [],
		rewards: [
			{ key: 'volt_prime_bp', chances: [10, 20, 30, 40], bound: false },
			{ key: 'forma', chances: [90, 80, 70, 60], bound: true },
		],
	};
	assert.equal(fits(active[0].tier, relic), true);

	const utcDay = Math.floor(now / DAY) * DAY;
	const daily = Array.from({ length: 30 }, (_, i) => ({
		t: utcDay - (30 - i) * DAY,
		price: 50 + (i % 3),
		volume: 10,
	}));
	const entry = {
		at: now - HOUR,
		data: {
			hourly: [
				{ t: now - 2 * HOUR, price: 50, volume: 4 },
				{ t: now - HOUR, price: 52, volume: 6 },
			],
			daily,
		},
	};
	const feed: Feed = {
		catalog: {
			at: now,
			data: {
				tracked: ['volt_prime_bp'],
				relics: [relic],
				items: {
					volt_prime_bp: { slug: 'volt_prime_bp', name: 'Volt Prime Blueprint', ru: 'Вольт Прайм: Чертёж' },
				},
			},
		},
		market: { closed: { volt_prime_bp: entry }, books: {} },
		issues: [],
	};
	const summary = comparisonSummary(feed, now);
	assert.equal(summary.fresh24h, 1);
	const price = metrics(entry, 1, now);
	const val = valueOfRelic(relic, 3, 1, { volt_prime_bp: price });
	assert.ok(val && val.ev > 20 && val.missing === 0);

	const diag = outlookDiagnosis(entry.data, now);
	assert.ok(diag.range && diag.range.tests > 0);

	const buildId = buildFor(active[0]);
	const guide = loadouts.find((x) => x.id === buildId)!;
	const frame = frames.find((f) => f.id === guide.id)!;
	const kit = starter(frame, guide.mods, guide.aura, guide.exilus);
	assert.equal(validKit(frame, kit), true);
	assert.ok(computeStats(frame, kit).ehp > 0);
});

test('Flow 2: Baro -> Budget -> Mod -> Price Limit', () => {
	const offers = [
		{ slug: 'primed_continuity', ducats: 350, credits: 110_000, price: 65 },
		{ slug: 'primed_flow', ducats: 350, credits: 110_000, price: 60 },
		{ slug: 'primed_pressure_point', ducats: 385, credits: 300_000, price: 45 },
	];
	const pick = basket(offers, 700);
	assert.equal(pick.mods.length, 2);
	assert.equal(pick.value, 125);

	const chosen = pick.mods[0];
	const limit = { slug: chosen.slug, direction: 'buy' as const, price: 65 };
	const books = {
		[chosen.slug]: [{ t: now - 30 * 60_000, ask: 60, bid: 50, sellers: 8, buyers: 4, askUnits: 1 }],
	};
	const status = readLimit(limit, books, undefined, undefined, now);
	assert.equal(status.met, true);
	assert.equal(status.priceNow, 60);
});

test('Flow 3: Plan -> Run Session -> Trade -> Weekly Summary', () => {
	const relic: Relic = {
		id: 'Axi L1',
		tier: 'Axi',
		sources: [],
		rewards: [
			{ key: 'gold_part', chances: [10, 10, 10, 10], bound: false },
			{ key: 'forma', chances: [90, 90, 90, 90], bound: true },
		],
	};
	const fissure = {
		id: 'f2',
		node: 'Apollo (Lua)',
		mission: 'Сбой',
		enemy: 'Corpus',
		tier: 'Axi',
		startsAt: now - 10 * 60_000,
		expiresAt: now + 50 * 60_000,
		mode: 'normal' as const,
	};
	const person = { ...blank(), budget: 30 };
	const planned = pickPlan(
		person,
		{ acquire: 2, rank: 0 },
		[{ f: fissure, duration: 5 }],
		[{ r: relic, value: { ev: 15, missing: 0 } }],
		now,
		false
	);
	assert.equal(planned.length, 1);
	assert.equal(planned[0].runs, 4);

	const deal: Deal = {
		id: 'd-flow-1',
		at: now - 5 * 60_000,
		name: 'Gold Part',
		units: 1,
		price: 75,
		side: 'sell',
		slug: 'gold_part',
	};
	const session: RunSession = {
		id: 's-flow-1',
		at: now - 10 * 60_000,
		relicId: planned[0].r.id,
		mission: `${planned[0].f.mission} · ${planned[0].f.node}`,
		runs: planned[0].runs,
		expectedPlat: planned[0].expected,
		acquireMin: 8,
		openMin: 20,
		tradeMin: 2,
		drops: ['Gold Part'],
		actualPlat: 0,
		dealIds: [deal.id],
	};
	const weekJournal = journal([deal], 7, now);
	assert.equal(weekJournal.net, 75);

	const perf = routePerformance([session], [deal], 7, now);
	assert.equal(perf.totals.expectedPlat, 60);
	assert.equal(perf.totals.actualPlat, 75);
	assert.equal(perf.totals.totalMin, 30);
	assert.equal(perf.totals.actualRate, 150);
});

test('Recovery after market pause never creates duplicate rows in Postgres', async () => {
	const store = await openStore();
	try {
		const series = {
			hourly: [{ t: now - HOUR, price: 30, volume: 4 }],
			daily: [{ t: now - DAY, price: 28, volume: 9 }],
		};
		const quote = { t: now - HOUR, ask: 31, bid: 27, sellers: 5, buyers: 3 };
		for (let attempt = 0; attempt < 3; attempt++) {
			await store.savePrice('primed_flow', 0, series, now + attempt * 1000);
			await store.savePrice('primed_flow', 0, quote, now + attempt * 1000);
		}
		const { rows } = await store.db.query<{ c: number }>('SELECT count(*)::int AS c FROM prices');
		assert.equal(rows[0].c, 2);
	} finally {
		await store.db.close();
	}
});
