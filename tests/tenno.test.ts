import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import {
	HOUR,
	DAY,
	metrics,
	freshness,
	comparisonSummary,
	impact,
	live,
	parseCetus,
	cetusCycleAt,
	CYCLE_SEQUENCES,
	projectCycle,
	fits,
	valueOfRelic,
	farmSeries,
	type Relic,
	type Series,
} from '../src/utils/tenno.ts';
import { parseFissures, displayFissure } from '../src/utils/fissures.ts';
import { readCatalog, readVisits, readBook, readClosed, readWorld } from '../server/sources.ts';
import { openStore } from '../server/store.ts';

const t = Date.UTC(2026, 11, 15);
const row = (time: number, price = 10, volume = 2) => ({ t: time, price, volume });
const r: Relic = {
	tier: 'Lith',
	id: 'Lith A1',
	sources: [],
	rewards: [
		{ key: 'gold', bound: false, chances: [10, 20, 30, 40] },
		{ key: 'forma', bound: true, chances: [90, 80, 70, 60] },
	],
};
const prices = { gold: { price: 100, stale: false } };
const approx = (x: number, y: number) => assert.ok(Math.abs(x - y) < 1e-6, x + ' versus ' + y);

test('only recent data from tracked items counts after a restart', () => {
	const entry = { at: t, data: { hourly: [row(t - HOUR)], daily: [] } };
	const feed = {
		catalog: { at: t, data: { tracked: ['a', 'b', 'c'], items: {}, relics: [] } },
		market: { closed: { oldRotation: entry, a: entry, b: { ...entry, at: t - 5 * HOUR } }, books: {} },
		issues: [],
	};
	assert.deepEqual(freshness(feed, t), { fresh: 1, total: 3 });
	assert.deepEqual(freshness(feed, t + 5 * HOUR), { fresh: 0, total: 3 });
});
test('Tau nodes use the public location while keeping the mission identity', () => {
	const f = {
		id: 'test',
		node: 'TauNode155',
		mission: 'Оборона',
		mode: 'normal' as const,
		enemy: '',
		tier: 'Omnia',
		startsAt: 0,
		expiresAt: HOUR,
	};
	assert.deepEqual(displayFissure(f), { ...f, node: 'Silica (Perita)', mission: 'Защита инженера' });
	const future = { ...f, node: 'New sector' };
	assert.equal(displayFissure(future), future);
});

