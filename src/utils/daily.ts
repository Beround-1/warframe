import { DAY, HOUR, delta, type Item } from './tenno.ts';

export const dailySource = 'https://git.yumeo.dev/Yumeo/wfmarket-prices';
export const dailyFile = '/data/market.json';
// The price is in platinum per unit. lot is the minimum trade quantity.
// A zero on one side means that no comparable order was in the top five.
export type DayPair = [number, number, number?, number?];
export type Board = {
	dates: number[];
	rows: Record<string, (DayPair | null)[]>;
	variants: Record<string, string>;
};
export const versionOf = (item: Item) =>
	[item.rank ?? '', item.subtype ?? '', item.sculpture ? 'empty' : ''].join('|');
export const dayKey = (ms: number) => Math.floor(ms / DAY);
export const recentBoard = (d: Board | undefined, now: number) =>
	!!d?.dates.length && (d.dates.at(-1) ?? 0) <= now && now - (d.dates.at(-1) ?? 0) < 36 * HOUR;

export function boardRow(d: Board | undefined, item: Item | undefined) {
	if (!item?.slug || !d || d.variants[item.slug] !== versionOf(item)) return;
	return d.rows[item.slug];
}
export function mid(values: number[]) {
	if (!values.length) return;
	const sorted = [...values].sort((a, b) => a - b);
	return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
}
export function movement(board: Board, row: (DayPair | null)[], side: 0 | 1 = 0) {
	const now = board.dates.at(-1);
	const current = row.at(-1)?.[side];
	if (!now || !current) return;
	const lot = row.at(-1)?.[side + 2] ?? 1;
	const week = board.dates.flatMap((date, i) => {
		const p = row[i];
		const ago = dayKey(now) - dayKey(date);
		return ago > 0 && ago <= 7 && p?.[side] && (p[side + 2] ?? 1) === lot ? [p[side]] : [];
	});
	const typical = week.length >= 4 ? mid(week) : undefined;
	return {
		current,
		lot,
		typical,
		n: week.length,
		change: typical ? delta(current, typical) : undefined,
	};
}
export function seriesFor(board: Board, row: (DayPair | null)[], days: number) {
	const end = dayKey(board.dates.at(-1) ?? 0);
	const byDay = new Map(board.dates.map((d, i) => [dayKey(d), row[i]]));
	return Array.from({ length: days }, (_, i) => {
		const k = end - days + 1 + i,
			pair = byDay.get(k);
		return {
			t: k * DAY,
			ask: pair?.[0] || undefined,
			bid: pair?.[1] || undefined,
			askUnits: pair?.[2] ?? 1,
			bidUnits: pair?.[3] ?? 1,
		};
	});
}
