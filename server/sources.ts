import { parseFissures, MISSION_NAMES } from '../src/utils/fissures.ts';
import {
	DAY,
	HOUR,
	parseWorldCycles,
	type World,
	type Visit,
	type Offer,
	type Item,
	type Method,
	type Catalog,
	type Prime,
	type Relic,
	type Series,
	type Point,
	type Quote,
} from '../src/utils/tenno.ts';

type MarketItem = {
	slug: string;
	ducats?: number;
	maxRank?: number;
	subtypes?: string[];
	tags: string[];
	i18n: { en: { name: string }; ru?: { name: string } };
};
type Drop = { itemName: string; chance: number };
type Drops = { tier: string; relicName?: string; state: string; rewards: Drop[] };
type Mission = { gameMode: string; isEvent: boolean; rewards: Drop[] | Record<string, Drop[]> };
type WorldPayload = {
	timestamp: string;
	fissures: unknown;
	voidTrader: {
		activation: string;
		expiry: string;
		location: string;
		inventory: { item: string; ducats: number; credits: number }[];
	};
	news: { message: string; date: string; link: string; translations?: { ru?: string } }[];
	cetusCycle?: { activation?: string; expiry?: string; isDay?: boolean };
	earthCycle?: { activation?: string; expiry?: string; isDay?: boolean; state?: string };
	vallisCycle?: { activation?: string; expiry?: string; isWarm?: boolean; state?: string };
	cambionCycle?: { activation?: string; expiry?: string; state?: string };
	duviriCycle?: {
		activation?: string;
		expiry?: string;
		state?: string;
		choices?: { category?: string; choices?: unknown }[];
	};
	zarimanCycle?: { activation?: string; expiry?: string; isCorpus?: boolean; state?: string };
};

export function readWorld(raw: WorldPayload): World {
	const stamp = Date.parse(raw.timestamp);
	const baro = raw.voidTrader;
	const start = Date.parse(baro.activation),
		end = Date.parse(baro.expiry);
	if (!Number.isFinite(stamp) || !(end > start)) throw Error('Invalid world state');
	const cycles = parseWorldCycles(raw);
	const cetus = cycles.cetus;
	const hasCycles = Object.keys(cycles).length > 0;
	return {
		stamp,
		fissures: parseFissures(raw.fissures),
		trader: {
			start,
			end,
			location: baro.location,
			offers: baro.inventory.map((o) => ({ name: o.item, ducats: o.ducats, credits: o.credits })),
		},
		news: raw.news
			.filter((n) => /^https:\/\/(?:www|forums)\.warframe\.com\//.test(n.link) && Date.parse(n.date) > 0)
			.map((n) => ({ title: n.translations?.ru || n.message, link: n.link, at: Date.parse(n.date) }))
			.sort((a, b) => b.at - a.at)
			.slice(0, 6),
		...(cetus ? { cetus } : {}),
		...(hasCycles ? { cycles } : {}),
	};
}

// Read only the explicitly named fields of the wiki module. Never execute downloaded Lua.
export function readVisits(lua: string, now: number): Visit[] {
	const visits = new Map<number, Visit>();
	for (const block of lua.split(/\n\s*\["[^"\n]+"\] = \{\s*\n/)) {
		const name = block.match(/\bName = "([^"\n]+)"/)?.[1];
		const ducats = Number(block.match(/\bDucatCost = (\d+)/)?.[1]);
		const credits = Number(block.match(/\bCreditCost = (\d+)/)?.[1]);
		const dates = block.match(/\bOfferingDates = \{([^}]+)\}/)?.[1];
		if (!name || !Number.isFinite(ducats + credits) || !dates) continue;
		for (const d of dates.match(/\d{4}-\d{2}-\d{2}/g) ?? []) {
			const start = Date.parse(d + 'T14:00:00Z');
			if (!(start <= now && start > now - 180 * DAY)) continue;
			const visit: Visit = visits.get(start) ?? { start, end: start + 2 * DAY, offers: [] };
			visit.offers.push({ name, credits, ducats });
			visits.set(start, visit);
		}
	}
	if (!visits.size) throw Error('No archived visits');
	return [...visits.values()].sort((a, b) => b.start - a.start);
}

