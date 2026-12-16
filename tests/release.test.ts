import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	frames,
	starter,
	fitRanks,
	validKit,
	kitDrain,
	kitCapacity,
	restoreKit,
} from '../src/utils/workbench.ts';
import { loadouts } from '../src/data/loadouts.ts';
import pilots from '../src/data/pilots.json' with { type: 'json' };
import { parseCommunity, communitySeed } from '../server/builds.ts';
import { rankCommunity, patchWindow } from '../src/utils/popularity.ts';
import { blank, exportBackup } from '../src/utils/desk.ts';
import { writeBackup } from '../src/utils/backup.ts';

test('every pilot leads to a distinct complete preset that fits at adjusted ranks', () => {
	assert.equal(pilots.length, 10);
	assert.deepEqual(pilots.map((p) => p.guide).sort(), loadouts.map((g) => g.id).sort());
	for (const g of loadouts) {
		const frame = frames.find((f) => f.id === g.id)!;
		const kit = starter(frame, g.mods, g.aura, g.exilus);
		assert.equal(kit.parts.length, 8, g.id);
		assert.deepEqual(
			kit.parts.map((p) => p.name),
			g.mods
		);
		assert.equal(kit.auraMod?.name, g.aura);
		assert.ok(kit.exilus);
		assert.equal(kit.exilus.name, g.exilus);
		assert.ok(validKit(frame, kit));
		const fitted = fitRanks(kit)!;
		assert.ok(validKit(frame, fitted));
		assert.ok(kitDrain(fitted) <= kitCapacity(fitted));
	}
});
test('restore caps prior Intermediate ranks only, without touching input or accepting invalid saves', () => {
	const f = frames[0];
	const raw = { reactor: true, aura: 0, parts: [{ name: 'Handspring', rank: 5, slot: 'none' }] };
	assert.equal(restoreKit(f, raw)?.parts[0].rank, 3);
	assert.equal(raw.parts[0].rank, 5);
	assert.equal(restoreKit(f, { ...raw, parts: [{ ...raw.parts[0], rank: 6 }] }), undefined);
	assert.equal(restoreKit(f, { ...raw, parts: [null] }), undefined);
	assert.equal(restoreKit(f, { ...raw, testedFor: {} }), undefined);
});
test('an interrupted restore rolls back writes and deleted kits, v1 leaves newer settings untouched', () => {
	const data = new Map([
		['tenno-desk-v1', 'prior'],
		['tenno-kit-v1-volt', 'previous kit'],
		['tenno-watch', 'watch'],
		['else', 'ok'],
	]);
	const before = new Map(data);
	let active = true;
	const storage = {
		getItem: (k: string) => data.get(k) ?? null,
		removeItem: (k: string) => {
			data.delete(k);
		},
		setItem(k: string, v: string) {
			if (active && k === 'tenno-desk-v1') throw Error('quota');
			data.set(k, v);
		},
	};
	const copy = exportBackup(
		blank(),
		['a'],
		{ rank: 0, days: 1, party: 1, run: 0, acquire: 0, daily: false },
		{}
	);
	assert.throws(() => writeBackup(storage, copy), /quota/);
	assert.deepEqual(data, before);
	active = false;
	writeBackup(storage, { format: 'tenno-personal-1', data: blank() });
	assert.equal(data.get('tenno-kit-v1-volt'), 'previous kit');
	assert.equal(data.get('tenno-watch'), 'watch');
	writeBackup(storage, copy);
	assert.equal(data.has('tenno-kit-v1-volt'), false);
	assert.equal(data.get('tenno-watch'), '["a"]');
	assert.equal(data.get('else'), 'ok');
});
test('community parser ignores scripts, member identity and external card links, rejects malformed snapshots', () => {
	const card =
		'<article><a href="/builds/test123456">x</a><h3>title</h3><p><span>Wisp Prime</span><a href="/members/notstored">author</a> 12/12/2026</p><div title="7 points"></div><div title="123 views"></div><span>Steel Path</span></article>';
	const now = Date.parse('2026-12-16');
	const rows = parseCommunity('<script>' + card + '</script>' + card, now);
	assert.deepEqual(rows, [
		{
			path: '/builds/test123456',
			frame: 'wisp_prime',
			modes: ['Steel Path'],
			date: '2026-12-12',
			points: 7,
			views: 123,
		},
	]);
	assert.equal(patchWindow(rows[0]), 'от 45.0');
	assert.equal(patchWindow({ ...rows[0], before: '45.0' }), 'до 45.0');
	for (const text of [
		card.replace('/builds/', 'https://other/builds/'),
		card.replace('12/12', '2/31'),
		card.replace('7 points', 'votes'),
		'<article></article>' + card,
		'',
	]) {
		assert.throws(() => parseCommunity(text, now));
	}
});
test('public snapshot uses a safe fixed origin and supports independent ordering and mode filtering', () => {
	const { data } = communitySeed;
	const copy = structuredClone(data);
	assert.ok(data.length > 0);
	for (const row of data) {
		assert.match(row.path, /^\/builds\/[A-Za-z0-9_-]+$/);
		assert.ok(frames.some((f) => f.id === row.frame));
	}
	for (const field of ['points', 'views', 'date'] as const) {
		const rows = rankCommunity(data, '', field);
		assert.ok(rows.every((r, i) => !i || r[field] <= rows[i - 1][field]));
	}
	const steel = rankCommunity(data, 'Steel Path', 'points');
	assert.ok(
		steel.length && steel.length < data.length && steel.every((r) => r.modes.includes('Steel Path'))
	);
	assert.deepEqual(data, copy);
});

