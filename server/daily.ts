import { DAY, HOUR, type Catalog, type Item } from '../src/utils/tenno.ts';
import { type Board, type DayPair, dayKey, dailySource, versionOf } from '../src/utils/daily.ts';

type Side = {
	type: string;
	platinum: number;
	rank?: number;
	subtype?: string;
	cyanStars?: number;
	amberStars?: number;
	perTrade?: number;
};
type Archive = {
	generatedAt: string;
	items: { slug: string; topOrders?: { buy: Side[]; sell: Side[] } }[];
};
export const emptyBoard = (): Board => ({ dates: [], rows: {}, variants: {} });
export const dailyURL = dailySource + '/raw/branch/main/data/warframe-market-prices.json';
export function needsDay(board: Board | undefined, now: number) {
	const day = dayKey(now - 3 * HOUR);
	return !board?.dates.length || dayKey(board.dates.at(-1)!) < day;
}
function first(orders: Side[], type: string, item: Item) {
	const sign = type === 'buy' ? -1 : 1;
	return orders
		.slice(0, 5)
		.filter(
			(o) =>
				o.type === type &&
				o.rank === item.rank &&
				(!item.subtype || o.subtype === item.subtype) &&
				(!item.sculpture || (o.cyanStars === 0 && o.amberStars === 0)) &&
				Number.isSafeInteger(o.platinum) &&
				o.platinum > 0 &&
				Number.isSafeInteger(o.perTrade ?? 1) &&
				(o.perTrade ?? 1) > 0
		)
		.sort((a, b) => sign * (a.platinum - b.platinum) || (a.perTrade ?? 1) - (b.perTrade ?? 1))[0];
}
export function dayOrders(raw: Archive, c: Catalog, now: number) {
	const at = Date.parse(raw.generatedAt);
	if (!Number.isFinite(at) || at > now || at < now - 32 * DAY || !Array.isArray(raw.items))
		throw Error('Bad archive date or format');
	const rows: Record<string, DayPair> = {};
	for (const { slug, topOrders: top } of raw.items) {
		const item = c.items[slug];
		if (!item || !top || !/^[a-z0-9_]+$/.test(slug) || slug !== item.slug) continue;
		const sell = first(top.sell, 'sell', item),
			buy = first(top.buy, 'buy', item);
		if (!sell && !buy) continue;
		const p: DayPair = [sell?.platinum ?? 0, buy?.platinum ?? 0];
		if ((sell?.perTrade ?? 1) > 1 || (buy?.perTrade ?? 1) > 1)
			p.push(sell?.perTrade ?? 1, buy?.perTrade ?? 1);
		rows[slug] = p;
	}
	return { at, rows };
}
export function mergeDay(board: Board, raw: Archive, c: Catalog, now: number): Board {
	const { at, rows } = dayOrders(raw, c, now);
	if (Object.keys(rows).length < Math.max(1, Object.values(c.items).filter((i) => i.slug).length * 0.55))
		throw Error('Incomplete daily snapshot');
	if (at <= (board.dates.at(-1) ?? 0)) return board;
	const keep = board.dates.flatMap((t, i) =>
		dayKey(t) < dayKey(at) && dayKey(t) > dayKey(at) - 30 ? [i] : []
	);
	const next = emptyBoard();
	next.dates = [...keep.map((i) => board.dates[i]), at];
	for (const [slug, item] of Object.entries(c.items)) {
		if (item.slug !== slug) continue;
		const id = versionOf(item);
		const old = board.variants[slug] === id ? board.rows[slug] : undefined;
		if (!old && !rows[slug]) continue;
		const data = [...keep.map((i) => old?.[i] ?? null), rows[slug] ?? null];
		if (!data.some(Boolean)) continue;
		next.rows[slug] = data;
		next.variants[slug] = id;
	}
	return next;
}
export async function downloadDaily(d: Board, c: Catalog) {
	const response = await fetch(dailyURL, {
		signal: AbortSignal.timeout(22_000),
		headers: { 'User-Agent': 'TennoOS/0.3 (+https://github.com/Beround-1/warframe)' },
	});
	if (!response.ok) throw Error('Daily source HTTP ' + response.status);
	const raw = await response.text();
	if (raw.length > 20_000_000) throw Error('Unexpected daily size');
	return mergeDay(d, JSON.parse(raw), c, Date.now());
}
