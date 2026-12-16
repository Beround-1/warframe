import { test } from 'node:test';
import assert from 'node:assert/strict';
import { directFissures, supplement } from '../server/void.ts';
import type { Feed } from '../src/utils/tenno.ts';
const now = Date.UTC(2026, 11, 16, 13);
const stamp = (n: number) => ({ $date: { $numberLong: String(n) } });
const row = {
	_id: { $oid: '6b22ae03218db2e3c0ec546f' },
	Activation: stamp(now - 40000),
	Expiry: stamp(now + 80000),
	Node: 'SolNode146',
	MissionType: 'MT_SURVIVAL',
	Modifier: 'VoidT2',
	Hard: true,
};
const active = {
	Time: now / 1000,
	ActiveMissions: [row],
	VoidStorms: [
		{
			_id: { $oid: '6b22a2c230a352dd42a7694e' },
			Activation: row.Activation,
			Expiry: row.Expiry,
			Node: 'CrewBattleNode518',
			ActiveMissionTier: 'VoidT1',
		},
	],
};
test('direct World State maps Steel Path and Void Storms without inventing missing missions', () => {
	const data = directFissures(active, now);
	assert.deepEqual(
		data.fissures.map((f) => [f.tier, f.mode, f.node, f.mission]),
		[
			['Meso', 'steel-path', 'Draco (Ceres)', 'Выживание'],
			['Lith', 'storm', 'Ogal Cluster (Earth)', 'Стычка'],
		]
	);
	assert.throws(() =>
		directFissures({ ...active, ActiveMissions: [{ ...row, Modifier: 'VoidT99' }] }, now)
	);
	assert.throws(() => directFissures(active, now + 360001));
	assert.throws(() => directFissures({ ...active, Time: active.Time + 120 }, now));
});
test('fresh primary avoids an extra request, a delayed primary retains its original timestamp', async () => {
	const f = { world: { data: { stamp: now - 400000 } } } as Feed;
	let calls = 0;
	const read = async () => {
		calls++;
		return active;
	};
	await supplement(f, read, now);
	assert.equal(f.direct?.stamp, now);
	assert.equal(f.world!.data.stamp, now - 400000);
	await supplement(f, read, now + 20000);
	f.world!.data.stamp = now;
	await supplement(f, read, now + 30000);
	assert.equal(calls, 1);
	assert.equal(f.direct, undefined);
});
