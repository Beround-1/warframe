import nodes from '../../data/solNodes.json' with { type: 'json' };
import { MISSION_NAMES, type Fissure } from '../../utils/fissures.ts';

export type BodyId = keyof typeof nodes;
export type WorldId = 'cetus' | 'earth' | 'vallis' | 'cambion' | 'duviri' | 'zariman';
export type Coordinates = [number, number];
export type Destination = {
	id: BodyId;
	name: string;
	wide: Coordinates;
	tall: Coordinates;
	size: number;
	map: string;
	rim: string;
	tint?: string;
	world?: WorldId;
};

// Positions in the navigation plane, with a separate portrait composition.
export const destinations: Destination[] = [
	{
		id: 'Mercury',
		name: 'Меркурий',
		wide: [40, 61],
		tall: [33, 44],
		size: 0.51,
		map: 'mercury',
		rim: '#efb889',
		tint: '#ffc592',
	},
	{
		id: 'Venus',
		name: 'Венера',
		wide: [54, 76],
		tall: [61, 61],
		size: 0.84,
		map: 'venus',
		rim: '#ffd990',
		world: 'vallis',
	},
	{
		id: 'Earth',
		name: 'Земля',
		wide: [67, 58],
		tall: [65, 39],
		size: 1.16,
		map: 'earth',
		rim: '#62bfff',
		world: 'cetus',
	},
	{ id: 'Lua', name: 'Луа', wide: [77, 48], tall: [88, 45], size: 0.46, map: 'moon', rim: '#fff4be' },
	{
		id: 'Mars',
		name: 'Марс',
		wide: [66, 30],
		tall: [62, 20],
		size: 0.78,
		map: 'mars',
		rim: '#ffab75',
		tint: '#ffc4b2',
	},
	{
		id: 'Phobos',
		name: 'Фобос',
		wide: [74, 13],
		tall: [84, 8],
		size: 0.42,
		map: 'mercury',
		rim: '#eab680',
		tint: '#ae8270',
	},
	{
		id: 'Deimos',
		name: 'Деймос',
		wide: [52, 24],
		tall: [37, 25],
		size: 0.76,
		map: 'ceres',
		rim: '#ff541b',
		world: 'cambion',
	},
	{
		id: 'Ceres',
		name: 'Церера',
		wide: [34, 16],
		tall: [36, 7],
		size: 0.48,
		map: 'ceres',
		rim: '#aececb',
		tint: '#dbccb4',
	},
	{
		id: 'Jupiter',
		name: 'Юпитер',
		wide: [26, 43],
		tall: [13, 36],
		size: 1.52,
		map: 'jupiter',
		rim: '#ffd5aa',
	},
	{
		id: 'Europa',
		name: 'Европа',
		wide: [15, 31],
		tall: [13, 20],
		size: 0.54,
		map: 'haumea',
		rim: '#a4e8ff',
		tint: '#a8dfff',
	},
	{ id: 'Saturn', name: 'Сатурн', wide: [25, 79], tall: [19, 68], size: 1.08, map: 'saturn', rim: '#ffe5ac' },
	{
		id: 'Uranus',
		name: 'Уран',
		wide: [41, 86],
		tall: [36, 82],
		size: 0.76,
		map: 'uranus',
		rim: '#98fbff',
		tint: '#83e8ff',
	},
	{
		id: 'Neptune',
		name: 'Нептун',
		wide: [74, 86],
		tall: [63, 90],
		size: 0.91,
		map: 'neptune',
		rim: '#84b7ff',
		tint: '#789cff',
	},
	{
		id: 'Pluto',
		name: 'Плутон',
		wide: [91, 62],
		tall: [86, 77],
		size: 0.56,
		map: 'makemake',
		rim: '#9fbdda',
		tint: '#e9deff',
	},
	{
		id: 'Sedna',
		name: 'Седна',
		wide: [46, 7],
		tall: [59, 5],
		size: 0.42,
		map: 'eris',
		rim: '#ef9889',
		tint: '#eb8264',
	},
	{
		id: 'Eris',
		name: 'Эрида',
		wide: [86, 31],
		tall: [85, 26],
		size: 0.65,
		map: 'eris',
		rim: '#e29899',
		tint: '#efa89a',
	},
	{
		id: 'Kuva Fortress',
		name: 'Крепость Кувы',
		wide: [11, 69],
		tall: [17, 90],
		size: 0.58,
		map: 'ceres',
		rim: '#ff4656',
	},
	{ id: 'Void', name: 'Бездна', wide: [6, 49], tall: [12, 51], size: 0.67, map: '', rim: '#89bfff' },
	{
		id: 'Zariman',
		name: 'Зариман',
		wide: [22, 11],
		tall: [13, 6],
		size: 0.74,
		map: '',
		rim: '#8affe7',
		world: 'zariman',
	},
	{
		id: 'Duviri',
		name: 'Дувири',
		wide: [91, 11],
		tall: [86, 59],
		size: 0.84,
		map: '',
		rim: '#bbacff',
		world: 'duviri',
	},
];

