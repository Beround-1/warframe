import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY, HOUR, type Point } from '../src/utils/tenno.ts';
import { chartBuckets, currentOffer, marketWindows } from '../src/utils/market.ts';
import { readClosed } from '../server/sources.ts';

const now = 100 * DAY;
const point = (t: number, price: number, volume = 5): Point => ({ t, price, volume });

test('comparison uses three distinct closed windows with weighted prices and no partial buckets', () => {
	const data = {
		hourly: [point(now - DAY, 5), point(now - HOUR, 15, 15), point(now, 999)],
		daily: [
			point(now - 30 * DAY, 10),
			point(now - 7 * DAY, 20),
			point(now - DAY, 30),
			point(now, 999),
		],
	};
	const windows = marketWindows({ data, at: now }, now + 1);
	assert.deepEqual(
		windows.map((r) => [r.days, r.stat?.price, r.stat?.volume]),
		[
			[1, 12.5, 20],
			[7, 25, 10],
			[30, 20, 15],
		]
	);
	assert.equal(
		marketWindows({ data: { hourly: [], daily: data.daily.slice(1, 2) }, at: now }, now).some(
			(r) => r.stat
		),
		false
	);
	assert.deepEqual(marketWindows({ data, at: now }, now + 5 * HOUR), []);
	assert.deepEqual(marketWindows(undefined, now), []);
});

test('unmarked and Atragraph orders cannot fill missing history for a regular mod', () => {
	const row = {
		datetime: new Date(now - HOUR).toISOString(),
		volume: 12,
		mod_rank: 0,
		wa_price: 55,
	};
	const source = (extra: typeof row & { subtype?: string }) => ({
		payload: {
			statistics_closed: {
				'90days': [],
				'48hours': [row, { ...row, subtype: 'atragraph' }, extra],
			},
		},
	});
	const item = { name: 'Test', ru: 'Тест', rank: 0, subtype: 'regular' };
	assert.throws(() => readClosed(source(row), 0, item), /Empty history/);
	assert.throws(
		() => readClosed(source({ ...row, mod_rank: 10, subtype: 'regular' }), 0, item),
		/Empty history/
	);
	const correct = readClosed(source({ ...row, subtype: 'regular', wa_price: 20 }), 0, item);
	assert.deepEqual(correct.hourly, [point(now - HOUR, 20, 12)]);
});

test('a seller price retains its lot but never supplies activity or an old offer', () => {
	const book = { t: now, buyers: 1, sellers: 4, ask: 21, askUnits: 3 };
	assert.deepEqual(currentOffer([book], now), { price: 21, units: 3, at: now });
	assert.equal(currentOffer([book], now + 6 * HOUR), undefined);
	assert.equal(currentOffer([book], now - 1), undefined);
	assert.equal(currentOffer([book, { ...book, ask: undefined }], now), undefined);
});

test('the graph and its table share UTC labels and preserve unobserved buckets', () => {
	const rows = [point(now - 3 * HOUR + 23, 7), point(now - HOUR, 12), point(now, 999)];
	const { time, data } = chartBuckets(rows, 1, now);
	assert.equal(time.length, 24);
	assert.equal(time[0], now - DAY);
	assert.equal(time.at(-1), now - HOUR);
	assert.deepEqual(data.slice(-3), [rows[0], undefined, rows[1]]);
	assert.equal(chartBuckets(rows, 7, now).time.length, 7);
	assert.equal(chartBuckets([], 30, now).data.length, 30);
});
