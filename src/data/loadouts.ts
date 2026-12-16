import { builds } from './farmBuilds.ts';
export type Loadout = {
	id: string;
	name: string;
	task: string;
	type: string;
	body: string;
	mods: string[];
	level: string;
};
const variants: Loadout[] = [
	{
		id: 'titania',
		name: 'Титания',
		task: 'Быстрый захват',
		type: 'Скорость',
		body: 'Лети в форме «Острокрыла». Сначала освой повороты, затем разгоняйся с Razorwing Blitz. Запас энергии и эффективность помогают не прерывать полёт.',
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
	},
	{
		id: 'gauss',
		name: 'Гаусс',
		task: 'Длинные коридоры',
		type: 'Скорость',
		body: 'На прямых используй «Мах-рывок», в тесных помещениях отпускай его перед поворотом. Длительность помогает реже обновлять защиту и «Красную черту».',
		mods: [
			'Rush',
			'Continuity',
			'Constitution',
			'Augur Message',
			'Streamline',
			'Stretch',
			'Flow',
			'Redirection',
		],
		level: '15–50',
	},
	{
		id: 'wukong',
		name: 'Вуконг',
		task: 'Шпионаж',
		type: 'Скорость',
		body: 'Проходи сложные участки в форме облака. Перед взломом выходи из облака в безопасной точке. Для трёх наград нужны все три хранилища.',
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
	},
	{
		id: 'nekros',
		name: 'Некрос',
		task: 'Ресурсы на выживании',
		type: 'Добыча',
		body: 'Держи «Осквернение» включённым в зоне отряда. Despoil тратит здоровье, поэтому следи за сферами. Дополнительная добыча с врагов не меняет награды ротаций и реликвий.',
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
	},
	{
		id: 'khora',
		name: 'Хора',
		task: 'Контроль и ресурсы',
		type: 'Добыча',
		body: 'Закрой проход куполом и держи отряд рядом с ним. Pilfering Strangledome повышает шанс дополнительной добычи с пойманных врагов. В расчёт платины за реликвии этот эффект не входит.',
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
	},
	{
		id: 'wisp',
		name: 'Висп',
		task: 'Поддержка на обороне',
		type: 'Поддержка',
		body: 'Расставь резервуары здоровья и скорости у цели. Если враги застревают в проходах, убери электрический резервуар. Увеличивай силу, затем длительность.',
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
	},
	{
		id: 'revenant',
		name: 'Ревенант',
		task: 'Выживание в группе',
		type: 'Поддержка',
		body: 'Следи за зарядами «Кожи Месмера» и обновляй защиту заранее. Mesmer Shield передаёт часть зарядов союзникам в радиусе синтеза.',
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
	},
];
export const loadouts: Loadout[] = [
	...Object.entries(builds).map(([id, b]) => ({
		id,
		name: b.name,
		task: b.focus,
		body: b.body,
		mods: b.mods,
		type: 'Старт',
		level: '10–40',
	})),
	...variants,
];
export const testedVersion = '45.0.3';
export function chooseBuild(mode: string) {
	if (mode === 'Шпионаж') return 'wukong';
	if (mode === 'Алхимия') return 'khora';
	if (mode === 'Каскад Бездны') return 'revenant';
	return 'wisp';
}
