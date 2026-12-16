import test from 'node:test';
import assert from 'node:assert/strict';
import {
	readRivens,
	readPrimes,
	versions,
	readNotes,
	primeSeries,
	samplePrimes,
} from '../server/community.ts';
import { marketPause } from '../server/limits.ts';
import { readClosed, readBook } from '../server/sources.ts';
import { DAY, HOUR, metrics, usable, type Point, type Method } from '../src/utils/tenno.ts';
import {
	outlook,
	outlookDiagnosis,
	baroRevisitScenario,
	itemPatchNotes,
	quoteDiscount,
	methodReturn,
	farmBaseline,
} from '../src/utils/analysis.ts';
import type { Feed } from '../src/utils/tenno.ts';
import { readFile } from 'node:fs/promises';
const now = Date.UTC(2026, 11, 16);
test('403 stops collection for a day, 429 respects Retry-After in either format', () => {
	assert.equal(marketPause(403, null, now), now + DAY);
	assert.equal(marketPause(429, '720', now), now + 720000);
	assert.equal(marketPause(429, new Date(now + HOUR).toUTCString(), now), now + HOUR);
	assert.equal(marketPause(429, 'invalid', now), now + 300000);
	assert.equal(marketPause(200, null, now), 0);
});
test('WFInfo stores the latest observation per interval without adding cumulative volumes', () => {
	const sample = (at: number, v: number) => ({ at, data: { x: { avg: 20, today: v, previous: 3 } } });
	let log = samplePrimes([], sample(now - 31 * DAY, 1));
	for (const [at, v] of [
		[now - 2 * DAY, 5],
		[now - 2 * DAY + HOUR, 9],
		[now - HOUR, 12],
		[now - HOUR + 100, 13],
		[now, 1],
	])
		log = samplePrimes(log, sample(at, v));
	assert.deepEqual(
		primeSeries(log, 'x').map((p) => p.volume),
		[9, 13, 1]
	);
	assert.equal(samplePrimes(log, sample(now - HOUR, 1)), log);
	assert.deepEqual(primeSeries(log, 'missing'), []);
});
const point = (d: number, price = 10, volume = 10) => ({ t: now - d * DAY, price, volume });
test('fallback switches sources as a whole and expires instead of mixing WFInfo and closed orders', () => {
	const feed: Feed = {
		market: { books: {}, closed: {} },
		issues: ['market'],
		catalog: { data: { items: {}, tracked: ['x', 'y'], relics: [] }, at: now },
		primes: {
			at: now,
			data: { z: { today: 6, previous: 1, avg: 14 }, low: { today: 1, previous: 0, avg: 999 } },
		},
	};
	const prices = { x: metrics({ at: now, data: { hourly: [], daily: [point(1), point(2)] } }, 7, now) };
	assert.equal(farmBaseline(feed, prices, now).reference, false);
	assert.deepEqual(farmBaseline(feed, {}, now), {
		reference: true,
		farmPrices: { z: { price: 14, stale: false } },
	});
	assert.deepEqual(farmBaseline(feed, {}, now + 7 * HOUR), { farmPrices: {}, reference: false });
});
test('pressure point outlier is visible but cannot drive a farm ranking', () => {
	const x = metrics(
		{ data: { hourly: [{ t: now - HOUR, price: 600, volume: 1 }], daily: [] }, at: now },
		1,
		now
	)!;
	assert.equal(x.price, 600);
	assert.equal(x.usable, false);
	assert.equal(usable([point(1, 600, 1), point(2, 2, 3), point(3, 2, 2)], 101), false);
	assert.equal(usable([point(1), point(2)], 10), true);
});
test('income uses two A rewards per AABC cycle and excludes stale or missing rows', () => {
	const method: Method = {
		mode: '',
		node: '',
		minutes: 12,
		rotation: 'AABC',
		objective: '',
		drops: [
			{ key: 'x', rotation: 'A', chance: 25 },
			{ key: 'y', rotation: 'B', chance: 50 },
			{ key: 'z', rotation: 'C', chance: 50 },
		],
	};
	const x = metrics({ at: now, data: { daily: [point(1), point(2)], hourly: [] } }, 7, now)!;
	const result = methodReturn(method, { x, y: { ...x, stale: true } }, 12)!;
	assert.equal(result.ev, 5);
	assert.equal(result.rate, 25);
	assert.equal(result.covered, 1);
	assert.equal(methodReturn(method, {}, 0), undefined);
});
test('price bands exclude incomplete, missing and low volume days and backtest without leaking the target', () => {
	const daily = Array.from({ length: 31 }, (_, i) => point(31 - i));
	daily.push(point(0, 5555));
	daily[30] = point(1, 20);
	const band = outlook({ daily, hourly: [] }, now)!;
	assert.deepEqual([band.low, band.mid, band.high, band.tests, band.hits], [20, 20, 20, 16, 15]);
	assert.equal(outlook({ daily: daily.slice(-12), hourly: [] }, now), undefined);
	assert.equal(outlook({ daily: daily.filter((p) => p.t !== now - DAY), hourly: [] }, now), undefined);
	daily[14] = point(17, 5, 1);
	assert.equal(outlook({ daily, hourly: [] }, now)?.n, 28);
});
test('Baro shortlist filters thin, crossed and old quotes', () => {
	const daily: Point[] = Array.from({ length: 7 }, (_, i) => point(i + 1));
	const quote = { t: now - HOUR, sellers: 6, buyers: 1, ask: 7, bid: 5 };
	assert.equal(quoteDiscount(daily, quote, now)?.ask, 7);
	for (const update of [{ sellers: 4 }, { bid: 9 }, { t: now - 6 * HOUR }])
		assert.equal(quoteDiscount(daily, { ...quote, ...update }, now), undefined);
	assert.equal(quoteDiscount(daily.slice(-3), quote, now), undefined);
});
test('relic refinement is identical on the chart and the order book, bulk limit is shown', () => {
	const item = { name: 'Lith', ru: 'Лит', subtype: 'intact' };
	const p = { datetime: new Date(now).toISOString(), volume: 2, wa_price: 6, subtype: 'intact' };
	const series = readClosed(
		{
			payload: {
				statistics_closed: { '48hours': [p, { ...p, subtype: 'radiant', wa_price: 100 }], '90days': [] },
			},
		},
		undefined,
		item
	);
	assert.equal(series.hourly[0].price, 6);
	const ask = {
		type: 'sell',
		visible: true,
		platinum: 6,
		perTrade: 3,
		subtype: 'intact',
		user: { status: 'online' },
	};
	const q = readBook({ data: [ask, { ...ask, subtype: 'radiant', platinum: 1 }] }, now, undefined, item);
	assert.deepEqual([q.ask, q.sellers, q.askUnits], [6, 1, 3]);
});
test('community readers validate fields, match items and never evaluate remote expressions', () => {
	const raw = "[{compatibility:'Lite',rerolled:false,median:17,min:5,max:21,avg:16,pop:3}]";
	assert.equal(readRivens(raw)[0].median, 17);
	assert.throws(() => readRivens('[{value: 2 + 3}]'));
	const primes = readPrimes(
		'[{"name":"Test Prime","custom_avg":"10","yesterday_vol":"2","today_vol":"3"}]',
		{ tracked: [], relics: [], items: { test: { slug: 'test', name: 'Test Prime', ru: 'Прайм' } } }
	);
	assert.deepEqual(primes.test, { avg: 10, today: 3, previous: 2 });
});
test('patch feed only follows official numeric PC paths and handles double-digit versions', async () => {
	const index =
		'<a href="/patch-notes/pc/45-0-2"></a><a href="https://example.org/patch-notes/pc/90-0-0"></a><a href="/patch-notes/pc/45-0-10"></a>';
	assert.deepEqual(versions(index), ['45-0-10', '45-0-2']);
	const notes = await readNotes(async (url) =>
		url.endsWith('/') ? index : '<date>Dec 15, 2026</date><p>Magnetize, Omnia</p>'
	);
	assert.deepEqual(notes[0].topics, ['Мэг', 'Реликвии']);
	assert.ok(notes.every((n) => n.url.startsWith('https://www.warframe.com/en/patch-notes/pc/')));
});
import pilots from '../src/data/pilots.json' with { type: 'json' };
import { createHash } from 'node:crypto';
test('all pilot variants have their own mesh, rig, idle clip and WebP fallback', async () => {
	const meshes = new Set<string>();
	for (const { name } of pilots) {
		const id = name.toLowerCase();
		const b = await readFile('public/models/' + id + '.glb');
		assert.equal(b.toString('ascii', 0, 4), 'glTF');
		assert.equal(b.readUInt32LE(8), b.length);
		meshes.add(
			createHash('sha256')
				.update(b.subarray(28 + b.readUInt32LE(12)))
				.digest('hex')
		);
		const model = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
		assert.equal(model.skins[0].joints.length, 7);
		assert.equal(model.animations[0].name, 'Idle');
		assert.equal((await readFile('public/models/' + id + '.webp')).toString('ascii', 8, 12), 'WEBP');
	}
	assert.equal(meshes.size, pilots.length);
});

