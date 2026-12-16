import { PGlite } from '@electric-sql/pglite';
import {
	DAY,
	type Entry,
	type Series,
	type Quote,
	type Visit,
	type Market,
	type Item,
} from '../src/utils/tenno.ts';

export const storageKey = (slug: string, item?: Item) =>
	item?.subtype ? slug + '#' + item.subtype : item?.sculpture ? slug + '#empty' : slug;

export async function openStore(path?: string) {
	const db = new PGlite(path);
	await db.exec(`
		CREATE TABLE IF NOT EXISTS cache (
			key text PRIMARY KEY, fetched bigint NOT NULL, payload jsonb NOT NULL
		);
		CREATE TABLE IF NOT EXISTS visits (
			start_ms bigint PRIMARY KEY, fetched bigint NOT NULL, payload jsonb NOT NULL
		);
		CREATE TABLE IF NOT EXISTS prices (
			market text NOT NULL DEFAULT 'pc-crossplay', slug text NOT NULL, rank int NOT NULL,
			source text NOT NULL, bucket bigint NOT NULL, fetched bigint NOT NULL, payload jsonb NOT NULL,
			PRIMARY KEY (market, slug, rank, source, bucket)
		);
	`);
	return {
		db,
		async load<T>(key: string) {
			const { rows } = await db.query<Entry<T>>(
				'SELECT fetched AS at, payload AS data FROM cache WHERE key=$1',
				[key]
			);
			return rows[0] as Entry<T> | undefined;
		},
		async save(key: string, data: unknown, now: number) {
			await db.query(
				`INSERT INTO cache VALUES ($1,$2,$3)
				ON CONFLICT (key) DO UPDATE SET fetched=excluded.fetched,payload=excluded.payload`,
				[key, now, JSON.stringify(data)]
			);
		},
		async saveVisit(visit: Visit, now: number) {
			if (!visit.offers.length) return;
			await db.query(
				`INSERT INTO visits VALUES ($1,$2,$3)
				ON CONFLICT (start_ms) DO UPDATE SET fetched=excluded.fetched,payload=excluded.payload`,
				[visit.start, now, JSON.stringify(visit)]
			);
		},
		async visits(now: number) {
			const { rows } = await db.query<{ payload: Visit }>(
				'SELECT payload FROM visits WHERE start_ms > $1 ORDER BY start_ms DESC',
				[now - 180 * DAY]
			);
			return rows.map((r) => r.payload);
		},
		async savePrice(slug: string, rank: number | undefined, data: Series | Quote, now: number) {
			const [source, bucket] = 'hourly' in data ? ['wfm-v1-closed', 0] : ['wfm-v2-online', data.t];
			await db.query(
				`INSERT INTO prices (slug,rank,source,bucket,fetched,payload) VALUES ($1,$2,$3,$4,$5,$6)
				ON CONFLICT (market,slug,rank,source,bucket) DO UPDATE SET fetched=excluded.fetched,payload=excluded.payload`,
				[slug, rank ?? -1, source, bucket, now, JSON.stringify(data)]
			);
		},
		async market(now: number, ranks: Record<string, { rank?: number } & Partial<Item>>) {
			const keys = new Map(
				Object.entries(ranks).map(([key, info]) => [storageKey(key, info as Item), key])
			);
			const market: Market = { closed: {}, books: {} };
			await db.query('DELETE FROM prices WHERE fetched < $1', [now - 93 * DAY]);
			const { rows } = await db.query<{
				slug: string;
				rank: number;
				fetched: number;
				payload: Series | Quote;
			}>(
				`
				SELECT * FROM prices WHERE market='pc-crossplay' AND (bucket=0 OR bucket>$1) ORDER BY bucket`,
				[now - 31 * DAY]
			);
			for (const { slug: identity, rank, fetched, payload } of rows) {
				const slug = keys.get(identity);
				if (!slug || (ranks[slug].rank ?? -1) !== rank) continue;
				if ('hourly' in payload) market.closed[slug] = { at: fetched, data: payload };
				else (market.books[slug] ??= []).push(payload);
			}
			return market;
		},
	};
}
