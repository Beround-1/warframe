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
export type RunSession = {
	id: string;
	at: number;
	relicId: string;
	mission: string;
	runs: number;
	expectedPlat: number;
	acquireMin: number;
	openMin: number;
	tradeMin: number;
	drops: string[];
	actualPlat: number;
	dealIds?: string[];
};
export type FarmPreferences = {
	days: WindowSize;
	rank: number;
	party: number;
	run: number;
	acquire: number;
	daily: boolean;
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
	runs?: RunSession[];
};
export const blank = (): Personal => ({
	goal: 100,
	budget: 60,
	mode: 'all',
	stock: {},
	onlyMine: false,
	limits: [],
	deals: [],
	runs: [],
});
export const integer = (n: unknown, min = 1, max = 1_000_000): n is number =>
	typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max;
const validSlug = (v: unknown): v is string =>
	typeof v === 'string' && /^[a-z0-9][a-z0-9_]{0,149}$/.test(v) && !(v in Object.prototype);
const validId = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(v);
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
	const runs = x.runs ?? [];
	if (!Array.isArray(runs) || runs.length > 5000) return false;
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
				validId(d.id) &&
				integer(d.at, 1, 8e12) &&
				integer(d.price) &&
				integer(d.units, 1, 9999) &&
				['sell', 'buy'].includes(d.side) &&
				(d.slug === undefined || validSlug(d.slug))
		) &&
		new Set(x.deals.map((d) => d.id)).size === x.deals.length &&
		runs.every(
			(r) =>
				r &&
				validId(r.id) &&
				integer(r.at, 1, 8e12) &&
				typeof r.relicId === 'string' &&
				!!r.relicId.trim() &&
				r.relicId.length <= 50 &&
				typeof r.mission === 'string' &&
				!!r.mission.trim() &&
				r.mission.length <= 160 &&
				integer(r.runs, 1, 999) &&
				typeof r.expectedPlat === 'number' &&
				Number.isFinite(r.expectedPlat) &&
				r.expectedPlat >= 0 &&
				r.expectedPlat <= 1_000_000 &&
				integer(r.acquireMin, 0, 1440) &&
				integer(r.openMin, 0, 1440) &&
				integer(r.tradeMin, 0, 1440) &&
				integer(r.actualPlat, 0, 1_000_000) &&
				Array.isArray(r.drops) &&
				r.drops.length <= 100 &&
				r.drops.every((drop) => typeof drop === 'string' && drop.length <= 120) &&
				(r.dealIds === undefined ||
					(Array.isArray(r.dealIds) && r.dealIds.length <= 200 && r.dealIds.every(validId)))
		) &&
		new Set(runs.map((r) => r.id)).size === runs.length
	);
}
export function validFarmPreferences(x: unknown): x is FarmPreferences {
	const f = x as FarmPreferences;
	return (
		!!f &&
		typeof f === 'object' &&
		[1, 7, 30].includes(f.days) &&
		integer(f.rank, 0, 3) &&
		integer(f.party, 1, 4) &&
		integer(f.run, 0, 600) &&
		integer(f.acquire, 0, 600) &&
		typeof f.daily === 'boolean'
	);
}
export function sessionActualPlat(s: RunSession, deals: Deal[]) {
	const linked = new Set(s.dealIds ?? []);
	const fromDeals = linked.size
		? deals.reduce((sum, d) => sum + (linked.has(d.id) && d.side === 'sell' ? d.price * d.units : 0), 0)
		: 0;
	return s.actualPlat + fromDeals;
}
export function routePerformance(runs: RunSession[], deals: Deal[], days: WindowSize, now: number) {
	const start = now - days * DAY;
	// Resolve reused sales across the entire history before applying the period.
	// In legacy backups the earliest linked session owns the sale.
	const sales = new Map(deals.filter((d) => d.side === 'sell' && d.at <= now).map((d) => [d.id, d]));
	const owners = new Map<string, string>();
	const actualByRun = new Map<string, number>();
	const linkedByRun = new Map<string, Deal[]>();
	let duplicates = 0;
	for (const s of runs
		.filter((s) => s.at <= now)
		.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))) {
		const linked: Deal[] = [];
		for (const id of new Set(s.dealIds ?? [])) {
			const sale = sales.get(id);
			if (!sale) continue;
			if (owners.has(id)) {
				duplicates++;
				continue;
			}
			owners.set(id, s.id);
			linked.push(sale);
		}
		linkedByRun.set(s.id, linked);
		actualByRun.set(s.id, s.actualPlat + linked.reduce((sum, d) => sum + d.price * d.units, 0));
	}
	const recent = runs.filter((r) => r.at > start && r.at <= now).sort((a, b) => b.at - a.at);
	const byRoute = new Map<
		string,
		{
			key: string;
			relicId: string;
			mission: string;
			sessions: number;
			runs: number;
			expectedPlat: number;
			actualPlat: number;
			acquireMin: number;
			openMin: number;
			tradeMin: number;
			totalMin: number;
		}
	>();
	for (const s of recent) {
		const key = s.relicId + ' · ' + s.mission;
		const actual = actualByRun.get(s.id)!;
		const row = byRoute.get(key) ?? {
			key,
			relicId: s.relicId,
			mission: s.mission,
			sessions: 0,
			runs: 0,
			expectedPlat: 0,
			actualPlat: 0,
			acquireMin: 0,
			openMin: 0,
			tradeMin: 0,
			totalMin: 0,
		};
		row.sessions++;
		row.runs += s.runs;
		row.expectedPlat += s.expectedPlat;
		row.actualPlat += actual;
		row.acquireMin += s.acquireMin;
		row.openMin += s.openMin;
		row.tradeMin += s.tradeMin;
		row.totalMin += s.acquireMin + s.openMin + s.tradeMin;
		byRoute.set(key, row);
	}
	const routes = [...byRoute.values()]
		.map((r) => ({
			...r,
			diffPlat: r.actualPlat - r.expectedPlat,
			expectedRate:
				r.acquireMin + r.openMin > 0 ? (r.expectedPlat * 60) / (r.acquireMin + r.openMin) : 0,
			actualRate: r.totalMin > 0 ? (r.actualPlat * 60) / r.totalMin : 0,
		}))
		.sort((a, b) => b.actualPlat - a.actualPlat || b.runs - a.runs);
	const totals = routes.reduce(
		(acc, r) => ({
			sessions: acc.sessions + r.sessions,
			runs: acc.runs + r.runs,
			expectedPlat: acc.expectedPlat + r.expectedPlat,
			actualPlat: acc.actualPlat + r.actualPlat,
			acquireMin: acc.acquireMin + r.acquireMin,
			openMin: acc.openMin + r.openMin,
			tradeMin: acc.tradeMin + r.tradeMin,
			totalMin: acc.totalMin + r.totalMin,
		}),
		{
			sessions: 0,
			runs: 0,
			expectedPlat: 0,
			actualPlat: 0,
			acquireMin: 0,
			openMin: 0,
			tradeMin: 0,
			totalMin: 0,
		}
	);
	return {
		owners,
		actualByRun,
		linkedByRun,
		duplicates,
		recent,
		routes,
		totals: {
			...totals,
			actualRate: totals.totalMin > 0 ? (totals.actualPlat * 60) / totals.totalMin : 0,
		},
	};
}
export type PersonalBackup = {
	format: 'tenno-personal-1' | 'tenno-personal-2';
	data: Personal;
	favorites?: string[];
	farm?: FarmPreferences;
	kits?: Record<string, unknown>;
};
export function exportBackup(
	data: Personal,
	favorites: string[],
	farm: FarmPreferences,
	kits: Record<string, unknown>
): PersonalBackup {
	return {
		format: 'tenno-personal-2',
		data,
		favorites,
		farm,
		kits,
	};
}
export function parseBackup(
	raw: unknown,
	isKitValid: (frameId: string, kit: unknown) => boolean
): PersonalBackup | undefined {
	if (!raw || typeof raw !== 'object') return;
	const x = raw as Record<string, unknown>;
	if (x.format !== 'tenno-personal-1' && x.format !== 'tenno-personal-2') return;
	if (!validPersonal(x.data as Personal)) return;
	const result: PersonalBackup = {
		format: x.format,
		data: x.data as Personal,
	};
	if (x.format === 'tenno-personal-2') {
		if (x.favorites !== undefined) {
			if (!Array.isArray(x.favorites) || x.favorites.length > 2000 || !x.favorites.every(validSlug))
				return;
			result.favorites = [...new Set(x.favorites)];
		}
		if (x.farm !== undefined) {
			if (!validFarmPreferences(x.farm)) return;
			result.farm = x.farm;
		}
		if (x.kits !== undefined) {
			if (!x.kits || typeof x.kits !== 'object' || Array.isArray(x.kits)) return;
			const clean: Record<string, unknown> = {};
			const entries = Object.entries(x.kits as Record<string, unknown>);
			if (entries.length > 300) return;
			for (const [frameId, kit] of entries) {
				if (!validSlug(frameId) || !isKitValid(frameId, kit)) return;
				clean[frameId] = kit;
			}
			result.kits = clean;
		}
	}
	return result;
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
