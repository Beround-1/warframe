// Regenerate the non-relic node rewards from the WFCD snapshot of DE drop tables.
import { readFile, writeFile } from 'node:fs/promises';
import nodes from '../src/data/solNodes.json' with { type: 'json' };
const source = 'https://drops.warframestat.us/data/missionRewards.json';
const { missionRewards } = process.argv[2]
	? JSON.parse(await readFile(process.argv[2], 'utf8'))
	: await (await fetch(source, { signal: AbortSignal.timeout(30000) })).json();
const result = {};
for (const [world, places] of Object.entries(nodes)) {
	for (const [node, mode] of Object.entries(places)) {
		const table = missionRewards[world]?.[node];
		if (!table || table.isEvent || mode === 'Relay') continue;
		const groups = Array.isArray(table.rewards) ? { '': table.rewards } : table.rewards;
		const rows = Object.entries(groups).flatMap(([rotation, list]) =>
			list
				.filter((r) => r.itemName && !/\bRelic\b/i.test(r.itemName) && r.chance > 0)
				.map((r) => [rotation, r.itemName, r.chance])
		);
		if (rows.length) result[node + ' (' + world + ')'] = rows;
	}
}
if (Object.keys(result).length < 80) throw Error('Unexpected reward table');
await writeFile('public/atlas-rewards.json', JSON.stringify(result) + '\n');
console.log('Nodes:', Object.keys(result).length);
