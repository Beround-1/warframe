import {
	DAY,
	HOUR,
	delta,
	usable,
	type Series,
	type Point,
	type Prices,
	type Feed,
	type Method,
	type Quote,
} from './tenno.ts';
import { dayKey, type Board, type DayPair } from './daily.ts';

function quantile(values: number[], fraction: number) {
	const index = (values.length - 1) * fraction;
	const bottom = Math.floor(index);
	return values[bottom] + (values[Math.ceil(index)] - values[bottom]) * (index - bottom);
}
export function outlook(series: Series, now: number) {
	return priceRange(
		series.daily.filter((p) => p.volume >= 3),
		now
	);
}
// Each observation is a single-unit offer, never a synthetic transaction.
export function offerOutlook(board: Board, row: (DayPair | null)[], now: number) {
	const t = board.dates.at(-1);
	if (!t || t > now || dayKey(t) !== dayKey(now)) return;
	const points = board.dates.flatMap((stamp, i) => {
		const pair = row[i];
		if (!pair?.[0] || (pair[2] ?? 1) !== 1 || pair[0] < pair[1]) return [];
		return [{ t: dayKey(stamp) * DAY, price: pair[0] }];
	});
	return priceRange(points, t + DAY);
}
// Rolling, out-of-sample coverage. A missing UTC day is never a one-day return.
function priceRange(points: Pick<Point, 't' | 'price'>[], now: number) {
	const end = Math.floor(now / DAY) * DAY;
	const rows = points
		.filter((p) => p.t < end && p.t >= end - 60 * DAY && p.price > 0)
		.sort((a, b) => a.t - b.t);
	const last = rows.at(-1);
	if (!last || last.t !== end - DAY) return;
	const ratios = rows.flatMap((p, i) =>
		i && p.t - rows[i - 1].t === DAY ? [p.price / rows[i - 1].price] : []
	);
	if (ratios.length < 21) return;
	const window = (i: number) => ratios.slice(Math.max(0, i - 30), i).sort((a, b) => a - b);
	const prior = window(ratios.length);
	const results = ratios.slice(14).map((value, i) => {
		const train = window(i + 14);
		return value >= quantile(train, 0.1) && value <= quantile(train, 0.9);
	});
	const low = last.price * quantile(prior, 0.1),
		high = last.price * quantile(prior, 0.9);
	return {
		price: last.price,
		low,
		high,
		mid: last.price * quantile(prior, 0.5),
		n: prior.length,
		tests: results.length,
		hits: results.filter(Boolean).length,
		down: prior.filter((v) => v < 1).length,
		up: prior.filter((v) => v > 1).length,
		end,
	};
}

export type FarmPrices = Record<string, { price: number; stale: boolean; usable?: boolean } | undefined>;
export function farmBaseline(feed: Feed, prices: Prices, now: number) {
	const trusted: FarmPrices = Object.fromEntries(
		Object.entries(prices).filter(([, p]) => p?.usable && !p.stale)
	);
	const tracked = feed.catalog?.data.tracked ?? [];
	const count = tracked.reduce((n, k) => n + (trusted[k] ? 1 : 0), 0);
	const ref = feed.primes;
	if (!ref || now - ref.at > 6 * HOUR || count >= Math.max(1, tracked.length * 0.35))
		return { farmPrices: trusted, reference: false };
	// Never blend prices from different time windows into one relic estimate.
	const estimates: FarmPrices = {};
	for (const [k, p] of Object.entries(ref.data)) {
		if (p.avg > 0 && p.today + p.previous >= 5) estimates[k] = { price: p.avg, stale: false };
	}
	if (Object.keys(estimates).length <= count) return { farmPrices: trusted, reference: false };
	return { farmPrices: estimates, reference: true };
}

export function methodReturn(method: Method, prices: FarmPrices, minutes: number) {
	if (!Number.isFinite(minutes) || minutes <= 0) return;
	const drops = method.drops
		.map((w) => {
			const count = method.rotation.split(w.rotation).length - 1;
			const stat = prices[w.key];
			const price = stat && !stat.stale && stat.usable !== false ? stat.price : undefined;
			const value = ((price ?? 0) * count * w.chance) / 100;
			return { ...w, count, price, value };
		})
		.sort((a, b) => b.value - a.value);
	const ev = drops.reduce((s, w) => s + w.value, 0),
		covered = drops.filter((w) => w.price != null).length;
	return { drops, ev, rate: (ev * 60) / minutes, covered, total: drops.length };
}

export function quoteDiscount(rows: Point[], book: Quote | undefined, now: number) {
	if (!book?.ask || book.sellers < 5 || now - book.t >= 6 * HOUR || book.ask < (book.bid ?? 0)) return;
	const end = Math.floor(now / DAY) * DAY;
	const week = rows.filter((p) => p.t >= end - 7 * DAY && p.t < end);
	const volume = week.reduce((n, r) => n + r.volume, 0);
	if (week.length < 5 || volume < 30) return;
	const avg = week.reduce((n, r) => n + r.price * r.volume, 0) / volume;
	if (!usable(week, avg)) return;
	return { avg, discount: delta(book.ask, avg)!, volume, ask: book.ask };
}

export type BaroMod = { slug: string; ducats: number; credits: number; price: number };
type Basket = { mods: BaroMod[]; ducats: number; credits: number; value: number };
// 0/1 knapsack. One copy per mod. Equal values favour a cheaper basket.
export function basket(mods: BaroMod[], budget: number) {
	const base: Basket = { mods: [], ducats: 0, credits: 0, value: 0 };
	if (!Number.isSafeInteger(budget) || budget < 1) return base;
	const candidates = new Map<number, Basket>([[0, base]]);
	const used = new Set<string>();
	for (const mod of mods) {
		if (
			used.has(mod.slug) ||
			!Number.isSafeInteger(mod.ducats) ||
			mod.ducats < 1 ||
			mod.ducats > budget ||
			!Number.isSafeInteger(mod.credits) ||
			mod.credits < 0 ||
			!(mod.price > 0) ||
			!Number.isFinite(mod.price)
		)
			continue;
		used.add(mod.slug);
		for (const b of [...candidates.values()]) {
			const ducats = b.ducats + mod.ducats;
			if (ducats > budget) continue;
			const value = b.value + mod.price,
				credits = b.credits + mod.credits;
			const prior = candidates.get(ducats);
			if (!prior || value > prior.value || (value === prior.value && credits < prior.credits))
				candidates.set(ducats, { mods: [...b.mods, mod], ducats, credits, value });
		}
	}
	return [...candidates.values()].sort(
		(a, b) => b.value - a.value || a.ducats - b.ducats || a.credits - b.credits
	)[0];
}
