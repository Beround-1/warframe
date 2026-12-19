import {
	DAY,
	HOUR,
	metrics,
	period,
	summarize,
	usable,
	type Series,
	type Point,
	type Feed,
	type Item,
} from './tenno.ts';
export type Level = {
	price: number;
	lot: number;
	online: number;
	ingame: number;
	offline: number;
	side: 'buy' | 'sell';
};
export type Depth = { at: number; levels: Level[] };
export type ProData = { depth?: Depth; history?: { at: number; data: Series }; retry?: number };
export function mergeHistory(old: Series | undefined, data: Series, now: number): Series {
	const merge = (key: keyof Series, days: number) => {
		const map = new Map<number, Point>();
		for (const p of [...(old?.[key] || []), ...data[key]])
			if (p.t >= now - days * DAY && p.t <= now) map.set(p.t, p);
		return [...map.values()].sort((a, b) => a.t - b.t);
	};
	return { hourly: merge('hourly', 8), daily: merge('daily', 370) };
}
export function depthRows(depth: Depth | undefined, status: 'active' | 'ingame' | 'all', lot: number) {
	const rows = (depth?.levels || [])
		.filter((l) => l.lot === lot)
		.map((l) => ({
			...l,
			count: l.ingame + (status === 'ingame' ? 0 : l.online) + (status === 'all' ? l.offline : 0),
		}))
		.filter((l) => l.count);
	const buys = rows.filter((l) => l.side === 'buy').sort((a, b) => b.price - a.price);
	const sells = rows.filter((l) => l.side === 'sell').sort((a, b) => a.price - b.price);
	return { buys, sells, bid: buys[0]?.price, ask: sells[0]?.price };
}
export const urlPro = (slug: string) => '#market/pro/' + slug;
export const ruleTypes = {
	below: 'Продажа ≤ пл.',
	above: 'Покупка ≥ пл.',
	rise: 'Рост за сутки ≥ %',
	fall: 'Снижение за сутки ≥ %',
	profit: 'Доходность продажи ≥ %',
};
export type Rule = { slug: string; kind: keyof typeof ruleTypes; limit: number };
export type Holding = { qty: number; cost: number };
export type Portfolio = Record<string, Holding>;
export const portfolioKey = 'tenno-portfolio-v1',
	alertsKey = 'tenno-pro-alerts-v1';
