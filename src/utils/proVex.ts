import { normalize, type Result } from './vex.ts';
import { type Feed, HOUR } from './tenno.ts';
import { readPro, advice, movers, type Rule } from './pro.ts';
import { addRule, fetchPro } from '../components/terminal/proMonitor';
export async function marketAnswer(
	input: string,
	feed: Feed,
	now: number,
	context = ''
): Promise<Result | undefined> {
	const q = normalize(input);
	const catalog = feed.catalog?.data.items;
	if (!catalog) return;
	const reply = (text: string, slug = '') => ({ text, path: '/#market/pro/' + slug, label: 'Market Pro' });
	if (/^(уведоми|сообщи|оповести|поставь сигнал)/.test(q.replace(/^(векс|vex) /, ''))) {
		const found = Object.entries(catalog)
			.filter(
				([k, v]) =>
					v.slug === k && [v.name, v.ru].some((s) => s && (' ' + q + ' ').includes(' ' + normalize(s) + ' '))
			)
			.sort((a, b) => b[1].name.length - a[1].name.length);
		const key = found[0]?.[0] || (/цена|цену/.test(q) ? context : '');
		const item = catalog[key];
		const threshold = input.match(/(?:ниже|выше|до|на|от|меньше|больше)\s*(\d+(?:[.,]\d+)?)/iu);
		const percent = /%|процент/.test(input);
		const kind: Rule['kind'] = percent
			? /упад|сниз|паден/.test(q)
				? 'fall'
				: 'rise'
			: /ниже|упад|меньше/.test(q)
				? 'below'
				: 'above';
		if (!item?.slug || !threshold || !/ниже|выше|выраст|вырос|упад|сниз|больше|меньше|рост/.test(q))
			return reply(
				'Укажи предмет и порог. Например, «Сообщи, когда Arcane Energize упадёт ниже 40 платины».'
			);
		const limit = Number(threshold[1].replace(',', '.'));
		if (!addRule({ slug: key, kind, limit }))
			return reply('Проверь порог, повторяющийся сигнал или лимит 16 правил.', key);
		return reply(
			'Сигнал добавлен · ' +
				item.name +
				(item.rank != null ? ' R' + item.rank : '') +
				' · ' +
				{ below: 'продажа ≤ ', above: 'покупка ≥ ', rise: 'рост за 24 ч ≥ ', fall: 'снижение за 24 ч ≥ ' }[
					kind
				] +
				limit +
				(percent ? '%' : ' пл.') +
				'. Проверка работает при открытом терминале или Орбитере.',
			key
		);
	}
	if (/что продать|что продавать|из портфеля|из инвентаря|продать мои/.test(q)) {
		const holdings = readPro().portfolio;
		const best = Object.entries(holdings)
			.flatMap(([slug, h]) => {
				const b = feed.market.books[slug]?.at(-1);
				if (!b?.bid || (b.bidUnits ?? 1) !== 1 || now - b.t > 5 * HOUR) return [];
				return [{ slug, h, bid: b.bid, profit: b.bid - h.cost }];
			})
			.sort((a, b) => b.profit - a.profit)[0];
		if (!best)
			return reply(
				'Нет позиций со свежими заявками на покупку. Добавь предметы в портфель или открой их в терминале.'
			);
		const d = await fetchPro(best.slug);
		return reply(
			catalog[best.slug].name +
				' · ' +
				advice(catalog[best.slug], d.history?.data, d.history?.at || 0, d.depth, Date.now(), best.h),
			best.slug
		);
	}
	if (/перепродаж|что подешевело|скачки цен/.test(q)) {
		const flip = q.includes('перепродаж');
		const row = movers(feed, now)
			.filter((r) =>
				flip
					? r.spread && r.spread > 0 && r.book!.buyers > 1 && r.volume >= 10
					: r.change != null && (q.includes('подешевело') ? r.change < 0 : r.change > 0)
			)
			.sort((a, b) => (flip ? b.spread! - a.spread! : Math.abs(b.change!) - Math.abs(a.change!)))[0];
		return row
			? reply(
					row.item.name +
						' · ' +
						(flip
							? 'спред ' + row.spread + ' пл. между заявками. Исполнение обеих сторон не гарантировано.'
							: 'изменение ' + row.change!.toFixed(1) + '% за сутки.') +
						' Объём ' +
						row.volume +
						'.',
					row.slug
				)
			: reply('Недостаточно свежих данных для сравнения.');
	}
}
