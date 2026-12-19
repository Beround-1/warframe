import { metrics, period, usable, summarize, HOUR, type Feed } from './tenno.ts';
import { MISSION_NAMES } from './fissures.ts';

export type Loot = { name: string; relic: string; value: number; sold?: number };
export type Run = {
	start: number;
	end: number;
	goal: number;
	loot: Loot[];
	stopped?: number;
	selected?: string;
};
export type Settings = { enabled: boolean; desktop: boolean; threshold: number };
export const defaults: Settings = { enabled: false, desktop: false, threshold: 15 };
export function validRun(value: unknown): value is Run {
	const r = value as Run;
	return (
		!!r &&
		Number.isFinite(r.start) &&
		r.end > r.start &&
		Number.isFinite(r.end) &&
		Number.isFinite(r.goal) &&
		r.goal > 0 &&
		Array.isArray(r.loot) &&
		r.loot.every(
			(x) =>
				x &&
				typeof x.name === 'string' &&
				typeof x.relic === 'string' &&
				Number.isFinite(x.value) &&
				x.value >= 0 &&
				(x.sold == null || (Number.isFinite(x.sold) && x.sold >= 0))
		)
	);
}
export function validSettings(value: unknown): value is Settings {
	const s = value as Settings;
	return (
		!!s &&
		typeof s.enabled === 'boolean' &&
		typeof s.desktop === 'boolean' &&
		[5, 10, 15, 20, 30, 50].includes(s.threshold)
	);
}
export function totals(run: Run) {
	const paid = run.loot.reduce((n, r) => n + (r.sold ?? 0), 0);
	const held = run.loot.reduce((n, r) => n + (r.sold == null ? r.value : 0), 0);
	return { paid, held, left: Math.max(0, run.goal - paid - held) };
}
export function remaining(stock: Record<string, number>, loot: Loot[]) {
	const next = { ...stock };
	for (const r of loot) next[r.relic] = Math.max(0, (next[r.relic] ?? 0) - 1);
	return next;
}
export function watch(feed: Feed, keys: string[], now: number) {
	return keys
		.filter((k) => Object.hasOwn(feed.market.closed, k) || Object.hasOwn(feed.catalog?.data.items ?? {}, k))
		.map((key) => {
			const entry = feed.market.closed[key];
			const data = entry && metrics(entry, 1, now);
			const quote = feed.market.books[key]?.at(-1);
			const buyers = quote && now - quote.t < 6 * HOUR ? quote.buyers : undefined;
			const valid = data?.usable && !data.stale;
			const previous = entry ? period(entry.data, 1, now, 1) : [];
			const base = summarize(previous);
			const jump =
				valid &&
				data.volume >= 10 &&
				data.n >= 3 &&
				base &&
				base.volume >= 10 &&
				base.n >= 3 &&
				usable(previous, base.price)
					? data.change
					: undefined;
			const liquidity = !valid
				? 'Мало данных'
				: data.volume >= 50 && buyers && buyers >= 3
					? 'Высокая'
					: data.volume >= 10
						? 'Средняя'
						: 'Низкая';
			return {
				key,
				name: feed.catalog?.data.items[key]?.ru || key,
				price: valid ? data.price : undefined,
				volume: data?.volume,
				buyers,
				jump,
				liquidity,
			};
		})
		.sort((a, b) => Math.abs(b.jump ?? 0) - Math.abs(a.jump ?? 0));
}
type EventItem = {
	activation?: string;
	expiry?: string;
	node?: string;
	type?: string;
	title?: string;
	desc?: string;
	description?: string;
	completed?: boolean;
	expired?: boolean;
	completion?: number;
	reputation?: number;
	attacker?: Side;
	defender?: Side;
	mission?: { node?: string; type?: string };
};
type Side = { faction?: string; reward?: { countedItems?: { count: number; type: string }[] } };
type Payload = {
	timestamp: string;
	sortie?: EventItem & { variants?: { node: string; missionType: string; modifier: string }[] };
	arbitration?: EventItem;
	nightwave?: { activeChallenges?: EventItem[] };
	invasions?: EventItem[];
	events?: EventItem[];
	alerts?: EventItem[];
};
export type Intel = {
	stamp: number;
	groups: Record<string, { title: string; detail: string; end?: number }[]>;
};
const mission = (s = '') => MISSION_NAMES[s] || s;
const reward = (s?: Side) =>
	s?.reward?.countedItems?.map((r) => r.count + ' × ' + r.type).join(', ') || s?.faction;
export function intel(raw: Payload, now: number): Intel {
	const stamp = Date.parse(raw.timestamp);
	if (!stamp || stamp > now + 300000) throw Error('Invalid snapshot');
	const active = (x: EventItem) =>
		!x.expired &&
		!x.completed &&
		(!x.activation || Date.parse(x.activation) <= now) &&
		(!x.expiry || Date.parse(x.expiry) > now);
	const end = (x: EventItem) => Date.parse(x.expiry || '') || undefined;
	const s = raw.sortie,
		a = raw.arbitration;
	return {
		stamp,
		groups: {
			Вылазка:
				s && active(s)
					? (s.variants ?? []).map((v, i) => ({
							title: i + 1 + '. ' + v.node,
							detail: mission(v.missionType) + ' · ' + v.modifier,
							end: end(s),
						}))
					: [],
			Арбитраж:
				a && active(a) && a.node && a.node !== 'SolNode000' && a.type !== 'Unknown' && end(a)
					? [{ title: a.node, detail: mission(a.type), end: end(a) }]
					: [],
			Вторжения: (raw.invasions ?? []).filter(active).map((x) => ({
				title: (x.node || 'Вторжение') + (x.completion != null ? ' · ' + Math.round(x.completion) + '%' : ''),
				detail: [reward(x.attacker), reward(x.defender)].filter(Boolean).join(' / ') || x.desc || '',
			})),
			'Ночная Волна': (raw.nightwave?.activeChallenges ?? []).filter(active).map((x) => ({
				title: (x.title || 'Задание') + ' · ' + (x.reputation ?? 0),
				detail: x.desc || '',
				end: end(x),
			})),
			События: [...(raw.events ?? []), ...(raw.alerts ?? [])].filter(active).map((x) => ({
				title: x.title || x.description || x.mission?.node || 'Событие',
				detail: x.desc || mission(x.mission?.type),
				end: end(x),
			})),
		},
	};
}
export function schedule(text: string, nodes: Record<string, string[]>, now: number) {
	const hour = Math.floor(now / HOUR);
	return text.split(/\r?\n/).flatMap((line) => {
		const [t, key] = line.split(',');
		const node = nodes[key];
		if (!node?.[0] || !Number.isFinite(+t) || +t < hour * 3600 || +t >= (hour + 24) * 3600) return [];
		return [{ title: node[0], detail: mission(node[1]) + ' · прогноз browse.wf', end: +t * 1000 + HOUR }];
	});
}
