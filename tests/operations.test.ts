import { test } from 'node:test';
import assert from 'node:assert/strict';
import { totals, remaining, intel, schedule, watch } from '../src/utils/operations.ts';
import { HOUR, type Feed } from '../src/utils/tenno.ts';
const now = 100 * HOUR;
test('Sales replace estimates and session stock cannot go negative', () => {
	const loot = [
		{ relic: 'A', value: 20, sold: 15, name: 'x' },
		{ relic: 'A', value: 9, name: 'y' },
	];
	assert.deepEqual(totals({ start: 1, end: 2, goal: 30, loot }), { paid: 15, held: 9, left: 6 });
	const stock = { A: 1, B: 2 };
	assert.deepEqual(remaining(stock, loot), { A: 0, B: 2 });
	assert.equal(stock.A, 1);
});
test('Ignore expired and placeholder intel, completed invasions and future events', () => {
	const result = intel(
		{
			timestamp: new Date(now).toISOString(),
			arbitration: { node: 'SolNode000', type: 'Unknown', expiry: new Date(now + HOUR).toISOString() },
			invasions: [{ node: 'a', completed: true }, { node: 'b' }],
			events: [{ expiry: new Date(now).toISOString() }, { activation: new Date(now + 1).toISOString() }],
		},
		now
	);
	assert.equal(result.groups['Арбитраж'].length, 0);
	assert.equal(result.groups['Вторжения'][0].title, 'b');
	assert.equal(result.groups['События'].length, 0);
});
test('Arbitration schedule is UTC seconds and excludes unknown nodes', () => {
	const r = schedule('356400,A\n360000,B\n363600,C\n', { A: ['old'], B: ['new', 'Defense'] }, now + 100);
	assert.equal(r.length, 1);
	assert.equal(r[0].end, now + HOUR);
	assert.equal(r[0].title, 'new');
});
test('Price spikes require two liquid periods and a fresh feed', () => {
	const hourly = Array.from({ length: 48 }, (_, i) => ({
		t: now - (i + 1) * HOUR,
		price: i < 24 ? 15 : 10,
		volume: 2,
	}));
	const entry = { at: now, data: { hourly, daily: [] } };
	const feed: Feed = { issues: [], market: { closed: { a: entry }, books: {} } };
	const jump = () => watch(feed, ['a'], now)[0].jump;
	assert.equal(jump(), 50);
	entry.at -= 5 * HOUR;
	assert.equal(jump(), undefined);
	entry.at = now;
	hourly.splice(25);
	assert.equal(jump(), undefined);
});
