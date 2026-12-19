import { mergeHistory, type Depth, type ProData } from '../src/utils/pro.ts';
import { type Point, type Series } from '../src/utils/tenno.ts';
import { setTimeout as wait } from 'node:timers/promises';
import { existsSync } from 'node:fs';
import { writeFile, rename, mkdir, readdir, unlink, readFile } from 'node:fs/promises';
import { emptyBoard, downloadDaily, needsDay } from './daily.ts';
import type { Board } from '../src/utils/daily.ts';
import { DAY, HOUR, type Catalog, type Feed, type Visit, type World } from '../src/utils/tenno.ts';
import {
	readCatalog,
	readWorld,
	readVisits,
	readClosed,
	readDepth,
	readBook,
	demandOrder,
	expandTracking,
} from './sources.ts';
import { openStore, storageKey } from './store.ts';
import { marketGate, type Pause } from './market-gate.ts';
import { mirrorBackup } from './snapshots.ts';
import { supplement } from './void.ts';
import { communitySeed, getCommunity } from './builds.ts';
import {
	communityUrls,
	readPrimes,
	readRivens,
	readNotes,
	samplePrimes,
	primeSeries,
	type PrimeLog,
} from './community.ts';

const marketUrl = 'https://api.warframe.market';
const dropsUrl = 'https://drops.warframestat.us/data/';
function client(gate: ReturnType<typeof marketGate>) {
	async function request(url: string, language = 'en') {
		const market = url.startsWith(marketUrl + '/');
		for (let attempt = 0; ; attempt++) {
			if (market) await gate.reserve();
			try {
				const response = await fetch(url, {
					signal: AbortSignal.timeout(18_000),
					headers: {
						'User-Agent': 'TennoOS/0.1 (+https://github.com/Beround-1/warframe)',
						Accept: 'application/json',
						...(market ? { Platform: 'pc', Crossplay: 'true', Language: language } : {}),
					},
				});
				if (response.ok) return await response.text();
				if (response.status === 429 || response.status === 403) {
					if (market) await gate.block(response.status, response.headers.get('Retry-After'));
					throw Error('Access limited');
				}
				throw Error('HTTP ' + response.status);
			} catch (e) {
				if (attempt >= 2 || (e instanceof Error && /HTTP 4|Access limited/.test(e.message))) throw e;
				await wait(1500 * 3 ** attempt);
			}
		}
	}
	const json = async (url: string, lang?: string) => JSON.parse(await request(url, lang));
	return { request, json };
}

