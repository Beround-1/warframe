import { builds } from './farmBuilds.ts';
export const testedVersion = '45.0.3';
export type LoadoutSource = {
	kind: 'editorial' | 'verified';
	label: string;
	version: string;
	date: string;
	metric: string;
	sampleSize?: number;
	url?: string;
};
export type Loadout = {
	id: string;
	name: string;
	task: string;
	type: string;
	body: string;
	mods: string[];
	aura: string;
	exilus?: string;
	level: string;
	missions: string[];
	factions: string[];
	conditions: string;
	source: LoadoutSource;
};
const editorialSource = (): LoadoutSource => ({
	kind: 'editorial',
	label: 'Редакционный вариант Tenno OS',
	version: testedVersion,
	date: '2026-12-16',
	metric: 'Ручная проверка в обычной карте',
});
const variants: Loadout[] = [
	{
		id: 'titania',
		name: 'Титания',
		task: 'Быстрый захват',
		type: 'Скорость',
		body: 'Лети в форме «Острокрыла». Сначала освой повороты, затем разгоняйся с Razorwing Blitz. Запас энергии и эффективность помогают не прерывать полёт.',
		aura: 'Energy Siphon',
		exilus: 'Preparation',
		mods: [
			'Razorwing Blitz',
			'Streamline',
			'Primed Continuity',
			'Primed Flow',
			'Intensify',
			'Augur Message',
			'Vitality',
			'Fleeting Expertise',
		],
		level: '20–60',
		missions: ['Захват', 'Диверсия', 'Зачистка'],
		factions: ['Grineer', 'Corpus', 'Infested', 'Corrupted'],
		conditions: 'Обычная карта, разломы, упор на скорость прохождения без затяжного боя.',
		source: editorialSource(),
	},
	{
		id: 'gauss',
		name: 'Гаусс',
		task: 'Длинные коридоры',
		type: 'Скорость',
		body: 'На прямых используй «Мах-рывок», в тесных помещениях отпускай его перед поворотом. Длительность помогает реже обновлять защиту и «Красную черту».',
		aura: 'Corrosive Projection',
		exilus: 'Rush',
		mods: [
			'Streamlined Form',
			'Continuity',
			'Constitution',
			'Augur Message',
			'Streamline',
			'Stretch',
			'Flow',
			'Redirection',
		],
		level: '15–50',
		missions: ['Захват', 'Зачистка', 'Спасение'],
		factions: ['Grineer', 'Corpus', 'Corrupted'],
		conditions: 'Обычная карта, линейные коридоры, быстрый сбор реагента.',
		source: editorialSource(),
	},
	{
		id: 'wukong',
		name: 'Вуконг',
		task: 'Шпионаж',
		type: 'Скорость',
		body: 'Проходи сложные участки в форме облака. Перед взломом выходи из облака в безопасной точке. Для трёх наград нужны все три хранилища.',
		aura: 'Enemy Radar',
		exilus: 'Preparation',
		mods: [
			'Continuity',
			'Constitution',
			'Augur Message',
			'Streamline',
			'Flow',
			'Vitality',
			'Intensify',
			'Narrow Minded',
		],
		level: '10–50',
		missions: ['Шпионаж', 'Спасение', 'Диверсия'],
		factions: ['Grineer', 'Corpus', 'Corrupted'],
		conditions: 'Обычная карта, скрытное прохождение хранилищ без тревог.',
		source: editorialSource(),
	},
	{
		id: 'nekros',
		name: 'Некрос',
		task: 'Ресурсы на выживании',
		type: 'Добыча',
		body: 'Держи «Осквернение» включённым в зоне отряда. Despoil тратит здоровье, поэтому следи за сферами. Дополнительная добыча с врагов не меняет награды ротаций и реликвий.',
		aura: 'Corrosive Projection',
		exilus: 'Enemy Sense',
		mods: [
			'Despoil',
			'Equilibrium',
			'Vitality',
			'Stretch',
			'Augur Reach',
			'Streamline',
			'Health Conversion',
			'Adaptation',
		],
		level: '20–60',
		missions: ['Выживание', 'Раскопки'],
		factions: ['Infested', 'Grineer', 'Corrupted'],
		conditions: 'Обычная карта и ротации ресурсов, соло или группа с общим радиусом.',
		source: editorialSource(),
	},
	{
		id: 'khora',
		name: 'Хора',
		task: 'Контроль и ресурсы',
		type: 'Добыча',
		body: 'Закрой проход куполом и держи отряд рядом с ним. Pilfering Strangledome повышает шанс дополнительной добычи с пойманных врагов. В расчёт платины за реликвии этот эффект не входит.',
		aura: 'Steel Charge',
		exilus: 'Power Drift',
		mods: [
			'Pilfering Strangledome',
			'Stretch',
			'Augur Reach',
			'Continuity',
			'Streamline',
			'Flow',
			'Vitality',
			'Intensify',
		],
		level: '20–60',
		missions: ['Оборона', 'Выживание', 'Алхимия'],
		factions: ['Grineer', 'Infested', 'Corrupted'],
		conditions: 'Стационарная точка или узкие проходы, энергия через сферы или отряд.',
		source: editorialSource(),
	},
	{
		id: 'wisp',
		name: 'Висп',
		task: 'Поддержка на обороне',
		type: 'Поддержка',
		body: 'Расставь резервуары здоровья и скорости у цели. Если враги застревают в проходах, убери электрический резервуар. Увеличивай силу, затем длительность.',
		aura: 'Energy Siphon',
		exilus: 'Power Drift',
		mods: [
			'Intensify',
			'Transient Fortitude',
			'Augur Secrets',
			'Continuity',
			'Streamline',
			'Stretch',
			'Vitality',
			'Flow',
		],
		level: '15–60',
		missions: ['Оборона', 'Мобильная оборона', 'Алхимия'],
		factions: ['Grineer', 'Corpus', 'Infested', 'Corrupted'],
		conditions: 'Обычная карта, поддержка отряда и ускорение прохождения волн.',
		source: editorialSource(),
	},
	{
		id: 'revenant',
		name: 'Ревенант',
		task: 'Выживание в группе',
		type: 'Поддержка',
		body: 'Следи за зарядами «Кожи Месмера» и обновляй защиту заранее. Mesmer Shield передаёт часть зарядов союзникам в радиусе синтеза.',
		aura: 'Corrosive Projection',
		exilus: 'Power Drift',
		mods: [
			'Mesmer Shield',
			'Intensify',
			'Transient Fortitude',
			'Augur Secrets',
			'Streamline',
			'Flow',
			'Natural Talent',
			'Rolling Guard',
		],
		level: '30–80',
		missions: ['Выживание', 'Каскад Бездны', 'Перехват'],
		factions: ['Grineer', 'Corpus', 'Corrupted'],
		conditions: 'Высокий входящий урон, защита отряда и мобильный контроль.',
		source: editorialSource(),
	},
];
const starterMeta: Record<string, { aura: string; exilus?: string; missions: string[]; factions: string[]; conditions: string }> = {
	volt: {
		aura: 'Energy Siphon',
		exilus: 'Rush',
		missions: ['Захват', 'Спасение', 'Диверсия', 'Шпионаж'],
		factions: ['Corpus', 'Grineer', 'Corrupted'],
		conditions: 'Стартовая сборка, 30-й ранг с реактором, обычная карта.',
	},
	mag: {
		aura: 'Energy Siphon',
		exilus: 'Cunning Drift',
		missions: ['Оборона', 'Мобильная оборона', 'Раскопки', 'Перехват'],
		factions: ['Corpus', 'Grineer', 'Corrupted'],
		conditions: 'Стартовая сборка, 30-й ранг с реактором, удержание точек и щитов.',
	},
	excalibur: {
		aura: 'Steel Charge',
		exilus: 'Handspring',
		missions: ['Зачистка', 'Выживание'],
		factions: ['Grineer', 'Infested', 'Corrupted'],
		conditions: 'Стартовая сборка, 30-й ранг с реактором, ближний бой на обычной карте.',
	},
};
export const loadouts: Loadout[] = [
	...Object.entries(builds).map(([id, b]) => ({
		id,
		name: b.name,
		task: b.focus,
		body: b.body,
		mods: b.mods,
		aura: starterMeta[id].aura,
		exilus: starterMeta[id].exilus,
		type: 'Старт',
		level: '10–40',
		missions: starterMeta[id].missions,
		factions: starterMeta[id].factions,
		conditions: starterMeta[id].conditions,
		source: editorialSource(),
	})),
	...variants,
];
export function chooseBuild(mode: string) {
	if (mode === 'Шпионаж') return 'wukong';
	if (mode === 'Алхимия') return 'khora';
	if (mode === 'Каскад Бездны') return 'revenant';
	return 'wisp';
}
