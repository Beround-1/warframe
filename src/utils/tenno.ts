import type { Fissure } from './fissures.ts';

export const HOUR = 3600_000;
export const DAY = 24 * HOUR;
export const refinements = ['Нетронутая', 'Необычная', 'Безупречная', 'Сияющая'];
export const traces = [0, 25, 50, 100];
export type WindowSize = 1 | 7 | 30;
export type Entry<T> = { data: T; at: number };
export type Offer = { name: string; credits: number; ducats: number; slug?: string };
export type Visit = { start: number; end: number; offers: Offer[]; location?: string };
export type CetusCycle = { isDay: boolean; activation: number; expiry: number };
export type World = {
	stamp: number;
	fissures: Fissure[];
	trader: Visit;
	news: { title: string; link: string; at: number }[];
	cetus?: CetusCycle;
};
export type Item = {
	name: string;
	ru: string;
	ducats?: number;
	rank?: number;
	slug?: string;
	group?: string;
	subtype?: string;
	sculpture?: boolean;
};
export type Reward = { key: string; chances: number[]; bound: boolean };
export type Source = { node: string; rotation: string; mission: string; chance: number };
export type Relic = { id: string; tier: string; rewards: Reward[]; sources: Source[] };
export type Method = {
	node: string;
	mode: string;
	objective: string;
	rotation: string;
	minutes: number;
	drops: { key: string; chance: number; rotation: string }[];
};
export type Catalog = {
	relics: Relic[];
	items: Record<string, Item>;
	tracked: string[];
	methods?: Method[];
};
export type Point = { t: number; price: number; volume: number };
export type Series = { hourly: Point[]; daily: Point[] };
export type Quote = {
	t: number;
	ask?: number;
	bid?: number;
	sellers: number;
	buyers: number;
	askUnits?: number;
	bidUnits?: number;
};
export type Detail = { closed?: Entry<Series>; books: Quote[]; primeHistory?: Point[] };
export type PatchNote = { version: string; at: number; topics: string[]; url: string };
export type Riven = {
	name: string;
	rolled: boolean;
	median: number;
	low: number;
	high: number;
	pop: number;
	avg: number;
};
export type Prime = { avg: number; today: number; previous: number };
export type Market = { closed: Record<string, Entry<Series>>; books: Record<string, Quote[]> };
export type CommunityBuild = {
	path: string;
	frame: string;
	points: number;
	views: number;
	date: string;
	before?: string;
	modes: string[];
};
export type Feed = {
	communityBuilds?: Entry<CommunityBuild[]>;
	direct?: Pick<World, 'stamp' | 'fissures'>;
	catalog?: Entry<Catalog>;
	visits?: Entry<Visit[]>;
	world?: Entry<World>;
	notes?: Entry<PatchNote[]>;
	rivens?: Entry<Riven[]>;
	primes?: Entry<Record<string, Prime>>;
	preview?: boolean;
	boardApi?: boolean;
	marketRetryAt?: number;
	issues: string[];
	market: Market;
};

// Count the current catalog only. Previous rotations may still exist in Postgres.
export function freshness(feed: Feed, now: number) {
	const tracked = feed.catalog?.data.tracked ?? [];
	const fresh = tracked.filter((slug) => {
		const record = feed.market.closed[slug];
		return record && now - record.at <= 4 * HOUR;
	}).length;
	return { fresh, total: tracked.length };
}

export function comparisonSummary(feed: Feed, now: number) {
	const items = feed.catalog?.data.items ?? {};
	const tracked = feed.catalog?.data.tracked ?? [];
	const catalogTotal = Object.values(items).filter((i) => i.slug).length;
	let fresh24h = 0,
		fresh7d = 0,
		stale = 0,
		latestClosedAt = 0,
		latestBookAt = 0;
	for (const [slug, entry] of Object.entries(feed.market.closed)) {
		if (!items[slug]?.slug) continue;
		if (entry.at > latestClosedAt) latestClosedAt = entry.at;
		if (now - entry.at > 4 * HOUR) {
			stale++;
			continue;
		}
		if (metrics(entry, 1, now)?.usable) fresh24h++;
		if (metrics(entry, 7, now)?.usable) fresh7d++;
	}
	for (const rows of Object.values(feed.market.books)) {
		const t = rows.at(-1)?.t ?? 0;
		if (t > latestBookAt) latestBookAt = t;
	}
	return {
		tracked: tracked.length,
		catalogTotal,
		fresh24h,
		fresh7d,
		stale,
		latestClosedAt,
		latestBookAt,
	};
}

export function live(fissures: Fissure[], now: number) {
	return fissures.filter((f) => f.startsAt <= now && now < f.expiresAt);
}

const CETUS_DAY = 100 * 60_000;
const CETUS_NIGHT = 50 * 60_000;

/** Parse a raw WarframeStat cetusCycle payload into a validated CetusCycle anchor. */
export function parseCetus(raw?: {
	activation?: string;
	expiry?: string;
	isDay?: boolean;
}): CetusCycle | undefined {
	if (!raw || typeof raw.isDay !== 'boolean' || !raw.expiry) return undefined;
	const expiry = Date.parse(raw.expiry);
	if (!Number.isFinite(expiry) || expiry <= 0) return undefined;
	const act = raw.activation ? Date.parse(raw.activation) : NaN;
	const activation =
		Number.isFinite(act) && act < expiry ? act : expiry - (raw.isDay ? CETUS_DAY : CETUS_NIGHT);
	return { isDay: raw.isDay, activation, expiry };
}

