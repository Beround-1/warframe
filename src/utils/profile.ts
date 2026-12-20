import { readLook, type Look } from './studio.ts';
import catalog from '../data/tennogenFrames.json' with { type: 'json' };
export const roster = catalog.frames;
export const pilots = roster.map((x) => x.slug);
export const covers = ['/bridge.webp', '/atelier.webp', '/textures/origin/veil.webp'];
export const themes = [
	['Лёд', '#91ecff', '#efd19a', 0],
	['Аврора', '#80ffd0', '#bef8ce', -54],
	['Амбер', '#ffcd81', '#ffad85', 175],
	['Бездна', '#d3adff', '#f3c7ff', 58],
] as const;
export const titles = [
	'Пробуждённый',
	'Тактик',
	'Стилист',
	'Следопыт',
	'Коллекционер',
	'Мастер оружия',
	'Ветеран',
];
export const profileKey = 'tenno-profile-v1';
export const handlePattern = /^[a-zA-Z0-9][a-zA-Z0-9_-]{2,23}$/;
const keys = new Set([
	profileKey,
	'tenno-desk-v1',
	'tenno-vex-memory-v2',
	'tenno-farm-v1',
	'tenno-watch',
	'tenno-flight-v1',
	'tenno-portfolio-v1',
	'tenno-pro-alerts-v1',
	'tenno-arsenal-stars',
	'tenno-fashion-v1',
	'tenno-log',
	'tenno-operation-v1',
	'tenno-alerts-v1',
	'wf-ui-settings',
	'wf-tenno-tasks-v1',
	'wf-claimed-glyphs',
	'wf-foundry-parts-v1',
	'tenno-pilot',
	'tenno-classic',
]);
export const allowed = (key: string) => keys.has(key) || /^tenno-kit-v1-[a-z0-9_-]{1,60}$/i.test(key);
export type Save = Record<string, string>;
export function validSave(s: unknown): s is Save {
	if (!s || typeof s !== 'object' || Array.isArray(s) || !Object.hasOwn(s, profileKey)) return false;
	try {
		const profile = JSON.parse((s as Save)[profileKey]);
		if (!profile || typeof profile !== 'object' || Array.isArray(profile)) return false;
		return Object.entries(s).every(
			([k, v]) =>
				allowed(k) &&
				typeof v === 'string' &&
				(k === 'tenno-pilot' ? roster.some((f) => f.name === v || f.slug === v) : JSON.parse(v) !== undefined)
		);
	} catch {
		return false;
	}
}
function index(i: number, n: number) {
	return Number.isInteger(i) && i >= 0 && i < n ? i : 0;
}
const pilot = (s: string) => (pilots.includes(s) ? s : 'excalibur');
const label = (s: unknown) => (typeof s === 'string' ? s.trim().slice(0, 32) : '');
export function identity(x: any = {}) {
	return {
		name: label(x?.name) || 'Тэнно',
		rank: index(x?.rank, 41),
		avatar: pilot(x?.avatar),
		frame: pilot(x?.frame),
		glyph: index(x?.glyph, 5),
		cover: index(x?.cover, covers.length),
		theme: index(x?.theme, themes.length),
		light: [0.65, 1, 1.4].includes(x?.light) ? Number(x.light) : 1,
		title: index(x?.title, titles.length),
	};
}
export type Card = ReturnType<typeof identity> & {
	badges: number[];
	looks: { title: string; look: Look }[];
	kits: { name: string; mods: string[] }[];
};
export function project(x: Card): Card {
	const badges = titles.map((_, i) => i).filter((i) => x.badges.includes(i));
	return {
		...identity(x),
		title: badges.includes(x.title) ? x.title : 0,
		badges,
		looks: x.looks.slice(0, 6).flatMap((l) => {
			const look = readLook(l.look, pilots);
			return look ? [{ title: label(l.title), look }] : [];
		}),
		kits: x.kits.slice(0, 6).map((k) => ({ name: label(k.name), mods: k.mods.slice(0, 10).map(label) })),
	};
}