export async function worker(dir: string) {
	await mkdir(dir, { recursive: true });
	const store = await openStore(
		process.env.TENNO_DB || (existsSync(dir + '/postgres-v3') ? dir + '/postgres-v3' : dir + '/postgres')
	);
	const feed: Feed = {
		communityBuilds: await store.load('community-ranks'),
		boardApi: true,
		world: await store.load<World>('world'),
		catalog: (await store.load<Catalog>('catalog-v3')) ?? (await store.load<Catalog>('catalog-v2')),
		notes: await store.load('notes'),
		primes: await store.load('primes'),
		rivens: await store.load('rivens'),
		visits: await store.load<Visit[]>('archive'),
		issues: [],
		market: { closed: {}, books: {} },
	};
	let revision = 0;
	const gate = marketGate((await store.load<Pause>('market-pause'))?.data, async (pause) => {
		feed.marketRetryAt = pause.until;
		revision++;
		await store.save('market-pause', pause, Date.now());
	});
	feed.marketRetryAt = gate.current()?.until;
	const { request, json } = client(gate);
	if (feed.catalog && feed.primes)
		feed.catalog.data = expandTracking(feed.catalog.data, demandOrder(feed.primes.data));
	feed.market = await store.market(Date.now(), feed.catalog?.data.items ?? {});
	if (!feed.communityBuilds || feed.communityBuilds.at < communitySeed.at)
		feed.communityBuilds = communitySeed;
	let nextCommunity =
		Math.max(feed.communityBuilds.at, (await store.load('community-attempt'))?.at ?? 0) + DAY;
	const boardFile = dir + '/daily-board.json';
	let board: Board = existsSync(boardFile) ? JSON.parse(await readFile(boardFile, 'utf8')) : emptyBoard();
	let checkBoard = 0;
	let primeLog = (await store.load<PrimeLog>('prime-log'))?.data ?? [];
	if (feed.primes) primeLog = samplePrimes(primeLog, feed.primes);
	const issues = new Set<string>();
	const failures = new Map<string, number>();
	const emptyHistory = new Map<string, number>();
	let stopped = false;
	const timers = new Set<ReturnType<typeof setTimeout>>();
	function schedule(task: () => Promise<void>, ms: number) {
		if (stopped) return;
		const timer = setTimeout(() => {
			timers.delete(timer);
			void task();
		}, ms);
		timers.add(timer);
	}
	async function run(key: string, work: () => Promise<void>) {
		if (stopped) return;
		if ((failures.get(key) ?? 0) > Date.now()) return;
		try {
			await work();
			issues.delete(key);
			failures.delete(key);
		} catch (err) {
			issues.add(key);
			failures.set(
				key,
				Date.now() + (key === 'world' ? 30_000 : key.startsWith('market') ? HOUR : 5 * 60_000)
			);
			console.warn(key, err instanceof Error ? err.message : 'Failed');
		}
		feed.issues = [...new Set([...issues].map((s) => s.split('/')[0]))];
		revision++;
	}
	async function world() {
		await run('world', async () => {
			const data = readWorld(await json('https://api.warframestat.us/pc'));
			const at = Date.now();
			if (feed.world && data.stamp < feed.world.data.stamp) throw Error('World time moved backwards');
			await store.save('world', data, at);
			await store.saveVisit(data.trader, at);
			feed.world = { data, at };
		});
		await run('fissures', () => supplement(feed, json));
		feed.marketRetryAt = gate.current()?.until;
		schedule(world, 90_000);
	}
	async function community() {
		const now = Date.now();
		if (now >= nextCommunity) {
			nextCommunity = now + DAY;
			await run('community', async () => {
				await store.save('community-attempt', true, now);
				const current = await getCommunity();
				await store.save('community-ranks', current.data, current.at);
				feed.communityBuilds = current;
			});
		}
		const catalog = feed.catalog?.data;
		if (catalog?.tracked.length && checkBoard <= now && needsDay(board, now)) {
			checkBoard = now + HOUR;
			await run('daily', async () => {
				const next = await downloadDaily(board, catalog);
				if (next === board) return;
				await writeFile(boardFile + '.tmp', JSON.stringify(next));
				await rename(boardFile + '.tmp', boardFile);
				board = next;
			});
		}
		if (!feed.notes || now - feed.notes.at > 2 * HOUR)
			await run('notes', async () => {
				const data = await readNotes(request, feed.notes?.data);
				await store.save('notes', data, now);
				feed.notes = { data, at: now };
			});
		if (!feed.rivens || now - feed.rivens.at > 12 * HOUR)
			await run('rivens', async () => {
				const data = readRivens(await request(communityUrls.rivens));
				await store.save('rivens', data, now);
				feed.rivens = { data, at: now };
			});
		const c = feed.catalog?.data;
		if (c?.methods && (!feed.primes || now - feed.primes.at > 2 * HOUR))
			await run('primes', async () => {
				const data = readPrimes(await request(communityUrls.primes), c);
				const log = samplePrimes(primeLog, { data, at: now });
				await store.save('prime-log', log, now);
				await store.save('primes', data, now);
				primeLog = log;
				feed.primes = { data, at: now };
				if (feed.catalog) feed.catalog.data = expandTracking(feed.catalog.data, demandOrder(data));
			});
	}
	const depth = new Map<string, Depth>();
	const historyKey = (id: string, rank?: number) => 'wfm-bars:' + id + ':' + (rank ?? -1);
	function cacheBook(id: string, value: Depth) {
		if (depth.size >= 180) depth.delete(depth.keys().next().value!);
		depth.set(id, value);
	}
	const pending = new Map<string, Promise<void>>();
	async function syncItem(slug: string, pro = false) {
		if (gate.current() || stopped) return;
		const item = feed.catalog?.data.items[slug];
		if (!item?.slug || item.slug !== slug) return;
		const { rank } = item,
			identity = storageKey(slug, item);
		const { closed, books } = feed.market;
		const key = historyKey(identity, rank);
		const archived = pro ? await store.load<Series>(key) : undefined;
		if (
			(!closed[slug] || Date.now() - closed[slug].at > 2 * HOUR || (pro && !archived)) &&
			(emptyHistory.get(identity) ?? 0) <= Date.now()
		)
			await run('market/' + slug, async () => {
				const raw = await json(marketUrl + '/v1/items/' + slug + '/statistics');
				try {
					const full = readClosed(raw, rank, item);
					const old = archived ?? (await store.load<Series>(key));
					await store.save(key, mergeHistory(old?.data, full, Date.now()), Date.now());
					const compact = ({ t, price, volume }: Point) => ({ t, price, volume });
					const data = { hourly: full.hourly.map(compact), daily: full.daily.map(compact) };
					const at = Date.now();
					await store.savePrice(identity, rank, data, at);
					closed[slug] = { data, at };
				} catch (err) {
					if (!(err instanceof Error) || err.message !== 'Empty history for this rank') throw err;
					emptyHistory.set(identity, Date.now() + 2 * HOUR);
				}
			});
		if (gate.current()) return;
		if (
			!books[slug]?.length ||
			Date.now() - books[slug].at(-1)!.t > 4 * HOUR ||
			(pro && Date.now() - (depth.get(key)?.at ?? 0) > 120000)
		)
			await run('market-book/' + slug, async () => {
				const raw = await json(marketUrl + '/v2/orders/item/' + slug);
				const at = Date.now();
				cacheBook(key, readDepth(raw, at, item));
				const data = readBook(raw, at, rank, item);
				if (books[slug]?.at(-1)?.t === data.t) return;
				await store.savePrice(identity, rank, data, Date.now());
				books[slug] = [
					...(books[slug] ?? []).filter((b) => b.t !== data.t && b.t > data.t - 31 * DAY),
					data,
				].sort((a, b) => a.t - b.t);
			});
	}
	function ensure(slug: string, pro = false) {
		const existing = pending.get(slug);
		if (existing) return existing;
		const job = syncItem(slug, pro).finally(() => pending.delete(slug));
		pending.set(slug, job);
		return job;
	}
	let backupAt = (await store.load('backup'))?.at;
	let mirrorAt: number | undefined;
	async function backup() {
		const date = new Date().toISOString().slice(0, 10);
		const folder = dir + '/backups';
		const path = folder + '/' + date + '.tgz';
		if ((await store.load<string>('backup'))?.data === date && existsSync(path)) return;
		await mkdir(folder, { recursive: true });
		const dump = await store.db.dumpDataDir('gzip');
		await writeFile(path + '.tmp', new Uint8Array(await dump.arrayBuffer()), {
			mode: 0o600,
			flush: true,
		});
		await rename(path + '.tmp', path);
		await store.save('backup', date, Date.now());
		backupAt = Date.now();
		const backups = (await readdir(folder)).filter((n) => /^\d{4}-\d{2}-\d{2}\.tgz$/.test(n)).sort();
		for (const old of backups.slice(0, -7)) await unlink(folder + '/' + old);
	}
	async function maintain() {
		if (feed.catalog?.data.tracked.length) {
			await run('backup', backup);
			const dest = process.env.TENNO_BACKUP_DIR;
			const at = backupAt;
			if (dest && at && at !== mirrorAt)
				await run('backup-mirror', async () => {
					await mirrorBackup(dir + '/backups/' + new Date(at).toISOString().slice(0, 10) + '.tgz', dest);
					mirrorAt = at;
				});
		}
		schedule(maintain, 5 * 60_000);
	}
	async function collect() {
		if (!feed.visits || Date.now() - feed.visits.at > 6 * HOUR)
			await run('archive', async () => {
				const at = Date.now();
				const history = readVisits(
					await request('https://wiki.warframe.com/w/Module:Baro/data?action=raw'),
					at
				);
				const visits = new Map(history.map((v) => [v.start, v]));
				for (const v of await store.visits(at)) visits.set(v.start, v);
				const data = [...visits.values()].sort((a, b) => b.start - a.start);
				await store.save('archive', data, at);
				feed.visits = { at, data };
			});
		if (
			!gate.current() &&
			(!feed.catalog?.data.methods ||
				!feed.catalog.data.tracked.length ||
				Date.now() - feed.catalog.at > 12 * HOUR)
		)
			await run('catalog', async () => {
				const [r, m] = await Promise.all([
					json(dropsUrl + 'relics.json'),
					json(dropsUrl + 'missionRewards.json'),
				]);
				const items = await json(marketUrl + '/v2/items', 'ru').catch(() => undefined);
				const offers = [
					...(feed.world?.data.trader.offers ?? []),
					...(feed.visits?.data.flatMap((v) => v.offers) ?? []),
				];
				const demand = demandOrder(feed.primes?.data);
				const data = readCatalog(r.relics, m.missionRewards, items?.data ?? [], offers, demand);
				if (!data.tracked.length && feed.catalog?.data.tracked.length) throw Error('Missing market IDs');
				const at = Date.now();
				await store.save('catalog-v3', data, at);
				feed.market = await store.market(at, data.items);
				feed.catalog = { at, data };
				console.log('Catalog', data.relics.length, 'tracked', data.tracked.length);
				if (!data.tracked.length) throw Error('Market catalog unavailable');
			});
		await community();
		const c = feed.catalog?.data;
		if (c) {
			const queue = [...c.tracked].sort((a, b) => {
				const la = Math.min(feed.market.closed[a]?.at ?? 0, feed.market.books[a]?.at(-1)?.t ?? 0);
				const lb = Math.min(feed.market.closed[b]?.at ?? 0, feed.market.books[b]?.at(-1)?.t ?? 0);
				return la - lb;
			});
			for (const slug of queue) {
				if (gate.current() || stopped) break;
				await ensure(slug);
			}
		}
		schedule(collect, 5 * 60_000);
	}
	void world();
	void collect();
	void maintain();
	return {
		feed,
		board: () => board,
		revision: () => revision,
		pause: gate.current,
		backups: () => ({ backupAt, mirrorAt, mirrorConfigured: !!process.env.TENNO_BACKUP_DIR }),
		stop: async () => {
			stopped = true;
			for (const timer of timers) clearTimeout(timer);
			await store.db.close();
		},
		async pro(slug: string): Promise<ProData | undefined> {
			const item = feed.catalog?.data.items[slug];
			if (!/^[a-z0-9_]{1,150}$/.test(slug) || item?.slug !== slug) return;
			const key = historyKey(storageKey(slug, item), item.rank);
			if (!pending.has(slug) && pending.size >= 5) throw Error('Busy');
			// The collector may already be running a lighter refresh for this item.
			if (pending.has(slug)) await pending.get(slug);
			await ensure(slug, true);
			return {
				depth: depth.get(key),
				history: (await store.load<Series>(key)) ?? feed.market.closed[slug],
				retry: gate.current()?.until,
			};
		},
		async detail(slug: string) {
			if (!/^[a-z0-9_]{1,150}$/.test(slug) || feed.catalog?.data.items[slug]?.slug !== slug) return;
			if (!pending.has(slug) && pending.size >= 5) throw Error('Busy');
			await ensure(slug);
			return {
				closed: feed.market.closed[slug],
				books: feed.market.books[slug] ?? [],
				primeHistory: primeSeries(primeLog, slug),
			};
		},
	};
}