export function readPro() {
	const portfolio: Portfolio = Object.create(null);
	const rules: Rule[] = [];
	try {
		for (const [k, v] of Object.entries(
			JSON.parse(localStorage.getItem(portfolioKey) || '{}') as Portfolio
		)) {
			if (
				/^[a-z0-9_]+$/.test(k) &&
				Number.isSafeInteger(v?.qty) &&
				v.qty > 0 &&
				v.qty <= 1000000 &&
				Number.isFinite(v.cost) &&
				v.cost >= 0 &&
				v.cost <= 1000000
			)
				portfolio[k] = v;
		}
		for (const r of JSON.parse(localStorage.getItem(alertsKey) || '[]'))
			if (
				typeof r?.slug === 'string' &&
				/^[a-z0-9_]+$/.test(r.slug) &&
				Object.hasOwn(ruleTypes, r.kind) &&
				Number.isFinite(r.limit) &&
				r.limit > 0 &&
				rules.length < 16
			)
				rules.push(r);
	} catch {}
	return { portfolio, rules };
}
export function dailyMark(series: Series | undefined, now: number) {
	if (!series) return {};
	function mark(offset: number) {
		const rows = period(series!, 1, now, offset),
			m = summarize(rows);
		if (m && usable(rows, m.price) && now - offset * DAY - rows.at(-1)!.t < 8 * HOUR) return m.price;
	}
	const price = mark(0),
		prev = mark(1);
	return { price, prev, change: price && prev ? 100 * (price / prev - 1) : undefined };
}
export function evaluate(rule: Rule, d: ProData, now: number, h?: Holding) {
	const { kind, limit } = rule;
	const book = d.depth && now - d.depth.at <= 5 * 60000 ? depthRows(d.depth, 'active', 1) : undefined;
	const change =
		d.history && now - d.history.at <= 4 * HOUR ? dailyMark(d.history.data, now).change : undefined;
	const value =
		kind === 'below'
			? book?.ask
			: kind === 'above'
				? book?.bid
				: kind === 'profit'
					? book?.bid && h?.cost
						? 100 * (book.bid / h.cost - 1)
						: undefined
					: change;
	if (value == null) return;
	return {
		value,
		hit: kind === 'fall' ? value <= -limit + 1e-9 : kind === 'below' ? value <= limit : value >= limit - 1e-9,
	};
}
export function moving(rows: Point[], i: number, n: number, step: number) {
	if (i < n - 1 || rows[i].t - rows[i - n + 1].t !== (n - 1) * step) return;
	return rows.slice(i - n + 1, i + 1).reduce((v, x) => v + (x.bar?.[3] ?? x.price), 0) / n;
}
export function eventEffect(rows: Point[], at: number) {
	const day = Math.floor(at / DAY) * DAY;
	const before = rows.filter((p) => p.t >= day - 7 * DAY && p.t < day);
	const after = rows.filter((p) => p.t >= day && p.t < day + 7 * DAY);
	const a = summarize(before),
		b = summarize(after);
	if (!a || !b || a.n < 3 || b.n < 3 || !usable(before, a.price) || !usable(after, b.price)) return;
	return { a, b, change: 100 * (b.price / a.price - 1) };
}
export function movers(feed: Feed, now: number) {
	return Object.entries(feed.market.closed).flatMap(([slug, entry]) => {
		const m = metrics(entry, 1, now),
			item = feed.catalog?.data.items[slug];
		if (!item?.slug || !m?.usable || m.stale) return [];
		const change = dailyMark(entry.data, now).change;
		const book = feed.market.books[slug]?.at(-1);
		const active =
			book &&
			now - book.t <= 5 * HOUR &&
			book.bid &&
			book.ask &&
			(book.askUnits ?? 1) === 1 &&
			(book.bidUnits ?? 1) === 1
				? book
				: undefined;
		const spread = active ? active.ask! - active.bid! : undefined;
		return [{ slug, item, price: m.price, volume: m.volume, change, spread, book: active }];
	});
}
export function advice(
	item: Item,
	series: Series | undefined,
	at: number,
	depth: Depth | undefined,
	now: number,
	h?: Holding
) {
	const { price, change } = dailyMark(series, now);
	const rows = series ? period(series, 1, now) : [];
	const m = summarize(rows);
	const active = depth && now - depth.at < 300000 ? depthRows(depth, 'active', 1) : undefined;
	const bid = active?.bid;
	const demand = active?.buys.reduce((n, r) => n + r.count, 0) || 0;
	if (!price || !m || now - at > 4 * HOUR)
		return 'Низкая уверенность. Для ' + item.name + ' нет надёжной свежей истории закрытых ордеров за сутки.';
	const confidence =
		rows.length >= 12 && m.volume >= 40 && demand >= 3
			? 'Высокая'
			: rows.length >= 5 && m.volume >= 10 && demand
				? 'Средняя'
				: 'Низкая';
	const choice = !bid
		? 'Нет свежей заявки на покупку за единицу. Проверь стакан перед продажей.'
		: h && bid < h.cost
			? 'Лучшая заявка ниже твоей себестоимости.'
			: bid >= price
				? 'Покупатель предлагает не ниже среднего за сутки. Сверь объём перед продажей.'
				: 'Покупатели дают меньше среднего за сутки. Можно выставить свою цену и подождать.';
	return (
		choice +
		' ' +
		confidence +
		' уверенность · ' +
		m.volume +
		' ед. за ' +
		rows.length +
		' ч с данными · ' +
		demand +
		' активных заявок на покупку' +
		(change != null ? ' · динамика ' + change.toFixed(1) + '%' : '') +
		(h ? ' · в портфеле ' + h.qty + ' шт.' : '')
	);
}
