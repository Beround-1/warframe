// Compact source data for the direct DE fallback. See WFCD-NODES-LICENSE.txt.
import { writeFile } from 'node:fs/promises';
const base = 'https://raw.githubusercontent.com/WFCD/warframe-worldstate-data/master/';
const get = async (path) => {
	const r = await fetch(base + path, { signal: AbortSignal.timeout(20000) });
	if (!r.ok) throw Error('WFCD nodes ' + r.status);
	return r.text();
};
const [sol, mission, tier, license] = await Promise.all(
	['data/solNodes.json', 'data/missionTypes.json', 'data/fissureModifiers.json', 'LICENSE'].map(get)
);
const map = (text, convert) =>
	Object.fromEntries(Object.entries(JSON.parse(text)).map(([key, x]) => [key, convert(x)]));
const nodes = map(sol, (x) => [x.value, x.type ?? '', x.enemy ?? '']);
const missions = map(mission, (x) => x.value),
	tiers = map(tier, (x) => x.value);
if (
	Object.keys(nodes).length < 300 ||
	!missions.MT_CAPTURE ||
	tiers.VoidT6 !== 'Omnia' ||
	!license.includes('Permission is hereby granted')
)
	throw Error('Unexpected WFCD format');
await writeFile('server/nodes.json', JSON.stringify({ nodes, missions, tiers }) + '\n');
await writeFile(
	'tools/WFCD-NODES-LICENSE.txt',
	license
		.split(/\r?\n/)
		.map((s) => s.trimEnd())
		.join('\n')
		.trimEnd() + '\n'
);