import { routePerformance, type RunSession, type Deal } from '../src/utils/desk.ts';
import { DAY } from '../src/utils/tenno.ts';
test('one sale counts only once across routes, including after changing the window', () => {
	const now = 10 * DAY;
	const deal: Deal = { id: 'sale', side: 'sell', units: 2, price: 40, name: 'test', at: now - 1 };
	const first: RunSession = {
		id: 'one',
		at: now - 2 * DAY,
		actualPlat: 2,
		expectedPlat: 10,
		runs: 2,
		mission: 'Hepit',
		relicId: 'Axi A1',
		drops: [],
		acquireMin: 10,
		openMin: 10,
		tradeMin: 10,
		dealIds: ['sale', 'sale'],
	};
	const second = { ...first, id: 'two', at: now - 1, mission: 'Ukko', actualPlat: 5 };
	const stats = routePerformance([second, first], [deal], 7, now);
	assert.equal(stats.totals.actualPlat, 87);
	assert.equal(stats.duplicates, 1);
	assert.equal(stats.actualByRun.get('one'), 82);
	assert.equal(stats.totals.actualRate, 87);
	assert.equal(routePerformance([second, first], [deal], 1, now).totals.actualPlat, 5);
	assert.equal(routePerformance([second, first], [], 7, now).totals.actualPlat, 7);
});