import { basket } from '../src/utils/analysis.ts';
test('Baro basket maximizes total value, without greedy sorting, repeated mods or invalid prices', () => {
	const item = (slug: string, price: number, ducats: number, credits = 1000) => ({
		slug,
		price,
		ducats,
		credits,
	});
	const offers = [
		item('a', 16, 300),
		item('b', 10, 200),
		item('c', 10, 200),
		item('a', 16, 300),
		item('invalid', Infinity, 10),
	];
	assert.deepEqual(
		basket(offers, 400).mods.map((m) => m.slug),
		['b', 'c']
	);
	assert.equal(basket(offers, 700).value, 36);
	assert.equal(basket(offers, 199).mods.length, 0);
	assert.equal(basket([item('a', 10, 200), item('b', 10, 200, 500)], 200).credits, 500);
});
test('outlook compares against naive persistence, explains refusals, and models Baro revisits & patch tags', () => {
	const daily = Array.from({ length: 30 }, (_, i) => ({
		t: now - (30 - i) * DAY,
		price: 100 + i * 2,
		volume: 5,
	}));
	const diag = outlookDiagnosis({ daily, hourly: [] }, now);
	assert.ok(diag.range);
	assert.ok(diag.range.modelMae < diag.range.naiveMae);
	assert.ok(diag.range.modelMape < diag.range.naiveMape);

	const shortDiag = outlookDiagnosis({ daily: daily.slice(-5), hourly: [] }, now);
	assert.equal(shortDiag.range, undefined);
	assert.ok(shortDiag.reason?.includes('4 из 21'));
	assert.equal(shortDiag.historyDays, 5);

	const visitStart = now - 20 * DAY;
	const visitStart2 = now - 10 * DAY;
	const baroPoints: Point[] = [];
	for (let d = -25; d <= -1; d++) {
		const isAfter = (d >= -17 && d <= -15) || (d >= -7 && d <= -5);
		baroPoints.push({ t: now + d * DAY, price: isAfter ? 40 : 50, volume: isAfter ? 20 : 10 });
	}
	const visits = [
		{
			start: visitStart,
			end: visitStart + 2 * DAY,
			offers: [{ name: 'Mod', credits: 100, ducats: 100 }],
		},
		{
			start: visitStart2,
			end: visitStart2 + 2 * DAY,
			offers: [{ name: 'Mod', credits: 100, ducats: 100 }],
		},
	];
	const scenario = baroRevisitScenario(baroPoints, visits, 50);
	assert.equal(scenario.comparable, 2);
	assert.ok(Math.abs(scenario.priceDelta!.mid - -20) < 1e-9);
	assert.ok(Math.abs(scenario.projected!.mid - 40) < 1e-9);

	const singleVisit = baroRevisitScenario(baroPoints, visits.slice(0, 1), 50);
	assert.equal(singleVisit.projected, undefined);
	assert.ok(singleVisit.refusalReason?.includes('1 из мин. 2'));

	const patches = itemPatchNotes({ name: 'Mag Prime Set', ru: 'Мэг Прайм: Набор', group: 'set' }, [
		{
			version: '45.0.3',
			at: now,
			topics: ['Мэг'],
			url: 'https://www.warframe.com/en/patch-notes/pc/45-0-3',
		},
	]);
	assert.equal(patches.length, 1);
});