/** Project a Cetus cycle anchor forward across transitions so the timer never stalls at 00:00:00. */
export function cetusCycleAt(cetus: CetusCycle | undefined, now: number): CetusCycle | undefined {
	if (!cetus || !Number.isFinite(cetus.expiry) || cetus.expiry <= 0) return undefined;
	let { isDay, activation, expiry } = cetus;
	if (!Number.isFinite(activation) || activation >= expiry) {
		activation = expiry - (isDay ? CETUS_DAY : CETUS_NIGHT);
	}
	if (now < expiry) return { isDay, activation, expiry };
	const fullCycle = CETUS_DAY + CETUS_NIGHT;
	const skipped = Math.floor((now - expiry) / fullCycle);
	if (skipped > 0) {
		activation += skipped * fullCycle;
		expiry += skipped * fullCycle;
	}
	while (now >= expiry) {
		isDay = !isDay;
		activation = expiry;
		expiry += isDay ? CETUS_DAY : CETUS_NIGHT;
	}
	return { isDay, activation, expiry };
}

export function fits(tier: string, relic: Relic) {
	return tier === 'Omnia' ? ['Lith', 'Meso', 'Neo', 'Axi'].includes(relic.tier) : tier === relic.tier;
}

// Buckets are UTC periods. Only finished hours or days are comparable.
export function period(series: Series, days: WindowSize, now: number, offset = 0) {
	const step = days === 1 ? HOUR : DAY;
	const end = Math.floor(now / step) * step - offset * days * DAY;
	const start = end - days * DAY;
	return (days === 1 ? series.hourly : series.daily).filter((p) => p.t >= start && p.t < end);
}
export function summarize(rows: Point[]) {
	const volume = rows.reduce((total, p) => total + p.volume, 0);
	if (!volume) return;
	return {
		volume,
		n: rows.length,
		price: rows.reduce((total, p) => total + p.price * p.volume, 0) / volume,
	};
}
export function delta(value: number, prev: number) {
	return prev > 0 ? (value / prev - 1) * 100 : undefined;
}
// Sparse orders and a single expensive print can dominate an otherwise cheap reward.
export function usable(rows: Point[], price: number) {
	if (rows.length < 2 || rows.reduce((v, p) => v + p.volume, 0) < 5) return false;
	const sorted = rows.map((p) => p.price).sort((a, b) => a - b);
	return price <= Math.max(10, 3 * sorted[Math.floor((sorted.length - 1) / 2)]);
}
export function metrics(entry: Entry<Series>, days: WindowSize, now: number) {
	const rows = period(entry.data, days, now);
	const current = summarize(rows);
	if (!current) return;
	const prev = summarize(period(entry.data, days, now, 1));
	return {
		...current,
		usable: usable(rows, current.price),
		rows,
		at: entry.at,
		stale: now - entry.at > 4 * HOUR,
		change: prev && delta(current.price, prev.price),
		activity: prev && delta(current.volume, prev.volume),
	};
}
export type Prices = Record<string, ReturnType<typeof metrics>>;

// Independent rolls of the same relic. P(max = x) = F(x)^n - F(x-)^n.
// Unpriced rewards contribute zero to the lower bound only.
export function valueOfRelic(
	relic: Relic,
	refinement: number,
	party: number,
	prices: Record<string, { price: number; stale: boolean } | undefined>
) {
	const outcomes = relic.rewards.map((r) => {
		const stat = prices[r.key];
		return {
			p: r.chances[refinement] / 100,
			price: r.bound ? 0 : stat?.stale ? undefined : stat?.price,
		};
	});
	const sum = outcomes.reduce((v, p) => v + p.p, 0);
	if (!Number.isFinite(sum) || Math.abs(sum - 1) > 0.002 || party < 1 || party > 4) return;
	let cdf = 0,
		ev = 0,
		missing = 0;
	for (const { p, price } of outcomes.sort((a, b) => (a.price ?? 0) - (b.price ?? 0))) {
		const next = cdf + p / sum;
		if (price === undefined) missing += p / sum;
		else ev += price * (next ** party - cdf ** party);
		cdf = next;
	}
	return { ev, missing };
}

// Recompute the same rolling estimate for every completed bucket. Leave gaps if
// even one tradable reward has no observation within the corresponding window.
export function farmSeries(
	relic: Relic,
	rank: number,
	party: number,
	minutes: number,
	days: WindowSize,
	end: number,
	closed: Market['closed']
) {
	const points: Point[] = [];
	const step = days === 1 ? HOUR : DAY;
	for (let t = end - days * DAY; t < end; t += step) {
		const prices: Record<string, { price: number; stale: boolean }> = {};
		for (const r of relic.rewards) {
			const entry = closed[r.key];
			if (!entry || r.bound || end - entry.at > 4 * HOUR) continue;
			const rows = period(entry.data, days, t + step);
			const stat = summarize(rows);
			if (stat && usable(rows, stat.price)) prices[r.key] = { price: stat.price, stale: false };
		}
		const v = valueOfRelic(relic, rank, party, prices);
		if (v && !v.missing) points.push({ t, price: (v.ev * 60) / minutes, volume: 0 });
	}
	return points;
}
export function impact(points: Point[], start: number) {
	const day = Math.floor(start / DAY) * DAY;
	// Three full days before arrival, three after departure. Skip both partial Fridays and Sundays.
	const before = summarize(points.filter((p) => p.t >= day - 3 * DAY && p.t < day));
	const after = summarize(points.filter((p) => p.t >= day + 3 * DAY && p.t < day + 6 * DAY));
	if (!before || !after || before.n < 3 || after.n < 3) return;
	return {
		before,
		after,
		price: delta(after.price, before.price),
		volume: delta(after.volume, before.volume),
	};
}
