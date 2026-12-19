import type { Kit } from './workbench.ts';
import type { Look } from './studio.ts';
export const goals = ['Реликвии', 'Фарм ресурсов', 'Эйдолоны', 'Стальной путь', 'Другое'];
export const platforms = ['Кроссплей', 'PC', 'PlayStation', 'Xbox', 'Switch', 'Mobile'];
export const languages = ['RU', 'EN', 'UA', 'ES', 'DE', 'FR', 'PT', 'Другое'];
export const crests = ['◇', '✦', '☽', '✧', '⟡', '◈'];
export const colors = ['#8ae8fa', '#edc280', '#aaefb3', '#c7abff'];
export const themes = [
	'Солнечная корона',
	'Ледяная Бездна',
	'Орокин',
	'Ночной охотник',
	'Свет Лотос',
	'Заражение',
];
export const week = 604800000;
export const season = (time: number) => Math.floor((time + 3 * 86400000) / week);
export const tabs = ['Зал', 'Отряды', 'Додзё', 'Fashion Frame', 'Сборки', 'Друзья', 'События'];
export type Team = {
	id: number;
	kind: string;
	owner: string;
	title: string;
	description: string;
	goal: string;
	platform: string;
	lang: string;
	crest: number;
	color: number;
	expires: number;
	members: { name: string; role: string }[];
	invited: boolean;
	tasks: { id: number; title: string; done: number }[];
	completed: number;
};
export type Post = {
	id: number;
	author: string;
	title: string;
	at: number;
	frame: string;
	look?: Look;
	kit?: Kit;
	likes: number;
	liked: number;
	saved: number;
	comments: Message[];
	contest: number;
};
export type Message = { id: number; author: string; text: string; at: number };
export type Person = {
	name: string;
	frame: string;
	online: number;
	friend: number;
	incoming: number;
	outgoing: number;
	following: number;
};
export type State = {
	me: string;
	joined: boolean;
	online: boolean;
	people: Person[];
	teams: Team[];
	posts: Post[];
	chat: Message[];
	notes: (Message & { seen: number; tab: number })[];
	blocked: string[];
	season: number;
	winner?: { author: string; title: string; likes: number };
	more: boolean;
};
export const api = '/api/tenno/profile/relay';
export async function relayState(query: URLSearchParams, signal?: AbortSignal): Promise<State> {
	const r = await fetch(api + '?' + query, { signal, cache: 'no-store' });
	if (!r.ok) throw Error('Реле недоступно');
	return r.json();
}
