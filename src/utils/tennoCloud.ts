import { allowed, validSave, profileKey, identity, roster, pilots, type Save } from './profile';
import { frames, restoreKit } from './workbench';
import { validRun } from './operations';
import { validPersonal, routePerformance, type Personal } from './desk';
import { readLook } from './studio';
export type User = { handle: string; revision: number; updated: number | null; published: number };
export async function request(op: string, body?: object) {
	const headers: Record<string, string> = {};
	let data: Blob | undefined;
	if (body) {
		headers['Content-Type'] = 'application/json';
		data = new Blob([JSON.stringify(body)]);
		if (op === 'save') {
			if (data.size > 5242880) throw Error('Копия больше 5 МБ. Освободи место в фотостудии.');
			headers['Content-Encoding'] = 'gzip';
			data = await new Response(data.stream().pipeThrough(new CompressionStream('gzip'))).blob();
			if (data.size > 1000000) throw Error('Копия слишком большая. Уменьши галерею фотостудии.');
		}
	}
	const r = await fetch('/api/tenno/profile/' + op, {
		method: body ? 'POST' : 'GET',
		headers,
		body: data,
		cache: 'no-store',
	});
	const value = await r.json().catch(() => {
		throw Error('Сервис профилей недоступен.');
	});
	if (!r.ok) throw Error(value.error);
	return value;
}
export function snapshot() {
	const data: Save = {};
	for (const key of Object.keys(localStorage).filter(allowed)) data[key] = localStorage.getItem(key)!;
	return data;
}
export function restore(save: Save) {
	if (!validSave(save) || !JSON.parse(save[profileKey]) || typeof JSON.parse(save[profileKey]) !== 'object')
		throw Error('Повреждённая копия.');
	const before = snapshot();
	function replace(next: Save) {
		for (const k of Object.keys(localStorage).filter(allowed)) localStorage.removeItem(k);
		for (const [k, v] of Object.entries(next)) localStorage.setItem(k, v);
	}
	try {
		replace(save);
	} catch {
		replace(before);
		throw Error('Недостаточно места. Возвращены прежние данные.');
	}
}
function read(key: string) {
	try {
		return JSON.parse(localStorage.getItem(key) || 'null');
	} catch {
		return null;
	}
}
export function localPerson() {
	const p = read(profileKey);
	const pilot = roster.find((x) => x.name === localStorage.getItem('tenno-pilot'));
	const items: Record<string, number> = {};
	for (const [k, v] of Object.entries(p?.items || {}))
		if (k.includes(':') && (v === 1 || v === 2)) items[k] = v;
	return { ...identity(p), frame: pilot?.slug || identity(p).frame, items };
}
export function activity() {
	const kits = frames.flatMap((f) => {
		const kit = restoreKit(f, read('tenno-kit-v1-' + f.id));
		if (!kit) return [];
		return [
			{
				name: f.name,
				mods: [kit.auraMod, ...kit.parts, kit.exilus].flatMap((m) => (m ? [m.name + ' · ' + m.rank] : [])),
			},
		];
	});
	const gallery = read('tenno-fashion-v1');
	const looks = (Array.isArray(gallery) ? gallery : []).flatMap((l) => {
		const look = readLook(l?.look, pilots);
		return look && typeof l.title === 'string' ? [{ title: l.title, look }] : [];
	});
	const log = read('tenno-log');
	const ops = (Array.isArray(log) ? log : []).filter(validRun);
	const desk: Personal = read('tenno-desk-v1');
	const ok = validPersonal(desk);
	const deals = ok ? desk.deals : [];
	const runs = ok ? desk.runs || [] : [];
	const report = routePerformance(runs, deals, 30, Date.now());
	const receipts = [
		...deals
			.filter((d) => d.side === 'sell')
			.map((d) => ({ at: d.at, paid: d.units * d.price, name: d.name })),
		...runs.filter((r) => r.actualPlat > 0).map((r) => ({ at: r.at, paid: r.actualPlat, name: r.mission })),
	].sort((a, b) => b.at - a.at);
	const days = Array.from({ length: 7 }, (_, i) => {
		const d = new Date();
		d.setDate(d.getDate() + i - 6);
		return {
			day: d.toLocaleDateString('ru', { weekday: 'short' }),
			paid: receipts.reduce(
				(n, r) => (new Date(r.at).toDateString() === d.toDateString() ? n + r.paid : n),
				0
			),
		};
	});
	return { kits, looks, ops, runs, report, days, receipts };
}
