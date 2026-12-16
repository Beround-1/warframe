import type { CommunityBuild, PatchNote } from './tenno.ts';

export const communitySource = 'https://noxsframe.com/builds?cat=warframes';
export const gameModes: Record<string, string> = {
	'All-round': 'Универсальный',
	'Star Chart': 'Обычная карта',
	'Steel Path': 'Стальной путь',
	Endurance: 'Долгие забеги',
	'Archon Hunt': 'Охота на Архонта',
	'Duviri / Circuit': 'Дувири и Цепь',
	Farming: 'Фарм',
	Speedrun: 'На скорость',
};

// A date on a public card is not evidence that its author tested a specific hotfix.
export function patchWindow(row: CommunityBuild, notes: PatchNote[] = []) {
	if (row.before) return 'до ' + row.before;
	const updates = [
		...notes
			.filter((n) => /^\d+\.0\.0$/.test(n.version))
			.map((n) => ({
				date: new Date(n.at).toISOString().slice(0, 10),
				version: n.version.replace(/\.0$/, ''),
			})),
		{ date: '2026-12-09', version: '45.0' },
	];
	const update = updates
		.filter((v) => v.date <= row.date)
		.sort((a, b) => b.date.localeCompare(a.date))[0];
	return update ? 'от ' + update.version : 'не указана';
}
export function rankCommunity(rows: CommunityBuild[], mode: string, by: 'points' | 'views' | 'date') {
	return rows
		.filter((r) => !mode || r.modes.includes(mode))
		.sort(
			(a, b) =>
				(by === 'date' ? b.date.localeCompare(a.date) : b[by] - a[by]) ||
				b.points - a.points ||
				b.views - a.views ||
				b.date.localeCompare(a.date) ||
				a.path.localeCompare(b.path)
		);
}
