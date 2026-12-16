import {
	type Catalog,
	type Quote,
	type Relic,
	type WindowSize,
	DAY,
	HOUR,
	fits,
	traces,
} from './tenno.ts';
import { boardRow, recentBoard, type Board } from './daily.ts';
import type { FarmPrices } from './analysis.ts';
import type { Fissure } from './fissures.ts';

export type Deal = {
	id: string;
	at: number;
	name: string;
	units: number;
	price: number;
	side: 'buy' | 'sell';
	slug?: string;
};
export type Limit = { slug: string; direction: 'buy' | 'sell'; price: number };
export type Personal = {
	goal: number;
	budget: number;
	mode: 'normal' | 'steel-path' | 'storm' | 'all';
	stock: Record<string, number>;
	onlyMine: boolean;
	limits: Limit[];
	deals: Deal[];
};
export const blank = (): Personal => ({
	goal: 100,
	budget: 60,
	mode: 'all',
	stock: {},
	onlyMine: false,
	limits: [],
	deals: [],
});
export const integer = (n: unknown, min = 1, max = 1_000_000): n is number =>
	typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max;
const validSlug = (v: unknown): v is string =>
	typeof v === 'string' && /^[a-z0-9][a-z0-9_]{0,149}$/.test(v) && !(v in Object.prototype);
