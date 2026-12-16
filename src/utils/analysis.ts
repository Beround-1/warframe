import {
	DAY,
	HOUR,
	delta,
	usable,
	impact,
	type Item,
	type PatchNote,
	type Series,
	type Point,
	type Prices,
	type Feed,
	type Method,
	type Quote,
	type Visit,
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
export function outlookDiagnosis(series: Series, now: number) {
	const valid = series.daily.filter((p) => p.volume >= 3);
	const range = priceRange(valid, now);
	if (range) return { range, historyDays: valid.length };
	const end = Math.floor(now / DAY) * DAY;
	const rows = valid
		.filter((p) => p.t < end && p.t >= end - 60 * DAY && p.price > 0)
		.sort((a, b) => a.t - b.t);
	const last = rows.at(-1);
	const pairs = rows.filter((p, i) => i && p.t - rows[i - 1].t === DAY).length;
	const reason = !rows.length
		? 'Нет завершённых суток с объёмом от 3 ед. за последние 60 дней.'
		: !last || last.t !== end - DAY
			? 'Нет вчерашних полных суток с объёмом от 3 ед.'
			: `Недостаточно пар соседних дней: ${pairs} из 21.`;
	return { range: undefined, reason, historyDays: rows.length, pairs, lastPoint: last };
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
	const pairs = rows.flatMap((p, i) =>
		i && p.t - rows[i - 1].t === DAY
			? [{ ratio: p.price / rows[i - 1].price, prev: rows[i - 1].price, actual: p.price }]
			: []
	);
	if (pairs.length < 21) return;
	const ratios = pairs.map((x) => x.ratio);
	const window = (i: number) => ratios.slice(Math.max(0, i - 30), i).sort((a, b) => a - b);
	const prior = window(ratios.length);
	let modelAbs = 0,
		naiveAbs = 0,
		modelPct = 0,
		naivePct = 0;
	const results = pairs.slice(14).map((pair, i) => {
		const train = window(i + 14);
		const midPred = pair.prev * quantile(train, 0.5);
		modelAbs += Math.abs(midPred - pair.actual);
		naiveAbs += Math.abs(pair.prev - pair.actual);
		modelPct += Math.abs(midPred - pair.actual) / pair.actual;
		naivePct += Math.abs(pair.prev - pair.actual) / pair.actual;
		return pair.ratio >= quantile(train, 0.1) && pair.ratio <= quantile(train, 0.9);
	});
	const tests = results.length;
	const low = last.price * quantile(prior, 0.1),
		high = last.price * quantile(prior, 0.9);
	return {
		price: last.price,
		low,
		high,
		mid: last.price * quantile(prior, 0.5),
		n: prior.length,
		tests,
		hits: results.filter(Boolean).length,
		down: prior.filter((v) => v < 1).length,
		up: prior.filter((v) => v > 1).length,
		modelMae: tests ? modelAbs / tests : 0,
		naiveMae: tests ? naiveAbs / tests : 0,
		modelMape: tests ? (modelPct / tests) * 100 : 0,
		naiveMape: tests ? (naivePct / tests) * 100 : 0,
		end,
	};
}

export function baroRevisitScenario(
	points: Point[],
	visits: Visit[],
	currentPrice?: number
) {
	const history = visits.map((v) => ({ visit: v, effect: impact(points, v.start) }));
	const comparable = history.flatMap((h) => (h.effect ? [h.effect] : []));
	if (comparable.length < 2) {
		return {
			comparable: comparable.length,
			totalVisits: visits.length,
			history,
			refusalReason:
				comparable.length === 0
					? 'Нет визитов с 3 полными днями до и 3 днями после по UTC.'
					: `Слишком мало сопоставимых визитов: ${comparable.length} из мин. 2.`,
		};
	}
	const priceChanges = comparable
		.map((e) => e.price)
		.filter((x): x is number => x !== undefined)
		.sort((a, b) => a - b);
	const volumeChanges = comparable
		.map((e) => e.volume)
		.filter((x): x is number => x !== undefined)
		.sort((a, b) => a - b);
	const pLow = quantile(priceChanges, 0.1),
		pMid = quantile(priceChanges, 0.5),
		pHigh = quantile(priceChanges, 0.9);
	const vLow = volumeChanges.length ? quantile(volumeChanges, 0.1) : undefined,
		vMid = volumeChanges.length ? quantile(volumeChanges, 0.5) : undefined,
		vHigh = volumeChanges.length ? quantile(volumeChanges, 0.9) : undefined;
	return {
		comparable: comparable.length,
		totalVisits: visits.length,
		history,
		priceDelta: { min: priceChanges[0], low: pLow, mid: pMid, high: pHigh, max: priceChanges.at(-1)! },
		volumeDelta:
			vMid != null
				? { min: volumeChanges[0], low: vLow!, mid: vMid, high: vHigh!, max: volumeChanges.at(-1)! }
				: undefined,
		projected:
			currentPrice && currentPrice > 0
				? {
						low: currentPrice * (1 + pLow / 100),
						mid: currentPrice * (1 + pMid / 100),
						high: currentPrice * (1 + pHigh / 100),
					}
				: undefined,
	};
}

const patchTopics: [string, RegExp][] = [
	['Мэг', /\bMag\b|Мэг/i],
	['Вольт', /\bVolt\b|Вольт/i],
	['Экскалибур', /\bExcalibur\b|Экскалибур/i],
	['Вуконг', /\bWukong\b|Вуконг/i],
	['Титания', /\bTitania\b|Титания/i],
	['Висп', /\bWisp\b|Висп/i],
	['Гаусс', /\bGauss\b|Гаусс/i],
	['Ревенант', /\bRevenant\b|Ревенант/i],
	['Некрос', /\bNekros\b|Некрос/i],
	['Хора', /\bKhora\b|Кора|Хора/i],
];
export function itemPatchNotes(
	item: Item | undefined,
	notes: PatchNote[] | undefined,
	isBaro = false
) {
	if (!item || !notes?.length) return [];
	const text = item.name + ' ' + item.ru;
	const matchedTopics = new Set(
		patchTopics.filter(([, re]) => re.test(text)).map(([topic]) => topic)
	);
	if (isBaro) matchedTopics.add('Баро');
	if (item.group === 'relic') matchedTopics.add('Реликвии');
	if (!matchedTopics.size) return [];
	return notes.filter((n) => n.topics.some((t) => matchedTopics.has(t)));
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
