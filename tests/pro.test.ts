import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY, HOUR } from '../src/utils/tenno.ts';
import { readClosed, readDepth } from '../server/sources.ts';
import { dailyMark, depthRows, evaluate, eventEffect, mergeHistory, moving } from '../src/utils/pro.ts';
const now = Date.UTC(2026, 11, 20);
const item = { name: 'Arcane Energize', ru: 'Зарядка', rank: 0 };
const point = (t: number, price = 50) => ({ price, t, volume: 5 });
test('WFM closed OHLC is preserved only for complete consistent candles and the requested rank', () => {
	const row = {
		datetime: new Date(now - DAY).toISOString(),
		mod_rank: 0,
		volume: 10,
		wa_price: 12,
		open_price: 10,
		min_price: 9,
		max_price: 14,
		closed_price: 13,
	};
	const series = readClosed(
		{
			payload: {
				statistics_closed: {
					'48hours': [{ ...row, max_price: 3 }],
					'90days': [row, { ...row, mod_rank: 5, closed_price: 12 }],
				},
			},
		},
		0,
		item
	);
	assert.deepEqual(series.daily[0].bar, [10, 14, 9, 13]);
	assert.equal(series.hourly[0].bar, undefined);
});
test('yearly history merges refreshed buckets, preserves gaps, drops expired data', () => {
	const rows = mergeHistory(
		{ daily: [point(now - 373 * DAY), point(now - 300 * DAY), point(now - DAY)], hourly: [] },
		{ daily: [point(now - DAY, 75)], hourly: [] },
		now
	);
	assert.deepEqual(
		rows.daily.map((p) => p.price),
		[50, 75]
	);
	assert.equal(moving(rows.daily, 1, 2, DAY), undefined);
	assert.equal(moving([point(now - DAY), point(now, 60)], 1, 2, DAY), 55);
});
test('depth separates ranks, lots and statuses, skips invisible orders and excludes identity fields', () => {
	const row = {
		visible: true,
		rank: 0,
		type: 'sell',
		user: { status: 'online', name: 'private' },
		platinum: 40,
	};
	const d = readDepth(
		{
			data: [
				row,
				{ ...row, visible: false },
				{ ...row, rank: 5 },
				{ ...row, perTrade: 3, platinum: 10 },
				{ ...row, user: { status: 'offline' }, platinum: 5 },
				{ ...row, type: 'buy', platinum: 32, user: { status: 'ingame' } },
			],
		},
		now,
		item
	);
	assert.ok(!JSON.stringify(d).includes('private'));
	assert.equal(depthRows(d, 'active', 1).ask, 40);
	assert.equal(depthRows(d, 'active', 3).ask, 10);
	assert.equal(depthRows(d, 'all', 1).ask, 5);
	assert.equal(depthRows(d, 'ingame', 1).ask, undefined);
	assert.equal(
		evaluate({ slug: 'test', kind: 'profit', limit: 60 }, { depth: d }, now, { qty: 2, cost: 20 })?.hit,
		true
	);
	assert.equal(evaluate({ slug: 'test', kind: 'below', limit: 41 }, { depth: d }, now + HOUR), undefined);
});
test('24h price moves and event comparisons require sufficient observations', () => {
	const data = {
		daily: [],
		hourly: Array.from({ length: 48 }, (_, i) => point(now - (48 - i) * HOUR, i < 24 ? 50 : 60)),
	};
	assert.equal(dailyMark(data, now).price, 60);
	assert.equal(
		evaluate({ kind: 'rise', slug: 'example', limit: 20 }, { history: { at: now, data } }, now)?.hit,
		true
	);
	assert.equal(
		evaluate({ kind: 'rise', slug: 'example', limit: 20 }, { history: { at: now - 5 * HOUR, data } }, now),
		undefined
	);
	const rows = Array.from({ length: 14 }, (_, i) => point(now + (i - 7) * DAY, i < 7 ? 50 : 75));
	assert.equal(eventEffect(rows, now)?.change, 50);
	assert.equal(eventEffect(rows.slice(0, 9), now), undefined);
});