import { marketGate, type Pause } from '../server/market-gate.ts';
import { assess } from '../server/health.ts';
import { mirrorBackup } from '../server/snapshots.ts';
import { mkdtemp, mkdir, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
test('market pauses outlive the client, respect longer retry headers and expire', async () => {
	let saved: Pause | undefined;
	const gate = marketGate(undefined, async (p) => {
		saved = p;
	});
	const at = Date.now();
	await gate.block(403, '1');
	await gate.block(429, '20');
	assert.ok(gate.current()!.until >= at + DAY);
	const restarted = marketGate(saved, async (p) => {
		saved = p;
	});
	await assert.rejects(restarted.reserve(), /Access limited/);
	await restarted.block(429, '172800');
	assert.ok(restarted.current()!.until >= at + 2 * DAY);
	await marketGate({ status: 429, until: at - 1 }, async () => {}).reserve();
});
test('health identifies outdated data even when the process is running', () => {
	const now = Date.now();
	const good = {
		stateStamp: now,
		daily: now,
		catalog: now,
		communityAt: now,
		backupAt: now,
		tracking: 5,
		summary: { latestBookAt: now, latestClosedAt: now, fresh24h: 1, fresh7d: 2 },
	};
	assert.ok(assess(good, now).healthy);
	const report = assess(
		{ ...good, stateStamp: now - DAY, mirrorConfigured: true, marketRetryAt: now + DAY },
		now
	);
	assert.deepEqual(report.warnings, ['fissures', 'mirror', 'market-paused']);
	assert.ok(!assess({}, now).healthy);
});
test('backup mirror is opt-in and verifies checksums without overwriting a corrupt copy', async () => {
	const root = await mkdtemp(join(tmpdir(), 'tenno-mirror-'));
	try {
		const dest = join(root, 'mirror'),
			file = join(root, 'example.tgz');
		await mkdir(dest);
		await writeFile(file, 'test');
		await assert.rejects(mirrorBackup(file, root));
		const name = await mirrorBackup(file, dest);
		assert.equal(await mirrorBackup(file, dest), name);
		await writeFile(join(dest, name), 'corrupt');
		await assert.rejects(mirrorBackup(file, dest), /checksum/);
		assert.equal(await readFile(file, 'utf8'), 'test');
		assert.equal(await readFile(join(dest, name), 'utf8'), 'corrupt');
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

import { mergedPrices, parsePriceFile, priceFile } from '../src/utils/offline.ts';
import { type Catalog } from '../src/utils/tenno.ts';
test('PC price files select only fresher matching closed series and reject malformed/future records', () => {
	const c: Catalog = {
		tracked: ['sample'],
		items: { sample: { slug: 'sample', ru: 'Пример', name: 'Sample', rank: 0 } },
		relics: [],
	};
	const at = 9 * DAY;
	const row = { at, data: { hourly: [], daily: [{ t: at - DAY, price: 10, volume: 6 }] } };
	const exported = priceFile(c, { sample: row });
	const file = parsePriceFile(JSON.parse(JSON.stringify(exported)), at);
	assert.deepEqual(mergedPrices(c, {}, file).closed.sample, row);
	assert.equal(mergedPrices(c, { sample: { ...row, at: at + 1 } }, file).used, 0);
	assert.equal(mergedPrices(c, {}, file).used, 1);
	assert.equal(mergedPrices(c, {}).used, 0);
	c.items.sample.rank = 5;
	assert.equal(mergedPrices(c, {}, file).used, 0);
	assert.throws(() => parsePriceFile(file, at - DAY));
	const first = file.rows[0];
	for (const invalid of [
		{ daily: [{ ...first.daily[0], volume: -1 }] },
		{ daily: [] },
		{ daily: [first.daily[0], first.daily[0]] },
		{ slug: '../../injected' },
	]) {
		assert.throws(() => parsePriceFile({ ...file, rows: [{ ...first, ...invalid }] }, at));
	}
});

import { expandTracking, demandOrder } from '../server/sources.ts';
test('an older catalog gains up to 750 tracked items without duplicating required drops or changing its timestamp', () => {
	const keys = Array.from({ length: 850 }, (_, k) => 'slug' + k);
	const items = Object.fromEntries(keys.map((k) => [k, { slug: k, name: k, ru: k }]));
	const catalog = { relics: [], items, tracked: [keys[0]] };
	const demand = demandOrder(
		Object.fromEntries(keys.map((k, i) => [k, { today: i, previous: i, avg: 1 }]))
	);
	const updated = expandTracking(catalog, ['unknown', keys[0], ...demand]);
	assert.equal(updated.tracked.length, 750);
	assert.deepEqual(updated.tracked.slice(0, 3), ['slug0', 'slug849', 'slug848']);
	assert.equal(updated, expandTracking(updated, demand));
	assert.equal(catalog.tracked.length, 1);
});
