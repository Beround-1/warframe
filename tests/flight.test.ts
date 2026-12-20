import test from 'node:test';
import assert from 'node:assert/strict';
import {
	cleanFlight,
	stops,
	orderWorlds,
	maxStops,
	suggestions,
} from '../src/components/star-chart/flight.ts';
import { command } from '../src/utils/vex.ts';
import type { Fissure } from '../src/utils/fissures.ts';
import type { Relic } from '../src/utils/tenno.ts';
test('routes reject unknown and duplicated missions and separate completion from history', () => {
	const plan = ['Earth/Mantle', 'Earth/E Prime', 'Mars/War'];
	const f = cleanFlight({
		plan: [...plan, ...plan, 'Earth/unknown', '__proto__'],
		done: ['Mars/War', 'Mercury/Elion'],
		visited: ['Mercury/Elion'],
	});
	assert.deepEqual(orderWorlds(f.plan), ['Earth', 'Mars']);
	assert.deepEqual(f.done, ['Mars/War']);
	assert.deepEqual(f.visited, ['Mercury/Elion']);
	assert.equal(cleanFlight({ plan: stops.map((s) => s.id) }).plan.length, maxStops);
	assert.deepEqual(cleanFlight(null as never), { plan: [], done: [], visited: [] });
});
test('farm route accounts for cumulative time, expiry, repeated nodes and unknown missions', () => {
	const row = (node: string, rate: number, end: number) => ({
		f: { node, expiresAt: end * 60000 } as Fissure,
		rate,
		relic: { id: 'Lith A1' } as Relic,
	});
	const picks = suggestions(
		[
			row('War (Mars)', 90, 8),
			row('Mantle (Earth)', 100, 10),
			row('Unknown (Earth)', 200, 30),
			row('Elion (Mercury)', 60, 30),
			row('Mantle (Earth)', 95, 30),
		],
		0,
		() => 5,
		10
	);
	assert.deepEqual(
		picks.map((p) => p.stop.id),
		['Earth/Mantle', 'Mercury/Elion']
	);
	assert.equal(picks[1].ev, 5);
});
test('VEX opens flight planner and map progress', () => {
	assert.equal(
		(command('Векс, составь план вылета', []) as { path: string }).path,
		'/star-chart/?layer=flight&deck=farm'
	);
	assert.equal(
		(command('Открой прогресс карты', []) as { path: string }).path,
		'/star-chart/?layer=progress'
	);
});
