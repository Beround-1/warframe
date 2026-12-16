import { setTimeout as wait } from 'node:timers/promises';
import { writeFile, rename, mkdir, readdir, unlink } from 'node:fs/promises';
import { DAY, HOUR, type Catalog, type Feed, type Visit, type World } from '../src/utils/tenno.ts';
import { readCatalog, readWorld, readVisits, readClosed, readBook } from './sources.ts';
import { openStore } from './store.ts';

const marketUrl = 'https://api.warframe.market';
const dropsUrl = 'https://drops.warframestat.us/data/';
let nextRequest = 0;
async function request(url: string, language = 'en') {
	const market = url.startsWith(marketUrl);
	for (let attempt = 0; ; attempt++) {
		if (market) {
			await wait(Math.max(0, nextRequest - Date.now()));
			nextRequest = Date.now() + 750;
		}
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
				if (market)
					nextRequest =
						Date.now() + Math.max(300, Number(response.headers.get('Retry-After')) || 0) * 1000;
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

export async function worker(dir: string) {
	await mkdir(dir, { recursive: true });
	const store = await openStore(process.env.TENNO_DB || dir + '/postgres');
	const feed: Feed = {
		world: await store.load<World>('world'),
		catalog: await store.load<Catalog>('catalog-v2'),
		visits: await store.load<Visit[]>('archive'),
		issues: [],
		market: { closed: {}, books: {} },
	};
	feed.market = await store.market(Date.now(), feed.catalog?.data.items ?? {});
	const issues = new Set<string>();
	const failures = new Map<string, number>();
	let revision = 0;
	async function run(key: string, work: () => Promise<void>) {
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
		setTimeout(world, 90_000);
	}
	async function backup() {
		const date = new Date().toISOString().slice(0, 10);
		if ((await store.load<string>('backup'))?.data === date) return;
		const folder = dir + '/backups';
		await mkdir(folder, { recursive: true });
		const dump = await store.db.dumpDataDir('gzip');
		const path = folder + '/' + date + '.tgz';
		await writeFile(path + '.tmp', new Uint8Array(await dump.arrayBuffer()));
		await rename(path + '.tmp', path);
		await store.save('backup', date, Date.now());
		const backups = (await readdir(folder)).filter((n) => /^\d{4}-\d{2}-\d{2}\.tgz$/.test(n)).sort();
		for (const old of backups.slice(0, -7)) await unlink(folder + '/' + old);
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
		if (!feed.catalog || !feed.catalog.data.tracked.length || Date.now() - feed.catalog.at > 12 * HOUR)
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
				const data = readCatalog(r.relics, m.missionRewards, items?.data ?? [], offers);
				if (!data.tracked.length && feed.catalog?.data.tracked.length) throw Error('Missing market IDs');
				const at = Date.now();
				await store.save('catalog-v2', data, at);
				feed.market = await store.market(at, data.items);
				feed.catalog = { at, data };
				console.log('Catalog', data.relics.length, 'tracked', data.tracked.length);
				if (!data.tracked.length) throw Error('Market catalog unavailable');
			});
		const c = feed.catalog?.data;
		if (c) {
			for (const slug of c.tracked) {
				if (nextRequest - Date.now() > 1000) break;
				const rank = c.items[slug].rank;
				const { closed, books } = feed.market;
				if (!closed[slug] || Date.now() - closed[slug].at > 2 * HOUR)
					await run('market/' + slug, async () => {
						const data = readClosed(await json(marketUrl + '/v1/items/' + slug + '/statistics'), rank);
						const at = Date.now();
						await store.savePrice(slug, rank, data, at);
						closed[slug] = { data, at };
					});
				if (nextRequest - Date.now() > 1000) break;
				if (!books[slug]?.length || Date.now() - books[slug].at(-1)!.t > 4 * HOUR)
					await run('market-book/' + slug, async () => {
						const data = readBook(await json(marketUrl + '/v2/orders/item/' + slug), Date.now(), rank);
						await store.savePrice(slug, rank, data, Date.now());
						books[slug] = [
							...(books[slug] ?? []).filter((b) => b.t !== data.t && b.t > data.t - 31 * DAY),
							data,
						];
					});
			}
			await run('backup', backup);
		}
		setTimeout(collect, 5 * 60_000);
	}
	void world();
	void collect();
	return { feed, revision: () => revision, stop: () => store.db.close() };
}
