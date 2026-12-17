import {
	HOUR,
	DAY,
	metrics,
	type Entry,
	type Quote,
	type Series,
	type Point,
	type WindowSize,
} from './tenno.ts';

// Use the same closed UTC buckets and eligibility rules as the market ranking.
export function marketWindows(entry: Entry<Series> | undefined, now: number) {
	if (!entry || now - entry.at > 4 * HOUR || entry.at > now + 60_000) return [];
	return ([1, 7, 30] as const).map((days) => {
		const stat = metrics(entry, days, now);
		return { days, stat: stat?.usable ? stat : undefined };
	});
}

// This is a seller's current offer. Never use it as a closed price or as trade volume.
export function currentOffer(books: Quote[] | undefined, now: number) {
	const last = books?.at(-1);
	if (!last?.ask || last.ask < 0 || last.t > now || now - last.t >= 6 * HOUR) return;
	return { price: last.ask, units: last.askUnits ?? 1, at: last.t };
}

// A single timeline keeps keyboard navigation and the plotted gaps in sync.
export function chartBuckets(rows: Point[], days: WindowSize, end: number) {
	const step = days === 1 ? HOUR : DAY;
	const n = (days * DAY) / step;
	const time = Array.from({ length: n }, (_, i) => end - (n - i) * step);
	const bySlot = new Map(rows.map((p) => [Math.floor(p.t / step) * step, p]));
	return { step, time, data: time.map((t) => bySlot.get(t)) };
}