test('fissures use half-open UTC intervals, skip malformed rows and deduplicate IDs', () => {
	const raw = {
		id: 'A',
		node: 'Hepit',
		tier: 'Lith',
		missionType: 'Capture',
		activation: new Date(t).toISOString(),
		expiry: new Date(t + HOUR).toISOString(),
		isStorm: true,
	};
	const list = parseFissures([raw, null, raw, { ...raw, id: 'bad', expiry: 'no' }]);
	assert.equal(list.length, 1);
	assert.equal(list[0].mission, 'Захват');
	assert.equal(list[0].mode, 'storm');
	assert.equal(live(list, t - 1).length, 0);
	assert.equal(live(list, t).length, 1);
	assert.equal(live(list, t + HOUR).length, 0);
	assert.deepEqual(parseFissures([]), []);
	assert.throws(() => parseFissures([null]));
});
test('Omnia only accepts the four regular eras', () => {
	for (const tier of ['Lith', 'Meso', 'Neo', 'Axi']) assert.equal(fits('Omnia', { ...r, tier }), true);
	for (const tier of ['Requiem', 'Vanguard']) assert.equal(fits('Omnia', { ...r, tier }), false);
	assert.equal(fits('Neo', r), false);
	assert.equal(fits('Lith', r), true);
});
test('solo and four equal rolls, no multiplying the common reward', () => {
	approx(valueOfRelic(r, 0, 1, prices)!.ev, 10);
	approx(valueOfRelic(r, 0, 4, prices)!.ev, 100 * (1 - 0.9 ** 4));
	approx(valueOfRelic(r, 3, 2, prices)!.ev, 64);
	assert.equal(valueOfRelic(r, 4, 4, prices), undefined);
	assert.equal(valueOfRelic(r, 1, 0, prices), undefined);
	approx(valueOfRelic(r, 0, 1, {})!.missing, 0.1);
	approx(valueOfRelic(r, 1, 1, { gold: { ...prices.gold, stale: true } })!.missing, 0.2);
});
test('incomplete periods stay separate and prices are volume weighted', () => {
	const series: Series = {
		hourly: [row(t - 25 * HOUR, 5), row(t - DAY, 10, 3), row(t - HOUR, 20, 1), row(t, 1000)],
		daily: [row(t - 8 * DAY, 20), row(t - 7 * DAY, 15), row(t - DAY, 25), row(t, 1000)],
	};
	const entry = { data: series, at: t };
	const h = metrics(entry, 1, t + 2000)!;
	assert.equal(h.price, 12.5);
	assert.equal(h.volume, 4);
	assert.equal(h.n, 2);
	assert.equal(h.change, 150);
	const week = metrics(entry, 7, t)!;
	assert.equal(week.price, 20);
	assert.equal(week.change, 0);
	assert.ok(metrics(entry, 7, t + 5 * HOUR)!.stale);
	assert.equal(metrics(entry, 7, t + 30 * DAY), undefined);
});
test('farm chart closes at current EV per hour and does not invent missing observations', () => {
	const gold = { at: t, data: { hourly: [row(t - 2 * HOUR, 100, 4), row(t - HOUR, 100)], daily: [] } };
	const history = farmSeries(r, 0, 1, 10, 1, t, { gold });
	assert.equal(history.length, 1);
	approx(history[0].price, 60);
	assert.deepEqual(farmSeries(r, 0, 4, 10, 7, t, { gold }), []);
});
test('closed orders keep a single observation for the requested rank and time', () => {
	const a = { datetime: new Date(t).toISOString(), mod_rank: 0, volume: 7, wa_price: 30 };
	const series = readClosed(
		{
			payload: {
				statistics_closed: { '48hours': [a, a, { ...a, mod_rank: 10, wa_price: 250 }], '90days': [] },
			},
		},
		0
	);
	assert.deepEqual(series.hourly, [row(t, 30, 7)]);
	assert.throws(() =>
		readClosed({ payload: { statistics_closed: { '48hours': [a], '90days': [] } } }, 10)
	);
});
test('snapshots ignore hidden and offline listings, do not mix ranks, never retain users', () => {
	const a = {
		rank: 0,
		visible: true,
		platinum: 20,
		type: 'sell',
		user: { status: 'online', name: 'private' },
	};
	assert.deepEqual(
		readBook(
			{
				data: [
					a,
					{ ...a, platinum: 10, visible: false },
					{ ...a, rank: 1, platinum: 5 },
					{ ...a, type: 'buy', platinum: 9 },
					{ ...a, user: { status: 'offline' }, platinum: 2 },
				],
			},
			t + 100,
			0
		),
		{ t, ask: 20, bid: 9, sellers: 1, buyers: 1 }
	);
});
test('archive parses only common visit dates and requires complete before/after samples', () => {
	const lua = `["One"] = {
	Name = "Test",
	DucatCost = 350,
	CreditCost = 100000,
	OfferingDates = {"2026-11-27"},
	TennoConOfferingDates = {"2026-07-11"}
	}`;
	const list = readVisits(lua, t);
	assert.equal(list.length, 1);
	assert.equal(list[0].offers[0].ducats, 350);
	const p = [-3, -2, -1, 0, 1, 2, 3, 4, 5].map((d) =>
		row(t + d * DAY, d < 0 ? 20 : d < 3 ? 1000 : 10, d < 0 ? 1 : 3)
	);
	assert.equal(impact(p, t + 14 * HOUR)!.price, -50);
	assert.equal(impact(p, t + 14 * HOUR)!.volume, 200);
	assert.equal(impact(p.slice(1), t), undefined);
});
test('real drop shapes aggregate duplicate entries only inside the same rotation and normalize Eterna', () => {
	const drops = Array.from({ length: 100 }, (_, i) =>
		['Intact', 'Exceptional', 'Flawless', 'Radiant'].map((state) => ({
			tier: 'Lith',
			relicName: 'X' + i,
			state,
			rewards: [2, 11, 11, 25.33, 25.33, 25.33].map((chance, k) => ({ itemName: 'reward' + k, chance })),
		}))
	).flat();
	drops.push({
		tier: 'Requiem',
		relicName: 'ETERNA',
		state: 'Intact',
		rewards: Array.from({ length: 8 }, (_, i) => ({ itemName: 'mod' + i, chance: 9.5 })),
	});
	const item = { itemName: 'Lith X1 Relic', chance: 6.67 };
	const catalog = readCatalog(
		drops,
		{
			Void: { Hepit: { isEvent: false, gameMode: 'Capture', rewards: { A: [item, item], B: [item] } } },
		},
		[],
		[]
	);
	const e = catalog.relics.find((x) => x.id === 'Requiem Eterna')!;
	assert.equal(e.rewards.length, 8);
	assert.equal(
		e.rewards.reduce((v, w) => v + w.chances[0], 0),
		100
	);
	assert.deepEqual(
		catalog.relics[1].sources.map((s) => s.chance),
		[13.34, 6.67]
	);
});
test('Postgres upserts, independent series and restore of the last valid result', async () => {
	const store = await openStore();
	try {
		const data = { hourly: [row(t)], daily: [] };
		for (let i = 0; i < 2; i++) {
			await store.savePrice('mod', 0, data, t);
			await store.savePrice('mod', 0, { t, buyers: 2 + i, sellers: 10 }, t);
			await store.saveVisit(
				{ start: t, end: t + 2 * DAY, offers: [{ name: 'Test', credits: 100, ducats: 50 }] },
				t
			);
		}
		await store.save('world', parseFissures([]), t);
		await assert.rejects(async () => store.save('world', parseFissures([null]), t + 1));
		assert.equal((await store.load('world'))?.at, t);
		assert.equal((await store.visits(t)).length, 1);
		const feed = await store.market(t, { mod: { rank: 0 } });
		assert.equal(feed.books.mod.length, 1);
		assert.equal(feed.books.mod[0].buyers, 3);
		assert.equal(feed.closed.mod.data.hourly[0].price, 10);
		assert.deepEqual((await store.market(t, { mod: { rank: 10 } })).closed, {});
		const dump = await store.db.dumpDataDir('gzip');
		const restored = new PGlite({ loadDataDir: dump });
		try {
			const { rows } = await restored.query<{ n: number }>('SELECT count(*)::int AS n FROM prices');
			assert.equal(rows[0].n, 2);
		} finally {
			await restored.close();
		}
	} finally {
		await store.db.close();
	}
});
test('comparisonSummary counts 24h and 7d usable items separately and readCatalog expands by demand', () => {
	const feed = {
		catalog: {
			at: t,
			data: {
				tracked: ['a', 'b', 'c'],
				items: {
					a: { slug: 'a', name: 'A', ru: 'А' },
					b: { slug: 'b', name: 'B', ru: 'Б' },
					c: { slug: 'c', name: 'C', ru: 'В' },
					extra: { slug: 'extra', name: 'Extra', ru: 'Экстра' },
				},
				relics: [],
			},
		},
		market: {
			closed: {
				a: {
					at: t,
					data: {
						hourly: [row(t - 2 * HOUR, 10, 3), row(t - HOUR, 12, 3)],
						daily: [row(t - 2 * DAY, 10, 3), row(t - DAY, 12, 3)],
					},
				},
				b: {
					at: t,
					data: {
						hourly: [],
						daily: [row(t - 2 * DAY, 15, 3), row(t - DAY, 16, 3)],
					},
				},
				c: {
					at: t - 5 * HOUR,
					data: { hourly: [row(t - 6 * HOUR, 20, 6)], daily: [row(t - DAY, 20, 6)] },
				},
			},
			books: { a: [{ t: t - HOUR, sellers: 2, buyers: 1, ask: 12 }] },
		},
		issues: [],
	};
	const summary = comparisonSummary(feed, t);
	assert.deepEqual([summary.tracked, summary.catalogTotal, summary.fresh24h, summary.fresh7d, summary.stale], [3, 4, 1, 2, 1]);
	const drops = Array.from({ length: 100 }, (_, i) =>
		['Intact', 'Exceptional', 'Flawless', 'Radiant'].map((state) => ({
			tier: 'Lith',
			relicName: 'D' + i,
			state,
			rewards: [2, 11, 11, 25.33, 25.33, 25.33].map((chance, k) => ({ itemName: 'r' + k, chance })),
		}))
	).flat();
	const expanded = readCatalog(
		drops,
		{ Void: { Hepit: { isEvent: false, gameMode: 'Capture', rewards: { A: [{ itemName: 'Lith D1 Relic', chance: 10 }] } } } },
		[{ slug: 'extra_set', tags: ['set'], i18n: { en: { name: 'Extra Set' } } }],
		[],
		['extra_set']
	);
	assert.ok(expanded.tracked.includes('extra_set'));
});
test('the GLB contains the animated seven-joint rig and a seamless six-second clip', async () => {
	const bytes = await readFile('public/models/aster.glb');
	assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
	const doc = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
	assert.equal(doc.skins[0].joints.length, 7);
	assert.equal(doc.animations[0].name, 'Idle');
	let moving = false;
	for (const s of doc.animations[0].samplers) {
		const input = doc.accessors[s.input];
		approx(input.max[0] - input.min[0], 6);
		const out = doc.accessors[s.output],
			view = doc.bufferViews[out.bufferView];
		const components = out.type === 'VEC4' ? 4 : 3;
		const offset = 28 + bytes.readUInt32LE(12) + (view.byteOffset ?? 0) + (out.byteOffset ?? 0);
		for (let i = 0; i < components; i++) {
			const read = (k: number) =>
				bytes.readFloatLE(offset + k * (view.byteStride ?? components * 4) + 4 * i);
			approx(read(0), read(out.count - 1));
			if (Math.abs(read(0) - read(Math.floor(out.count * 0.25))) > 0.01) moving = true;
		}
	}
	assert.ok(moving);
});
test('Cetus cycle parses from world state and projects across day/night transitions', () => {
	const expiry = t + 40 * 60_000;
	const world = readWorld({
		timestamp: new Date(t).toISOString(),
		fissures: [],
		voidTrader: {
			activation: new Date(t - HOUR).toISOString(),
			expiry: new Date(t + HOUR).toISOString(),
			location: 'Strata Relay',
			inventory: [],
		},
		news: [],
		cetusCycle: {
			isDay: true,
			activation: new Date(expiry - 100 * 60_000).toISOString(),
			expiry: new Date(expiry).toISOString(),
		},
	});
	assert.deepEqual(world.cetus, {
		isDay: true,
		activation: expiry - 100 * 60_000,
		expiry,
	});
	assert.equal(cetusCycleAt(world.cetus, t)?.isDay, true);
	assert.equal(cetusCycleAt(world.cetus, t)?.expiry, expiry);
	const night = cetusCycleAt(world.cetus, expiry)!;
	assert.equal(night.isDay, false);
	assert.equal(night.expiry, expiry + 50 * 60_000);
	const nextDay = cetusCycleAt(world.cetus, expiry + 50 * 60_000)!;
	assert.equal(nextDay.isDay, true);
	assert.equal(nextDay.expiry, expiry + 150 * 60_000);
	assert.equal(parseCetus({ isDay: true }), undefined);
});
test('all six open-world cycles parse from world state and advance smoothly across phases', () => {
	const exp = t + 30 * 60_000;
	const world = readWorld({
		timestamp: new Date(t).toISOString(),
		fissures: [],
		voidTrader: {
			activation: new Date(t - HOUR).toISOString(),
			expiry: new Date(t + HOUR).toISOString(),
			location: 'Kronia Relay',
			inventory: [],
		},
		news: [],
		cetusCycle: { isDay: true, expiry: new Date(exp).toISOString() },
		earthCycle: { isDay: false, state: 'night', expiry: new Date(exp).toISOString() },
		vallisCycle: { isWarm: false, state: 'cold', expiry: new Date(exp).toISOString() },
		cambionCycle: { state: 'fass', expiry: new Date(exp).toISOString() },
		duviriCycle: {
			state: 'envy',
			expiry: new Date(exp).toISOString(),
			choices: [{ category: 'normal', choices: ['Ash', 'Frost', 'Nyx'] }],
		},
		zarimanCycle: { isCorpus: false, state: 'grineer', expiry: new Date(exp).toISOString() },
	});
	assert.equal(world.cycles?.earth?.state, 'night');
	assert.equal(world.cycles?.vallis?.state, 'cold');
	assert.equal(world.cycles?.cambion?.state, 'fass');
	assert.equal(world.cycles?.duviri?.state, 'envy');
	assert.deepEqual(world.cycles?.duviri?.choices?.[0].choices, ['Ash', 'Frost', 'Nyx']);
	assert.equal(world.cycles?.zariman?.state, 'grineer');
	assert.equal(projectCycle(world.cycles?.vallis, CYCLE_SEQUENCES.vallis, exp)?.state, 'warm');
	assert.equal(projectCycle(world.cycles?.duviri, CYCLE_SEQUENCES.duviri, exp)?.state, 'sorrow');
	assert.equal(projectCycle(world.cycles?.duviri, CYCLE_SEQUENCES.duviri, exp + 2 * HOUR)?.state, 'fear');
	assert.equal(projectCycle(world.cycles?.duviri, CYCLE_SEQUENCES.duviri, exp + 4 * HOUR)?.state, 'joy');
	assert.equal(projectCycle(world.cycles?.zariman, CYCLE_SEQUENCES.zariman, exp)?.state, 'corpus');
});
