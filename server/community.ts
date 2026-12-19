import JSON5 from 'json5';
import {
	DAY,
	HOUR,
	type Catalog,
	type Entry,
	type PatchNote,
	type Prime,
	type Riven,
} from '../src/utils/tenno.ts';

export type PrimeLog = Entry<Record<string, [number, number]>>[];
// Keep the last observation of each UTC hour for 24h and day for 30d.
// today_vol is a cumulative value, so it must never be summed across snapshots.
export function samplePrimes(log: PrimeLog, latest: Entry<Record<string, Prime>>): PrimeLog {
	if ((log.at(-1)?.at ?? 0) >= latest.at) return log;
	const data: PrimeLog[number]['data'] = {};
	for (const [slug, p] of Object.entries(latest.data)) data[slug] = [p.avg, p.today];
	const entries = new Map<number, PrimeLog[number]>();
	for (const s of [...log, { at: latest.at, data }]) {
		if (s.at < latest.at - 30 * DAY) continue;
		const step = s.at > latest.at - DAY ? HOUR : DAY;
		entries.set(Math.floor(s.at / step) * step, s);
	}
	return [...entries.values()];
}
export function primeSeries(log: PrimeLog, slug: string) {
	return log.flatMap(({ at, data }) => {
		const p = data[slug];
		return p ? [{ t: at, price: p[0], volume: p[1] }] : [];
	});
}

export const communityUrls = {
	notes: 'https://www.warframe.com/en/patch-notes/pc/',
	primes: 'https://api.warframestat.us/wfinfo/prices',
	rivens: 'https://www-static.warframe.com/repos/weeklyRivensPC.json',
};
export function readRivens(raw: string): Riven[] {
	// DE publishes object literals with single quotes and unquoted field names.
	const rows = JSON5.parse(raw);
	const result: Riven[] = [];
	for (const r of rows) {
		const name = r.compatibility ?? r.itemType;
		if (
			typeof name !== 'string' ||
			!name ||
			typeof r.rerolled !== 'boolean' ||
			![r.median, r.min, r.max, r.avg, r.pop].every((x) => Number.isFinite(x) && x >= 0) ||
			r.min > r.median ||
			r.max < r.median
		)
			continue;
		result.push({
			name,
			rolled: r.rerolled,
			median: r.median,
			low: r.min,
			high: r.max,
			pop: r.pop,
			avg: r.avg,
		});
	}
	if (!result.length) throw Error('Weekly report missing');
	return result.sort((a, b) => b.pop - a.pop || b.median - a.median);
}
const canonical = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
export function readPrimes(raw: string, catalog: Catalog) {
	const slugs = new Map(Object.values(catalog.items).map((x) => [canonical(x.name), x.slug]));
	const result: Record<string, Prime> = {};
	for (const r of JSON.parse(raw)) {
		const key = slugs.get(canonical(r.name));
		if (!key || !Object.hasOwn(catalog.items, key)) continue;
		const avg = Number(r.custom_avg),
			today = Number(r.today_vol),
			previous = Number(r.yesterday_vol);
		if (avg > 0 && [avg, today, previous].every((x) => Number.isFinite(x) && x >= 0))
			result[key] = { avg, today, previous };
	}
	if (!Object.keys(result).length) throw Error('No WFInfo prices matched');
	return result;
}
const topics: Record<string, RegExp> = {
 'Prime Vault':/prime (?:vault|resurgence|legends)|(?:enter|leav)(?:ing|es?) (?:the )?vault|(?:un)?vaulted prime/i,
	Мэг: /\bMag\b|Magnetize|Polarize/i,
	Вольт: /\bVolt\b|Electric Shield/i,
	Экскалибур: /Excalibur|Radial Blind|Exalted Blade/i,
	Баро: /Baro Ki/i,
	Реликвии: /\brelics?\b|\bfissures?\b|\bOmnia\b/i,
	Урон: /status chance|damage type|critical damage|status effects?/i,
	Торговля: /\btrading\b|\btradable\b/i,
	Вуконг: /Wukong/i,
	Титания: /Titania/i,
	Висп: /\bWisp\b/i,
	Гаусс: /\bGauss\b/i,
	Ревенант: /\bRevenant\b/i,
	Некрос: /\bNekros\b/i,
	Хора: /\bKhora\b/i,
};
export function versions(html: string) {
	const values = Array.from(
		html.matchAll(
			/href="(?:https:\/\/www\.warframe\.com(?:\/en)?)?\/patch-notes\/pc\/(\d+-\d+-\d+)\/?"/g
		),
		(m) => m[1]
	);
	const order = (s: string) => s.split('-').reduce((a, v) => a * 1000 + Number(v), 0);
	return [...new Set(values)].sort((a, b) => order(b) - order(a)).slice(0, 6);
}
export async function readNotes(get: (s: string) => Promise<string>, prior: PatchNote[] = []) {
	const list = versions(await get(communityUrls.notes));
	const result: PatchNote[] = [];
	for (const code of list) {
		const url = communityUrls.notes + code;
		const saved = prior.find((n) => n.url === url);
		if (saved && result.length > 0) {
			result.push(saved);
			continue;
		}
		const html = await get(url);
		const at = Date.parse((html.match(/<date[^>]*>([^<]+)<\/date>/i)?.[1] ?? '') + ' 00:00:00 UTC');
		if (!Number.isFinite(at)) continue;
		const body = html
			.split(/<\/date>/i)
			.pop()!
			.split(/<footer|<nav\b/i)[0]
			.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
			.replace(/<[^>]+>/g, ' ');
		result.push({
			version: code.replaceAll('-', '.'),
			at,
			url,
			topics: Object.entries(topics)
				.filter(([, re]) => re.test(body))
				.map(([s]) => s),
		});
	}
	if (!result.length) throw Error('Patch notes missing');
	return result;
}
