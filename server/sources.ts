import { parseFissures, MISSION_NAMES } from '../src/utils/fissures.ts';
import {
	DAY,
	HOUR,
	type World,
	type Visit,
	type Offer,
	type Item,
	type Catalog,
	type Relic,
	type Series,
	type Point,
	type Quote,
} from '../src/utils/tenno.ts';

type MarketItem = {
	slug: string;
	ducats?: number;
	maxRank?: number;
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
};

export function readWorld(raw: WorldPayload): World {
	const stamp = Date.parse(raw.timestamp);
	const baro = raw.voidTrader;
	const start = Date.parse(baro.activation),
		end = Date.parse(baro.expiry);
	if (!Number.isFinite(stamp) || !(end > start)) throw Error('Invalid world state');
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

export function readCatalog(
	drops: Drops[],
	missions: Record<string, Record<string, Mission>>,
	market: MarketItem[],
	offers: Offer[]
): Catalog {
	const items: Record<string, Item> = {};
	const lookup = new Map(market.map((i) => [normalize(i.i18n.en.name), i]));
	const tracked = new Set<string>();
	function register(name: string) {
		const item = lookup.get(normalize(name));
		const key = item?.slug ?? 'drop-' + normalize(name);
		items[key] = {
			name,
			ru: item?.i18n.ru?.name || name,
			slug: item?.slug,
			ducats: item?.ducats,
			rank: item?.maxRank ? (item.tags.includes('parazon') ? item.maxRank : 0) : undefined,
		};
		return key;
	}
	for (const { name } of offers) {
		const item = lookup.get(normalize(name));
		if (item?.tags.includes('mod') && tracked.size < 32) tracked.add(register(name));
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
		if (
			idx < 0 ||
			rewards.length !== 6 ||
			Math.abs(100 - rewards.reduce((n, r) => n + r.chance, 0)) > 0.2
		)
			continue;
		const record: Relic = all.get(id) ?? { id, tier, sources: [], rewards: [] };
		for (const { itemName, chance } of rewards) {
			const key = register(itemName);
			let r = record.rewards.find((r) => r.key === key);
			if (!r) {
				const bound = /Forma Blueprint|Exilus Weapon Adapter Blueprint|Kuva$|Riven Sliver/.test(
					itemName
				);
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
			r.rewards.every((w) =>
				[0, 1, 2, 3].every((i) => Number.isFinite(w.chances[i]) && w.chances[i] > 0)
			)
	);
	for (const r of relics) {
		r.sources.sort((a, b) => b.chance - a.chance);
		if (!r.sources.length && r.tier !== 'Requiem') continue;
		for (const w of r.rewards) if (items[w.key].slug && !w.bound) tracked.add(w.key);
	}
	if (relics.length < 100 || !relics.some((r) => r.sources.length)) throw Error('Incomplete drops');
	return { relics, items, tracked: [...tracked] };
}

type RawPoint = { datetime: string; mod_rank?: number; volume: number; wa_price: number };
type History = { payload: { statistics_closed: { '48hours': RawPoint[]; '90days': RawPoint[] } } };
export function readClosed(raw: History, rank?: number): Series {
	const data = raw.payload.statistics_closed;
	function points(rows: RawPoint[]) {
		const series = new Map<number, Point>();
		for (const r of rows) {
			const t = Date.parse(r.datetime);
			if (rank !== r.mod_rank || !Number.isFinite(t) || !(r.wa_price > 0 && r.volume > 0)) continue;
			series.set(t, { t, price: r.wa_price, volume: r.volume });
		}
		return [...series.values()].sort((a, b) => a.t - b.t);
	}
	const hourly = points(data['48hours']),
		daily = points(data['90days']);
	if (!hourly.length && !daily.length) throw Error('Empty history for this rank');
	return { hourly, daily };
}

type Order = {
	rank?: number;
	platinum: number;
	visible: boolean;
	type: string;
	user: { status: string };
};
export function readBook(raw: { data: Order[] }, t: number, rank?: number): Quote {
	const book: Quote = { t: Math.floor(t / HOUR) * HOUR, buyers: 0, sellers: 0 };
	for (const o of raw.data) {
		if (
			o.rank !== rank ||
			!o.visible ||
			!['ingame', 'online'].includes(o.user.status) ||
			!(o.platinum > 0)
		)
			continue;
		if (o.type === 'buy') {
			book.buyers++;
			book.bid = Math.max(book.bid ?? 0, o.platinum);
		} else if (o.type === 'sell') {
			book.sellers++;
			book.ask = Math.min(book.ask ?? Infinity, o.platinum);
		}
	}
	return book;
}