function normalize(name: string) {
	return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const methodRules: Record<string, [string, string, string, number]> = {
	Spy: ['Шпионаж', '3 хранилища', 'ABC', 6],
	'Sanctuary Onslaught': ['Резня в Святилище', '8 зон', 'AABC', 22],
	Alchemy: ['Алхимия', '4 тигля', 'AABC', 16],
	'Void Cascade': ['Каскад Бездны', '16 экзолайзеров', 'AABC', 15],
};
function marketItem(item: MarketItem): Item {
	const tag = ['set', 'relic', 'arcane_enhancement', 'mod', 'prime', 'weapon'].find((t) =>
		item.tags.includes(t)
	);
	return {
		name: item.i18n.en.name,
		ru: item.i18n.ru?.name || item.i18n.en.name,
		slug: item.slug,
		ducats: item.ducats,
		group: tag ?? 'other',
		rank: item.maxRank ? (item.tags.includes('parazon') ? item.maxRank : 0) : undefined,
		subtype: item.subtypes?.[0],
		sculpture: item.tags.includes('ayatan_sculpture') || undefined,
	};
}

export function readCatalog(
	drops: Drops[],
	missions: Record<string, Record<string, Mission>>,
	market: MarketItem[],
	offers: Offer[],
	demand: string[] = []
): Catalog {
	const items: Record<string, Item> = {};
	const lookup = new Map(market.map((i) => [normalize(i.i18n.en.name), i]));
	const tracked = new Set<string>();
	const methods: Method[] = [];
	for (const item of market) {
		if (/^[a-z0-9_]+$/.test(item.slug) && !Object.hasOwn(Object.prototype, item.slug))
			items[item.slug] = marketItem(item);
	}
	function register(name: string) {
		const item = lookup.get(normalize(name));
		const key = item?.slug ?? 'drop-' + normalize(name);
		items[key] ??= { name, ru: name };
		return key;
	}
	for (const { name } of offers) {
		const item = lookup.get(normalize(name));
		if (item?.tags.includes('mod')) tracked.add(register(name));
	}
	const all = new Map<string, Relic>();
	for (const drop of drops) {
		const { tier, relicName, state, rewards } = drop;
		if (!relicName || !['Lith', 'Meso', 'Neo', 'Axi', 'Requiem'].includes(tier)) continue;
		const id = tier + ' ' + relicName;
		// Update 42.0 defines eight equally likely outcomes, no refinement.
		// The exported table currently reports 8 × 9.5% instead of 100%.
		if (
			id === 'Requiem ETERNA' &&
			new Set(rewards.map((w) => w.itemName)).size === 8 &&
			rewards.length === 8
		) {
			all.set(id, {
				id: 'Requiem Eterna',
				tier,
				sources: [],
				rewards: rewards.map((w) => ({
					key: register(w.itemName),
					chances: [12.5, 12.5, 12.5, 12.5],
					bound: false,
				})),
			});
			continue;
		}
		const idx = ['Intact', 'Exceptional', 'Flawless', 'Radiant'].indexOf(state);
		if (idx < 0 || rewards.length !== 6 || Math.abs(100 - rewards.reduce((n, r) => n + r.chance, 0)) > 0.2)
			continue;
		const record: Relic = all.get(id) ?? { id, tier, sources: [], rewards: [] };
		for (const { itemName, chance } of rewards) {
			const key = register(itemName);
			let r = record.rewards.find((r) => r.key === key);
			if (!r) {
				const bound = /Forma Blueprint|Exilus Weapon Adapter Blueprint|Kuva$|Riven Sliver/.test(itemName);
				r = { key, chances: [], bound };
				record.rewards.push(r);
			}
			r.chances[idx] = chance;
		}
		all.set(id, record);
	}
	for (const [planet, nodes] of Object.entries(missions)) {
		for (const [node, m] of Object.entries(nodes)) {
			if (!m.rewards || m.isEvent) continue;
			const groups = Array.isArray(m.rewards) ? { '': m.rewards } : m.rewards;
			const rule = methodRules[m.gameMode];
			if (
				rule &&
				['A', 'B', 'C'].every(
					(k) => Array.isArray(groups[k]) && Math.abs(groups[k].reduce((s, x) => s + x.chance, 0) - 100) < 0.3
				)
			) {
				const [mode, objective, rotation, minutes] = rule;
				const rewards = ['A', 'B', 'C'].flatMap((letter) =>
					groups[letter].flatMap(({ itemName, chance }) => {
						const item = lookup.get(normalize(itemName));
						if (
							!item ||
							!(chance > 0) ||
							item.tags.includes('relic') ||
							!['mod', 'arcane_enhancement', 'component', 'blueprint'].some((t) => item.tags.includes(t))
						)
							return [];
						return [{ key: item.slug, chance, rotation: letter }];
					})
				);
				if (rewards.length)
					methods.push({
						node: node + ' · ' + planet,
						mode,
						objective,
						rotation,
						minutes,
						drops: rewards,
					});
			}
			for (const [rotation, entries] of Object.entries(groups)) {
				if (!Array.isArray(entries)) continue;
				const totals = new Map<string, number>();
				for (const { itemName, chance } of entries) {
					const id = itemName?.match(/^((?:Axi|Lith|Meso|Neo|Requiem) [A-Z0-9]+) Relic\b/)?.[1];
					if (id && all.has(id)) totals.set(id, (totals.get(id) ?? 0) + chance);
				}
				for (const [id, chance] of totals)
					all.get(id)!.sources.push({
						node: node + ' · ' + planet,
						rotation,
						mission: MISSION_NAMES[m.gameMode] ?? m.gameMode,
						chance,
					});
			}
		}
	}
	const relics = [...all.values()].filter(
		(r) =>
			(r.rewards.length === 6 || r.id === 'Requiem Eterna') &&
			r.rewards.every((w) => [0, 1, 2, 3].every((i) => Number.isFinite(w.chances[i]) && w.chances[i] > 0))
	);
	for (const r of relics) {
		r.sources.sort((a, b) => b.chance - a.chance);
		if (!r.sources.length && r.tier !== 'Requiem') continue;
		for (const w of r.rewards) if (items[w.key].slug && !w.bound) tracked.add(w.key);
	}
	if (relics.length < 100 || !relics.some((r) => r.sources.length)) throw Error('Incomplete drops');
	for (const method of methods) for (const w of method.drops) tracked.add(w.key);
	return expandTracking({ relics, items, tracked: [...tracked], methods }, demand);
}

export function demandOrder(primes: Record<string, Prime> = {}) {
	return Object.entries(primes)
		.sort((a, b) => b[1].today + b[1].previous - (a[1].today + a[1].previous))
		.map(([slug]) => slug);
}

// Fill unused slots from a cached price report even before the next catalog download.
export function expandTracking(catalog: Catalog, demand: string[]) {
	if (catalog.tracked.length >= 750) return catalog;
	const tracked = new Set(catalog.tracked);
	for (const slug of demand) {
		if (tracked.size >= 750) break;
		if (catalog.items[slug]?.slug === slug) tracked.add(slug);
	}
	return tracked.size === catalog.tracked.length ? catalog : { ...catalog, tracked: [...tracked] };
}

type RawPoint = {
	open_price?: number;
	closed_price?: number;
	min_price?: number;
	max_price?: number;
	datetime: string;
	mod_rank?: number;
	volume: number;
	wa_price: number;
	subtype?: string;
	amber_stars?: number;
	cyan_stars?: number;
};
type History = { payload: { statistics_closed: { '48hours': RawPoint[]; '90days': RawPoint[] } } };
export function readClosed(raw: History, rank?: number, item?: Item): Series {
	const data = raw.payload.statistics_closed;
	function points(rows: RawPoint[]) {
		const series = new Map<number, Point>();
		for (const r of rows) {
			if (item?.subtype && r.subtype !== item.subtype) continue;
			if (item?.sculpture && (r.amber_stars !== 0 || r.cyan_stars !== 0)) continue;
			const t = Date.parse(r.datetime);
			if (rank !== r.mod_rank || !Number.isFinite(t) || !(r.wa_price > 0 && r.volume > 0)) continue;
			const point: Point = { t, price: r.wa_price, volume: r.volume };
			const bar: [number, number, number, number] = [
				r.open_price!,
				r.max_price!,
				r.min_price!,
				r.closed_price!,
			];
			if (
				bar.every((v) => Number.isFinite(v) && v > 0) &&
				Math.max(...bar) === bar[1] &&
				Math.min(...bar) === bar[2]
			)
				point.bar = bar;
			series.set(t, point);
		}
		return [...series.values()].sort((a, b) => a.t - b.t);
	}
	const hourly = points(data['48hours']),
		daily = points(data['90days']);
	if (!hourly.length && !daily.length) throw Error('Empty history for this rank');
	return { hourly, daily };
}

type Order = {
	subtype?: string;
	amberStars?: number;
	cyanStars?: number;
	perTrade?: number;
	rank?: number;
	platinum: number;
	visible: boolean;
	type: string;
	user: { status: string };
};
export function readDepth(raw: { data: Order[] }, at: number, item: Item) {
	const levels = new Map<string, import('../src/utils/pro.ts').Level>();
	for (const o of raw.data) {
		if (
			(item.subtype && o.subtype !== item.subtype) ||
			(item.sculpture && (o.amberStars !== 0 || o.cyanStars !== 0))
		)
			continue;
		const status = o.user?.status,
			lot = o.perTrade ?? 1;
		if (
			!o.visible ||
			o.rank !== item.rank ||
			!Number.isFinite(o.platinum) ||
			o.platinum <= 0 ||
			!Number.isSafeInteger(lot) ||
			lot < 1 ||
			(o.type !== 'buy' && o.type !== 'sell')
		)
			continue;
		const key = [o.type, o.platinum, lot].join('/');
		const row: import('../src/utils/pro.ts').Level = levels.get(key) ?? {
			side: o.type,
			price: o.platinum,
			lot,
			online: 0,
			ingame: 0,
			offline: 0,
		};
		if (status === 'ingame' || status === 'online') row[status]++;
		else row.offline++;
		levels.set(key, row);
	}
	return { at, levels: [...levels.values()] };
}
export function readBook(raw: { data: Order[] }, t: number, rank?: number, item?: Item): Quote {
	const book: Quote = { t: Math.floor(t / HOUR) * HOUR, buyers: 0, sellers: 0 };
	for (const o of raw.data) {
		if (item?.subtype && o.subtype !== item.subtype) continue;
		if (item?.sculpture && (o.amberStars !== 0 || o.cyanStars !== 0)) continue;
		if (o.rank !== rank || !o.visible || !['ingame', 'online'].includes(o.user.status) || !(o.platinum > 0))
			continue;
		if (o.type === 'buy') {
			book.buyers++;
			if (
				!book.bid ||
				o.platinum > book.bid ||
				(o.platinum === book.bid && (o.perTrade ?? 1) < (book.bidUnits ?? 1))
			) {
				book.bid = o.platinum;
				if (o.perTrade) book.bidUnits = o.perTrade;
				else delete book.bidUnits;
			}
		} else if (o.type === 'sell') {
			book.sellers++;
			if (
				!book.ask ||
				o.platinum < book.ask ||
				(o.platinum === book.ask && (o.perTrade ?? 1) < (book.askUnits ?? 1))
			) {
				book.ask = o.platinum;
				if (o.perTrade) book.askUnits = o.perTrade;
				else delete book.askUnits;
			}
		}
	}
	return book;
}