export const bodies = new Map(destinations.map((body) => [body.id, body]));
export const worldBody: Record<WorldId, BodyId> = {
	cetus: 'Earth',
	earth: 'Earth',
	vallis: 'Venus',
	cambion: 'Deimos',
	duviri: 'Duviri',
	zariman: 'Zariman',
};
const types: Record<string, string> = {
	...MISSION_NAMES,
	Relay: 'Поселение или реле',
	'Mirror Defense': 'Зеркальная оборона',
	'Shrine Defense': 'Оборона святилища',
	Arena: 'Арена',
	Hive: 'Улей',
	'Hive Sabotage': 'Диверсия в улье',
	'Orokin Sabotage': 'Диверсия Орокин',
	Netracells: 'Нетрацеллы',
};

export function missionName(type: string) {
	const base = type.replace(/^Dark Sector /, '').replace(' (Archwing)', '');
	const suffix = type.startsWith('Dark Sector')
		? ' · Тёмный сектор'
		: type.endsWith('(Archwing)')
			? ' · Арчвинг'
			: '';
	return (types[base] ?? base) + suffix;
}

export function missions(id: BodyId, live: Fissure[]) {
	const available = new Map<string, Fissure[]>();
	for (const fissure of live) {
		const node = fissure.node.replace(/ \([^)]+\)$/, '');
		const group = available.get(node) ?? [];
		group.push(fissure);
		available.set(node, group);
	}
	const list = new Map<string, string>(Object.entries(nodes[id]));
	for (const [name, items] of available) if (!list.has(name)) list.set(name, items[0].mission);
	return Array.from(list, ([name, mode]) => ({
		name,
		mode: missionName(mode),
		fissures: available.get(name) ?? [],
	}));
}

export const nameOf: Record<string, string> = {
	Cetus: 'Цетус',
	Fortuna: 'Фортуна',
	Necralisk: 'Некралиск',
	Chrysalith: 'Кризалит',
	Dormizone: 'Дормизон',
	'The Duviri Experience': 'Дувири',
	'The Circuit': 'Цепь',
	'The Lone Story': 'Одинокая история',
	'Plains of Eidolon': 'Равнины Эйдолона',
	'Orb Vallis': 'Долина Сфер',
	'Cambion Drift': 'Камбионский Дрейф',
};

export function findPlaces(query: string, active: Map<BodyId, Fissure[]>) {
	const terms = query.trim().toLowerCase().replaceAll('ё', 'е').split(/\s+/);
	const matches = (str: string) => {
		const normal = str.toLowerCase().replaceAll('ё', 'е');
		return terms.every((term) => normal.includes(term));
	};
	const rows: { body: Destination; name?: string; title: string; subtitle: string; live: boolean }[] = [];
	for (const body of destinations) {
		const events = active.get(body.id) ?? [];
		const base = body.id + ' ' + body.name;
		if (matches(base)) rows.push({ body, title: body.name, subtitle: body.id, live: !!events.length });
		if (!terms[0]) continue;
		for (const { name, mode, fissures } of missions(body.id, events)) {
			const label = nameOf[name] ?? name;
			const tiers = fissures.map((f) => f.tier).join(' ');
			if (matches([label, name, mode, base, tiers].join(' '))) {
				rows.push({
					body,
					name,
					title: label,
					subtitle: body.name + ' · ' + mode + (tiers ? ' · ' + tiers : ''),
					live: !!tiers,
				});
			}
		}
	}
	return rows.sort((a, b) => Number(!!a.name) - Number(!!b.name) || Number(b.live) - Number(a.live));
}