export function validPersonal(x: Personal) {
	if (
		!x ||
		!integer(x.goal) ||
		!integer(x.budget, 1, 240) ||
		!['normal', 'steel-path', 'storm', 'all'].includes(x.mode) ||
		typeof x.onlyMine !== 'boolean' ||
		typeof x.stock !== 'object' ||
		!x.stock ||
		Array.isArray(x.stock) ||
		!Array.isArray(x.limits) ||
		!Array.isArray(x.deals) ||
		x.limits.length > 500 ||
		x.deals.length > 10000
	)
		return false;
	const stock = Object.entries(x.stock);
	return (
		stock.length <= 3000 &&
		stock.every(
			([k, n]) => /^(Lith|Meso|Neo|Axi|Requiem) [A-Za-z0-9 -]{1,35}$/.test(k) && integer(n, 1, 9999)
		) &&
		x.limits.every(
			(l) => l && validSlug(l.slug) && ['buy', 'sell'].includes(l.direction) && integer(l.price)
		) &&
		new Set(x.limits.map((l) => l.slug + ':' + l.direction)).size === x.limits.length &&
		x.deals.every(
			(d) =>
				d &&
				typeof d.name === 'string' &&
				!!d.name.trim() &&
				d.name.length <= 200 &&
				typeof d.id === 'string' &&
				/^[a-zA-Z0-9_-]{1,64}$/.test(d.id) &&
				integer(d.at, 1, 8e12) &&
				integer(d.price) &&
				integer(d.units, 1, 9999) &&
				['sell', 'buy'].includes(d.side) &&
				(d.slug === undefined || validSlug(d.slug))
		) &&
		new Set(x.deals.map((d) => d.id)).size === x.deals.length
	);
}
export function journal(deals: Deal[], days: WindowSize, now: number) {
	const step = days === 1 ? HOUR : DAY;
	const start = now - days * DAY;
	const buckets = Array.from({ length: days === 1 ? 24 : days }, (_, i) => ({
		t: start + (i + 1) * step,
		sell: 0,
		buy: 0,
	}));
	const list = deals.filter((d) => d.at > start && d.at <= now).sort((a, b) => b.at - a.at);
	let sell = 0,
		buy = 0;
	for (const d of list) {
		const value = d.price * d.units;
		buckets[Math.ceil((d.at - start) / step) - 1][d.side] += value;
		if (d.side === 'buy') buy += value;
		else sell += value;
	}
	return { buckets, sell, buy, net: sell - buy, list };
}
export function dailyPrices(board: Board | undefined, c: Catalog | undefined, now: number): FarmPrices {
	const result: FarmPrices = {};
	if (!board || !c || !recentBoard(board, now)) return result;
	for (const [slug, item] of Object.entries(c.items)) {
		const p = boardRow(board, item)?.at(-1);
		if (!p?.[0] || p[0] < p[1]) continue;
		result[slug] = { price: p[0], stale: false };
	}
	return result;
}
export function readLimit(
	l: Limit,
	books: Record<string, Quote[]>,
	c: Catalog | undefined,
	d: Board | undefined,
	now: number
) {
	const isBuy = l.direction === 'buy',
		live = books[l.slug]?.at(-1);
	const current = live && live.t <= now && now - live.t < 6 * HOUR ? live : undefined;
	const pair = recentBoard(d, now) ? boardRow(d, c?.items[l.slug])?.at(-1) : undefined;
	const ask = current ? current.ask : pair?.[0],
		bid = current ? current.bid : pair?.[1];
	const crossed = !!(ask && bid && ask < bid);
	const price = (isBuy ? ask : bid) || undefined;
	const units = current ? (isBuy ? current.askUnits : current.bidUnits) : pair?.[isBuy ? 2 : 3];
	return {
		...l,
		priceNow: price,
		units: units ?? 1,
		crossed,
		at: current ? current.t : pair ? d?.dates.at(-1) : undefined,
		daily: !current,
		met: !!price && !crossed && (isBuy ? price <= l.price : price >= l.price),
	};
}
type Candidate = { r: Relic; value?: { ev: number; missing: number } };
export function pickPlan(
	person: Personal,
	options: { acquire: number; rank: number },
	routes: { f: Fissure; duration: number }[],
	relics: Candidate[],
	now: number,
	stale: boolean
) {
	if (stale) return [];
	const pool = relics.filter(
		(x) => x.value?.ev && !x.value.missing && (!person.onlyMine || person.stock[x.r.id] > 0)
	);
	const tiers = new Map<string, Candidate[]>();
	return routes
		.flatMap(({ f, duration }) => {
			if (person.mode !== 'all' && person.mode !== f.mode) return [];
			const perRun = duration + options.acquire;
			if (!(perRun > 0)) return [];
			const cap = Math.floor(Math.min(person.budget, (f.expiresAt - now) / 60000) / perRun);
			if (cap < 1 || f.startsAt > now) return [];
			const candidates = tiers.get(f.tier) ?? pool.filter((x) => fits(f.tier, x.r));
			tiers.set(f.tier, candidates);
			let best: Candidate | undefined,
				count = 0,
				expected = 0;
			for (const x of candidates) {
				const runs = person.onlyMine ? Math.min(cap, person.stock[x.r.id]) : cap;
				const value = runs * x.value!.ev;
				if (value > expected) {
					best = x;
					count = runs;
					expected = value;
				}
			}
			if (!best) return [];
			return [
				{
					f,
					r: best.r,
					runs: count,
					minutes: count * perRun,
					expected,
					perRun: best.value!.ev,
					traces: count * (best.r.id === 'Requiem Eterna' ? 0 : traces[options.rank]),
					duration,
				},
			];
		})
		.sort((a, b) => b.expected - a.expected || a.minutes - b.minutes || b.f.expiresAt - a.f.expiresAt);
}
export function bonusChance(r: Relic, rank: number, party: number, runs: number, prices: FarmPrices) {
	const items = r.rewards.flatMap((w) => {
		const p = prices[w.key];
		return p && !p.stale && !w.bound ? [{ ...w, price: p.price }] : [];
	});
	const most = Math.max(0, ...items.map((p) => p.price));
	if (!most || !runs) return;
	const best = items.filter((p) => p.price === most);
	const total = r.rewards.reduce((s, w) => s + w.chances[rank], 0);
	const chance = best.reduce((s, w) => s + w.chances[rank] / total, 0);
	return { keys: best.map((p) => p.key), price: most, probability: 1 - (1 - chance) ** (party * runs) };
}
