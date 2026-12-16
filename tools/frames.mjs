import { readFile, writeFile } from 'node:fs/promises';
const origin = 'https://raw.githubusercontent.com/WFCD/warframe-items/master/data/json/';
async function json(file) {
	if (process.argv.includes('--offline'))
		return JSON.parse(await readFile('.tenno/' + file.split('/').at(-1), 'utf8'));
	const response = await fetch(origin + file, { signal: AbortSignal.timeout(30000) });
	if (!response.ok) throw Error('WFCD catalog HTTP ' + response.status);
	return response.json();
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
		m.baseDrain < 0 ||
		!Number.isInteger(m.fusionLimit) ||
		(m.codexSecret && !m.name.startsWith('Primed ')) ||
		m.uniqueName.includes('/Tau/') ||
		!['WARFRAME', ...frames.map((f) => f.name)].includes(m.compatName)
	)
		continue;
	const key = m.name,
		prior = found.get(key);
	if (prior && prior.max >= m.fusionLimit) continue;
	found.set(key, {
		name: m.name,
		ru: ru[m.uniqueName]?.name ?? m.name,
		polarity: m.polarity ?? '',
		max: m.fusionLimit,
		drain: m.baseDrain,
		frame: m.compatName === 'WARFRAME' ? '' : m.compatName,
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
