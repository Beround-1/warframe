import { versionOf } from './daily.ts';
import { HOUR, DAY, type Catalog, type Market, type Point } from './tenno.ts';

const format = 'tenno-closed-pc-1';
type Row = { slug: string; variant: string; at: number; hourly: Point[]; daily: Point[] };
export type PriceFile = { format: typeof format; rows: Row[] };
const selectPoint = ({ t, price, volume }: Point) => ({ t, price, volume });
export function priceFile(catalog: Catalog, closed: Market['closed']): PriceFile {
	const rows: Row[] = [];
	for (const [slug, entry] of Object.entries(closed)) {
		const item = catalog.items[slug];
		if (item?.slug !== slug) continue;
		rows.push({
			slug,
			variant: versionOf(item),
			at: entry.at,
			hourly: entry.data.hourly.map(selectPoint),
			daily: entry.data.daily.map(selectPoint),
		});
	}
	return { format, rows };
}

export function parsePriceFile(raw: unknown, now: number): PriceFile {
	const input = raw as PriceFile;
	if (
		input?.format !== format ||
		!Array.isArray(input.rows) ||
		!input.rows.length ||
		input.rows.length > 5000
	)
		throw Error('Unknown price file');
	const ids = new Set<string>();
	const rows = input.rows.map((row) => {
		if (
			!row ||
			typeof row.slug !== 'string' ||
			!/^[a-z0-9_]{1,150}$/.test(row.slug) ||
			ids.has(row.slug) ||
			typeof row.variant !== 'string' ||
			row.variant.length > 120 ||
			!Number.isSafeInteger(row.at) ||
			row.at < 1 ||
			row.at > now + 60000
		)
			throw Error('Invalid price entry');
		ids.add(row.slug);
		function points(list: Point[], period: number, limit: number) {
			if (!Array.isArray(list) || list.length > limit) throw Error('Invalid history');
			let last = 0;
			return list.map((p) => {
				if (
					!p ||
					!Number.isSafeInteger(p.t) ||
					p.t % period !== 0 ||
					p.t <= last ||
					p.t > row.at ||
					p.t < row.at - (limit + 2) * period ||
					!Number.isSafeInteger(p.volume) ||
					p.volume <= 0 ||
					p.volume > 10000000 ||
					!Number.isFinite(p.price) ||
					p.price <= 0 ||
					p.price > 10000000
				)
					throw Error('Invalid price series');
				last = p.t;
				return selectPoint(p);
			});
		}
		const hourly = points(row.hourly, HOUR, 50),
			daily = points(row.daily, DAY, 92);
		if (!hourly.length && !daily.length) throw Error('No history');
		return { slug: row.slug, variant: row.variant, at: row.at, hourly, daily };
	});
	return { format, rows };
}

// The file never replaces API state. A fresher reading automatically takes over.
export function mergedPrices(catalog: Catalog | undefined, live: Market['closed'], file?: PriceFile) {
	if (!file || !catalog) return { closed: live, used: 0, latest: 0 };
	const closed = { ...live };
	let used = 0,
		latest = 0;
	for (const row of file.rows) {
		const item = catalog.items[row.slug];
		if (
			!item ||
			item.slug !== row.slug ||
			versionOf(item) !== row.variant ||
			(live[row.slug]?.at ?? 0) >= row.at
		)
			continue;
		closed[row.slug] = { at: row.at, data: { hourly: row.hourly, daily: row.daily } };
		used++;
		latest = Math.max(latest, row.at);
	}
	return { closed, used, latest };
}
