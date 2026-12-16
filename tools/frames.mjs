import { readFile, writeFile } from 'node:fs/promises';
const origin = 'https://raw.githubusercontent.com/WFCD/warframe-items/master/data/json/';
async function json(file) {
	if (process.argv.includes('--offline'))
		return JSON.parse(await readFile('.tenno/' + file.split('/').at(-1), 'utf8'));
	const response = await fetch(origin + file, { signal: AbortSignal.timeout(30000) });
	if (!response.ok) throw Error('WFCD catalog HTTP ' + response.status);
	return response.json();
}
const statRe =
	/^([+-]?\d+(?:\.\d+)?)(%?)\s+(Health|Shield Capacity|Max Shield Capacity|Armor|Energy|Energy Max|Ability Strength|Ability Duration|Ability Efficiency|Ability Range|Sprint Speed)$|^x(\d+(?:\.\d+)?)\s+(Max Shield Capacity)$/;
const auraStatRe =
	/^Squad (?:gains|receives)\s+([+-]\d+(?:\.\d+)?)(%?)\s+(Maximum Health|Sprint Speed|Armor|Energy Regen\/s)$/;
const statKey = {
	Health: 'health',
	'Maximum Health': 'health',
	'Shield Capacity': 'shield',
	'Max Shield Capacity': 'shield',
	Armor: 'armor',
	'Energy Max': 'energy',
	Energy: 'energyFlat',
	'Ability Strength': 'strength',
	'Ability Duration': 'duration',
	'Ability Efficiency': 'efficiency',
	'Ability Range': 'range',
	'Sprint Speed': 'sprint',
};
function parseRankStats(lines) {
	const out = {};
	for (const line of lines ?? []) {
		const trimmed = line.trim();
		const m = trimmed.match(statRe);
		if (m) {
			if (m[4]) {
				out.shieldMult = Number(m[4]);
				continue;
			}
			const val = Number(m[1]);
			const isPct = m[2] === '%';
			const rawName = m[3];
			const key =
				rawName === 'Health' && !isPct
					? 'healthFlat'
					: rawName === 'Shield Capacity' && !isPct
						? 'shieldFlat'
						: statKey[rawName];
			if (key) out[key] = (out[key] ?? 0) + val;
			continue;
		}
		const am = trimmed.match(auraStatRe);
		if (am && statKey[am[3]]) {
			out[statKey[am[3]]] = (out[statKey[am[3]]] ?? 0) + Number(am[1]);
		}
	}
	return out;
}
const [raw, mods, ru] = await Promise.all(['Warframes.json', 'Mods.json', 'i18n/ru.json'].map(json));
const frames = raw
	.filter((x) => x.masterable && x.type === 'Warframe')
	.map((f) => {
		const translation = ru[f.uniqueName];
		const name = f.name;
		const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
		return {
			id,
			name,
			ru: translation?.name ?? name,
			image: f.imageName,
			prime: !!f.isPrime,
			base: name.replace(/ (Prime|Umbra)$/, ''),
			auraPolarity: f.aura ?? '',
			polarities: f.polarities ?? [],
			health: f.health,
			shield: f.shield,
			armor: f.armor,
			energy: f.power,
			sprint: f.sprintSpeed,
			abilities: f.abilities.map(
				(a, i) =>
					translation?.abilities?.find((x) => x.abilityUniqueName === a.uniqueName)?.abilityName ??
					translation?.abilities?.[i]?.abilityName ??
					a.name
			),
			wiki: 'https://wiki.warframe.com/w/' + encodeURIComponent(name.replaceAll(' ', '_')),
		};
	});
const found = new Map();
for (const m of mods) {
	if (
		m.type !== 'Warframe Mod' ||
		!Number.isInteger(m.baseDrain) ||
		!Number.isInteger(m.fusionLimit) ||
		(m.codexSecret && !m.name.startsWith('Primed ') && !m.name.startsWith('Umbral ')) ||
		m.uniqueName.includes('/Tau/') ||
		m.uniqueName.includes('/PvP/') ||
		!['WARFRAME', 'AURA', ...frames.map((f) => f.name)].includes(m.compatName)
	)
		continue;
	const key = m.name,
		prior = found.get(key);
	// Some tiered entries share a name with a canonical mod but have a different cap and slot.
	if (prior && (prior.max >= m.fusionLimit || /\/(Beginner|Intermediate|Expert)\//.test(m.uniqueName))) continue;
	const kind = m.compatName === 'AURA' || m.baseDrain < 0 ? 'aura' :
		m.isExilus || m.name==='Preparation' ? 'exilus' : 'normal';
	const ranks = (m.levelStats ?? []).map((entry) => parseRankStats(entry.stats));
	const hasStats = ranks.some((r) => Object.keys(r).length > 0);
	const isUmbraSet = m.modSet?.endsWith('/UmbraSetMod') && Array.isArray(m.modSetValues);
	found.set(key, {
		name: m.name,
		ru: ru[m.uniqueName]?.name ?? m.name,
		polarity: m.polarity ?? '',
		max: m.fusionLimit,
		drain: Math.abs(m.baseDrain),
		kind,
		frame: m.compatName === 'WARFRAME' || m.compatName === 'AURA' ? '' : m.compatName,
		...(isUmbraSet ? { set: 'umbra', setBonus: m.modSetValues } : {}),
		...(hasStats ? { ranks } : {}),
	});
}
const library = [...found.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'));
if (
	frames.length < 100 ||
	library.length < 300 ||
	new Set(frames.map((f) => f.id)).size !== frames.length ||
	frames.some((f) => !f.image || !f.abilities.length) ||
	library.some((m) => !Number.isInteger(m.drain))
)
	throw Error('Incomplete WFCD export');
await writeFile('src/data/frames.json', JSON.stringify({ frames, library }) + '\n');
console.log(frames.length, library.length);
