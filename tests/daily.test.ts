import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyBoard, mergeDay, dayOrders, needsDay } from '../server/daily.ts';
import { movement, boardRow, recentBoard, seriesFor } from '../src/utils/daily.ts';
import { DAY, HOUR } from '../src/utils/tenno.ts';
const t = Date.UTC(2026, 11, 16, 2);
const item = { name: 'Example', ru: 'Пример', slug: 'a', rank: 0 };
const c = { items: { a: item }, relics: [], tracked: [] };
const snap = (date: number, price: number, q = 1) => ({
	generatedAt: new Date(date).toISOString(),
	items: [
		{
			slug: 'a',
			topOrders: {
				sell: [
					{ type: 'sell', platinum: 1, rank: 3 },
					{ type: 'sell', platinum: price, rank: 0, perTrade: q },
				],
				buy: [
					{ type: 'buy', platinum: 7, rank: 0 },
					{ type: 'buy', platinum: 11, rank: 1 },
				],
			},
		},
	],
});
test('daily book matches variants and lot, retains no order identifiers, does not simulate fills', () => {
	assert.deepEqual(dayOrders(snap(t, 15, 3), c, t).rows.a, [15, 7, 3, 1]);
	assert.throws(() => dayOrders(snap(t + DAY, 10), c, t));
	assert.throws(() => mergeDay(emptyBoard(), { ...snap(t, 15), items: [] }, c, t));
	const board = mergeDay(emptyBoard(), snap(t, 10), c, t);
	assert.equal(boardRow(board, { ...item, rank: 5 }), undefined);
	assert.equal(needsDay(board, t + DAY), false);
	assert.equal(needsDay(board, t + DAY + HOUR), true);
	assert.equal(recentBoard(board, t + 36 * HOUR), false);
});
test('one UTC point per day, missing days stay blank, lots are not mixed and only the previous week is used', () => {
	let board = emptyBoard();
	for (let i = 31; i >= 0; i--)
		if (i !== 1)
			board = mergeDay(
				board,
				snap(t - i * DAY, i > 7 ? 400 : i === 2 ? 200 : i ? 10 : 7, i === 3 ? 3 : 1),
				c,
				t
			);
	assert.ok(board.dates.length <= 30);
	const row = boardRow(board, item)!;
	const m = movement(board, row)!;
	assert.equal(m.typical, 10);
	assert.equal(m.n, 5);
	assert.equal(m.current, 7);
	assert.equal(seriesFor(board, row, 7).at(-2)?.ask, undefined);
	const corrected = mergeDay(board, snap(t + 1, 8), c, t + 1);
	assert.equal(corrected.dates.length, board.dates.length);
	assert.equal(corrected.rows.a.at(-1)?.[0], 8);
	assert.equal(mergeDay(corrected, snap(t, 7), c, t), corrected);
});

import { offerOutlook } from '../src/utils/analysis.ts';
test('offer range uses only consecutive single-unit asks and expires after the last UTC day', () => {
	let board = emptyBoard();
	for (let i = 29; i >= 0; i--)
		board = mergeDay(board, snap(t - i * DAY, 20 + i, i === 8 ? 2 : 1), c, t);
	const result = offerOutlook(board, board.rows.a, t)!;
	assert.deepEqual(
		[result.n, result.down, result.up, result.price, result.end],
		[27, 27, 0, 20, Date.UTC(2026, 11, 17)]
	);
	assert.equal(offerOutlook(board, board.rows.a, t + DAY), undefined);
	board.rows.a[29] = [5, 10];
	assert.equal(offerOutlook(board, board.rows.a, t), undefined);
});
