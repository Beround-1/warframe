import type { Fissure } from '../utils/fissures';

export const damage: Record<string, [string, string]> = {
	Grineer: ['Гринир', 'Коррозия · электричество + токсин'],
	Corpus: ['Корпус', 'Магнит · холод + электричество'],
	Infested: ['Заражённые', 'Огонь'],
	Orokin: ['Орокин', 'Вирус · холод + токсин'],
	Corrupted: ['Порабощённые', 'Вирус · холод + токсин'],
};
export const builds = {
	volt: {
		name: 'Вольт',
		focus: 'Быстрый забег',
		task: 'Захват, спасение и диверсия',
		mods: [
			'Intensify',
			'Continuity',
			'Streamline',
			'Stretch',
			'Flow',
			'Redirection',
			'Augur Secrets',
			'Augur Message',
		],
		body: 'Применяй «Скорость» перед длинными переходами. На пути к эвакуации дай отряду время собрать реагент. На открытом участке ставь «Электрический щит» для прикрытия.',
		variant:
			'Primed Continuity и Primed Flow можно поставить вместо базовых модов, если хватает вместимости.',
	},
	mag: {
		name: 'Мэг',
		focus: 'Защита точки',
		task: 'Оборона, мобильная оборона и раскопки',
		mods: [
			'Stretch',
			'Continuity',
			'Streamline',
			'Flow',
			'Intensify',
			'Redirection',
			'Augur Reach',
			'Vitality',
		],
		body: 'Выбирай плотную группу у входа на точку. Примени «Намагничивание» к прочной цели и стреляй в поле. Используй «Поляризацию» для восстановления щитов.',
		variant: 'Если отряд постоянно перемещается, сократи длительность поля и чаще меняй точку контроля.',
	},
	excalibur: {
		name: 'Экскалибур',
		focus: 'Зачистка вблизи',
		task: 'Зачистка и выживание',
		mods: [
			'Vitality',
			'Steel Fiber',
			'Intensify',
			'Streamline',
			'Flow',
			'Stretch',
			'Continuity',
			'Augur Reach',
		],
		body: 'Врывайся в группу после «Ослепляющего света». Способность требует прямой видимости. Держи рядом врагов с разлома до превращения, чтобы собрать реагент.',
		variant:
			'Враги с активной сверхзащитой устойчивы к контролю. Сначала сними сверхзащиту, потом используй ослепление.',
	},
};
export function buildFor(f: Fissure) {
	if (['Захват', 'Спасение', 'Диверсия', 'Шпионаж'].includes(f.mission)) return 'volt';
	if (
		[
			'Оборона',
			'Мобильная оборона',
			'Защита инженера',
			'Оборона конвоя',
			'Раскопки',
			'Перехват',
		].includes(f.mission)
	)
		return 'mag';
	return 'excalibur';
}
