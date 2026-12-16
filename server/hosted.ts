import {
	readWorld,
	readCatalog,
	readClosed,
	readBook,
	readVisits,
	demandOrder,
	expandTracking,
} from './sources.ts';
import { supplement } from './void.ts';
import { communitySeed, getCommunity } from './builds.ts';
import {
	communityUrls,
	readRivens,
	readPrimes,
	readNotes,
	samplePrimes,
	primeSeries,
	type PrimeLog,
} from './community.ts';
import { marketPause } from './limits.ts';
import { downloadDaily, emptyBoard, needsDay } from './daily.ts';
import { type Board, dailyFile } from '../src/utils/daily.ts';
import { type Feed, type Detail, type Item, DAY, HOUR, comparisonSummary } from '../src/utils/tenno.ts';

// Sites supplies the static Astro client and an owner-private R2 cache. The local
// collector and the hosted reader share parsers but never credentials or user data.
declare const SNAPSHOT: string;
declare const BUILD_AT: number;
function problemCode(err: unknown) {
	if (err instanceof Error) {
		if (/^Source HTTP \d+$/.test(err.message)) return err.message;
		if (err.message === 'Rate limited') return 'cooldown';
		if (err.name === 'TimeoutError') return 'timeout';
		if (err.name === 'SyntaxError') return 'invalid response';
	}
	return 'unavailable';
}
type BlobRecord = { json<T>(): Promise<T>; etag: string };
type Bucket = {
	get(k: string): Promise<BlobRecord | null>;
	put(
		k: string,
		data: string,
		opts?: { onlyIf: { etagMatches?: string; etagDoesNotMatch?: string } }
	): Promise<unknown>;
};
type Bindings = { BUCKET: Bucket; ASSETS?: { fetch: (r: Request) => Promise<Response> } };
type Context = { waitUntil(work: Promise<unknown>): void };
const api = 'https://api.warframe.market';
const key = 'latest-v3';
const headers = {
	'User-Agent': 'TennoOS/0.2 (+https://github.com/Beround-1/warframe)',
	Platform: 'pc',
	Crossplay: 'true',
	Language: 'ru',
};
const delay = (t: number) => new Promise<void>((r) => setTimeout(r, t));
let next = 0;
let pausedUntil = 0;
let pausedReason = '';
async function get(url: string) {
	const market = url.startsWith(api + '/');
	if (market) {
		if (pausedUntil > Date.now() || next > Date.now() + 3500) throw Error('Rate limited');
		const when = Math.max(Date.now(), next);
		next = when + 800;
		if (when > Date.now()) await delay(when - Date.now());
		if (pausedUntil > Date.now()) throw Error('Rate limited');
	}
	const r = await fetch(url, {
		headers: market ? headers : { 'User-Agent': headers['User-Agent'] },
		signal: AbortSignal.timeout(6500),
	});
	if (!r.ok) {
		if (market && (r.status === 429 || r.status === 403)) {
			pausedUntil = Math.max(
				pausedUntil,
				marketPause(r.status, r.headers.get('Retry-After'), Date.now())
			);
			pausedReason = 'Source HTTP ' + r.status;
		}
		throw Error('Source HTTP ' + r.status);
	}
	return r.text();
}
const json = async (url: string) => JSON.parse(await get(url));
async function seed(): Promise<Feed> {
	const bytes = Uint8Array.from(atob(SNAPSHOT), (c) => c.charCodeAt(0));
	const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
	return new Response(stream).json();
}
async function detail(item: Item, prior: Detail, now: number) {
	const slug = item.slug!;
	let { closed, books } = prior;
	let problem = false;
	let reason: string | undefined;
	if (!closed || now - closed.at > 2 * HOUR) {
		try {
			const data = readClosed(await json(api + '/v1/items/' + slug + '/statistics'), item.rank, item);
			closed = { data, at: now };
		} catch (error) {
			problem = !(error instanceof Error && error.message === 'Empty history for this rank');
			if (problem) reason = 'history ' + problemCode(error);
		}
	}
	if (!books.length || now - books.at(-1)!.t > 4 * HOUR) {
		try {
			const snap = readBook(await json(api + '/v2/orders/item/' + slug), now, item.rank, item);
			books = [...books.filter((b) => b.t > now - 31 * DAY && b.t !== snap.t), snap].sort(
				(a, b) => a.t - b.t
			);
		} catch (error) {
			reason = reason ?? 'quotes ' + problemCode(error);
			problem = true;
		}
	}
	return { closed, books, problem, reason };
}
type State = Feed & {
	primeLog?: PrimeLog;
	lastBatch?: number;
	checked?: Record<string, number>;
	coolDown?: number;
	lastWorld?: number;
	lastCommunity?: number;
	marketInfo?: string;
	baseline?: number;
};
function recordPause(f: State) {
	if (pausedUntil <= Date.now()) return;
	f.coolDown = Math.max(f.coolDown ?? 0, pausedUntil);
	f.marketInfo = pausedReason;
	if (!f.issues.includes('market')) f.issues.push('market');
}
async function persist(bucket: Bucket, state: State, record: BlobRecord | null) {
	const onlyIf = record ? { etagMatches: record.etag } : { etagDoesNotMatch: '*' };
	return bucket.put(key, JSON.stringify(state), { onlyIf });
}
async function refresh(f: State, b: Bucket, record: BlobRecord | null) {
	const now = Date.now(),
		issues = new Set(f.issues);
	async function run(name: string, work: () => Promise<void>) {
		try {
			await work();
			issues.delete(name);
		} catch {
			issues.add(name);
		}
	}
	if (now - Math.max(f.lastCommunity ?? 0, f.communityBuilds?.at ?? 0) > DAY) {
		f.lastCommunity = now;
		await run('community', async () => {
			f.communityBuilds = await getCommunity();
		});
	}
	if (!f.visits || now - f.visits.at > 6 * HOUR)
		await run('archive', async () => {
			const rows = readVisits(await get('https://wiki.warframe.com/w/Module:Baro/data?action=raw'), now);
			const all = new Map(rows.map((r) => [r.start, r]));
			for (const v of f.visits?.data ?? [])
				if (v.start > now - 180 * DAY && (v.location || !all.has(v.start))) all.set(v.start, v);
			f.visits = { at: now, data: [...all.values()].sort((a, b) => b.start - a.start) };
		});
	if (!f.notes || now - f.notes.at > 2 * HOUR)
		await run('notes', async () => {
			f.notes = { data: await readNotes(get, f.notes?.data), at: now };
		});
	if (!f.rivens || now - f.rivens.at > 12 * HOUR)
		await run('rivens', async () => {
			f.rivens = { data: readRivens(await get(communityUrls.rivens)), at: now };
		});
	if (!f.primes || now - f.primes.at > 2 * HOUR)
		await run('primes', async () => {
			f.primes = { data: readPrimes(await get(communityUrls.primes), f.catalog!.data), at: now };
			f.primeLog = samplePrimes(f.primeLog ?? [], f.primes);
		});
	if ((f.coolDown ?? 0) < now && (!f.catalog || now - f.catalog.at > 12 * HOUR))
		await run('catalog', async () => {
			const drops = 'https://drops.warframestat.us/data/';
			const [r, m, i] = await Promise.all([
				json(drops + 'relics.json'),
				json(drops + 'missionRewards.json'),
				json(api + '/v2/items'),
			]);
			const demand = demandOrder(f.primes?.data);
			const data = readCatalog(
				r.relics,
				m.missionRewards,
				i.data,
				f.visits?.data.flatMap((v) => v.offers) ?? [],
				demand
			);
			if (!data.tracked.length) throw Error('No tracked items');
			for (const slug of new Set([...Object.keys(f.market.books), ...Object.keys(f.market.closed)])) {
				const old = f.catalog?.data.items[slug],
					fresh = data.items[slug];
				if (!fresh || old?.rank !== fresh.rank || old?.subtype !== fresh.subtype) {
					delete f.market.books[slug];
					delete f.market.closed[slug];
					delete f.checked?.[slug];
				}
			}
			f.catalog = { at: now, data };
		});
	const checked = (f.checked ??= {}),
		market = f.market;
	const last = (slug: string) =>
		Math.max(
			checked[slug] ?? 0,
			Math.min(market.closed[slug]?.at ?? 0, (market.books[slug]?.at(-1)?.t ?? 0) + 2 * HOUR)
		);
	const queue = f
		.catalog!.data.tracked.filter((k) => now - last(k) > 2 * HOUR)
		.sort((a, b) => last(a) - last(b));
	let error = false;
	for (const slug of queue.slice(0, 10)) {
		if (
			Date.now() - now > 17500 ||
			next > Date.now() + 3500 ||
			Math.max(f.coolDown ?? 0, pausedUntil) > now
		)
			break;
		const r = await detail(
			f.catalog!.data.items[slug],
			{ closed: market.closed[slug], books: market.books[slug] ?? [] },
			now
		);
		if (r.closed) market.closed[slug] = r.closed;
		if (r.books.length) market.books[slug] = r.books;
		if (r.problem) {
			error = true;
			f.marketInfo = r.reason;
		}
		checked[slug] = r.problem ? now - 90 * 60_000 : now;
	}
	if (error || next > Date.now() + 3500) issues.add('market');
	else if ((f.coolDown ?? 0) <= now) {
		issues.delete('market');
		delete f.marketInfo;
	}
	f.issues = [...issues];
	recordPause(f);
	f.lastBatch = now;
	await persist(b, f, record);
}
async function serveBoard(req: Request, env: Bindings, ctx: Context) {
	const id = 'daily-board-v1';
	const record = await env.BUCKET.get(id).catch(() => null);
	const stored = await record?.json<{ board: Board; checked: number; build: number }>();
	let board = stored?.board ?? emptyBoard();
	if (env.ASSETS && stored?.build !== BUILD_AT) {
		const seedURL = new URL(dailyFile, req.url);
		const res = await env.ASSETS.fetch(new Request(seedURL));
		if (res.ok && res.headers.get('Content-Type')?.includes('json')) {
			const saved = (await res.json()) as Board;
			if ((saved.dates.at(-1) ?? 0) >= (board.dates.at(-1) ?? 0)) board = saved;
		}
	}
	const now = Date.now(),
		refresh = needsDay(board, now) && now - (stored?.checked ?? 0) > HOUR;
	if (refresh || stored?.build !== BUILD_AT) {
		ctx.waitUntil(
			(async () => {
				let latest = board;
				if (refresh) {
					try {
						const cache = await env.BUCKET.get(key);
						const f = cache ? await cache.json<Feed>() : await seed();
						if (f.catalog) latest = await downloadDaily(board, f.catalog.data);
					} catch {
						/* Keep last complete snapshot. Readers show its own timestamp. */
					}
				}
				await env.BUCKET.put(id, JSON.stringify({ board: latest, checked: now, build: BUILD_AT }), {
					onlyIf: record ? { etagMatches: record.etag } : { etagDoesNotMatch: '*' },
				});
			})()
		);
	}
	return Response.json(board, { headers: { 'Cache-Control': 'private, max-age=120' } });
}
export default {
	async fetch(req: Request, env: Bindings, ctx: Context) {
		const url = new URL(req.url);
		if (!url.pathname.startsWith('/api/tenno')) {
			if (!env.ASSETS) return new Response('Asset not available', { status: 404 });
			if (url.pathname.endsWith('/')) url.pathname += 'index.html';
			return env.ASSETS.fetch(new Request(url, req));
		}
		if (req.method !== 'GET') return new Response(null, { status: 405 });
		if (url.pathname === '/api/tenno/board') return serveBoard(req, env, ctx);
		const bucket = env.BUCKET;
		// If storage cannot confirm the last pause, only serve the bundled history.
		let cacheAvailable = true;
		const record = await bucket.get(key).catch(() => {
			cacheAvailable = false;
			return null;
		});
		const f: State = record ? await record.json<State>() : await seed();
		if (!cacheAvailable) f.issues.push('storage');
		// A newer preview export can fill gaps without rolling the feed back.
		if ((f.baseline ?? 0) < BUILD_AT) {
			const fresh = record ? await seed() : f;
			if ((fresh.primes?.at ?? 0) > (f.primes?.at ?? 0)) f.primes = fresh.primes;
			if ((fresh.world?.data.stamp ?? 0) > (f.world?.data.stamp ?? 0)) f.world = fresh.world;
			if ((fresh.direct?.stamp ?? 0) > (f.direct?.stamp ?? 0)) f.direct = fresh.direct;
			if ((fresh.notes?.at ?? 0) > (f.notes?.at ?? 0)) f.notes = fresh.notes;
			if ((fresh.rivens?.at ?? 0) > (f.rivens?.at ?? 0)) f.rivens = fresh.rivens;
			if (f.primes) f.primeLog = samplePrimes(f.primeLog ?? [], f.primes);
			// Older deployments only stored the short rate-limit delay on 403.
			if (f.marketInfo?.endsWith('HTTP 403') && f.lastBatch && !f.coolDown)
				f.coolDown = Math.max(f.coolDown ?? 0, f.lastBatch + DAY);
			for (const [slug, entry] of Object.entries(fresh.market.closed)) {
				if ((f.market.closed[slug]?.at ?? 0) < entry.at) f.market.closed[slug] = entry;
			}
			for (const [slug, rows] of Object.entries(fresh.market.books)) {
				if ((f.market.books[slug]?.at(-1)?.t ?? 0) < (rows.at(-1)?.t ?? 0)) f.market.books[slug] = rows;
			}
			if ((fresh.catalog?.at ?? 0) > (f.catalog?.at ?? 0)) f.catalog = fresh.catalog;
			f.baseline = BUILD_AT;
			f.lastBatch = 0;
		}
		f.preview = true;
		if (f.catalog && f.primes && f.catalog.data.tracked.length < 750)
			f.catalog.data = expandTracking(f.catalog.data, demandOrder(f.primes.data));
		if (!f.communityBuilds || f.communityBuilds.at < communitySeed.at) f.communityBuilds = communitySeed;
		const now = Date.now();
		recordPause(f);
		const itemPath = url.pathname.match(/^\/api\/tenno\/items\/([a-z0-9_]{1,150})$/);
		if (itemPath) {
			const slug = itemPath[1],
				item = f.catalog?.data.items[slug];
			if (!item || item.slug !== slug) return new Response(null, { status: 404 });
			const cacheKey = 'details/' + slug + '-' + (item.rank ?? '') + '-' + (item.subtype ?? '');
			const cache = cacheAvailable ? await bucket.get(cacheKey).catch(() => null) : null;
			const prev = await cache?.json<Detail & { at: number }>();
			const prior = {
				closed:
					(prev?.closed?.at ?? 0) > (f.market.closed[slug]?.at ?? 0)
						? prev?.closed
						: f.market.closed[slug],
				books:
					(prev?.books.at(-1)?.t ?? 0) > (f.market.books[slug]?.at(-1)?.t ?? 0)
						? prev!.books
						: (f.market.books[slug] ?? []),
			};
			const primeHistory = primeSeries(f.primeLog ?? [], slug);
			if (!cacheAvailable || (prev && now - prev.at < 2 * HOUR) || (f.coolDown ?? 0) > now)
				return Response.json({ ...prior, primeHistory });
			const result = await detail(item, prior, now);
			if (!result.problem) await bucket.put(cacheKey, JSON.stringify({ ...result, at: now }));
			if (pausedUntil > Date.now()) {
				recordPause(f);
				await persist(bucket, f, record);
			}
			return Response.json({ ...result, primeHistory });
		}
		if (url.pathname === '/api/tenno/status')
			return Response.json({
				version: 'ev-1',
				world: f.world?.at,
				tracking: f.catalog?.data.tracked.length,
				summary: comparisonSummary(f, now),
				communityAt: f.communityBuilds?.at,
				communityCount: f.communityBuilds?.data.length,
				marketInfo: f.marketInfo,
				marketRetryAt: (f.coolDown ?? 0) > now ? f.coolDown : undefined,
				updated: f.lastBatch,
				issues: f.issues,
			});
		if (url.pathname !== '/api/tenno') return new Response(null, { status: 404 });
		if (now - (f.lastWorld ?? f.world?.at ?? 0) > 90000) {
			f.lastWorld = now;
			try {
				const world = readWorld(await json('https://api.warframestat.us/pc'));
				if (world.stamp < (f.world?.data.stamp ?? 0)) throw Error('World time');
				f.world = { data: world, at: now };
				if (world.trader.offers.length && f.visits)
					f.visits.data = [world.trader, ...f.visits.data.filter((v) => v.start !== world.trader.start)];
				f.issues = f.issues.filter((s) => s !== 'world');
			} catch {
				if (!f.issues.includes('world')) f.issues.push('world');
			}
			try {
				await supplement(f, json);
				f.issues = f.issues.filter((s) => s !== 'fissures');
			} catch {
				if (!f.issues.includes('fissures')) f.issues.push('fissures');
			}
		}
		const {
			lastBatch,
			checked,
			coolDown,
			lastWorld,
			lastCommunity,
			marketInfo,
			baseline,
			primeLog,
			...publicFeed
		} = f;
		if (coolDown && coolDown > now) publicFeed.marketRetryAt = coolDown;
		else delete publicFeed.marketRetryAt;
		const response = Response.json(publicFeed, { headers: { 'Cache-Control': 'private, max-age=15' } });
		if (cacheAvailable) {
			if (!record || now - (lastBatch ?? 0) > 45000) ctx.waitUntil(refresh(f, bucket, record));
			else if (lastWorld === now) ctx.waitUntil(persist(bucket, f, record));
		}
		return response;
	},
};
