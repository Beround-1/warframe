import { lazy, Suspense, useState, useMemo, useEffect, useRef } from 'react';
import {
	Activity,
	ChartNoAxesCombined,
	ChevronRight,
	Search,
	Store,
	Gem,
	TrendingUp,
	Star,
} from 'lucide-react';
import { HOUR, DAY, comparisonSummary, impact, type Visit, type Point } from '../../utils/tenno';
import { baroRevisitScenario, itemPatchNotes } from '../../utils/analysis';
import { Change, Head, Plat, Period, Watch, Outside, RelicIcon, RowLink } from './Atoms';
import { date, itemUrl, num, route, type Model } from './model';
import { Forecast, MarketNav, Reports, Scenarios } from './Research';
import { loadouts } from '../../data/loadouts';
import { DailyPage, DailyChart } from './Daily';
import { PriceTransfer } from './PriceTransfer';
import { boardRow, recentBoard } from '../../utils/daily';
import { currentOffer, marketWindows } from '../../utils/market';

const Pro = lazy(() => import('./MarketPro'));
const Chart = lazy(() => import('./PriceChart'));
const Sets = lazy(() => import('./Sets').then((x) => ({ default: x.Sets })));
const categories = ['Объём', 'Рост', 'Снижение', 'Дорогие', 'Избранное'];
const groups: Record<string, string> = {
	all: 'Все категории',
	set: 'Наборы',
	mod: 'Моды',
	arcane_enhancement: 'Мистификаторы',
	prime: 'Детали Прайм',
	relic: 'Реликвии',
	weapon: 'Оружие',
	other: 'Прочее',
};
const patch = { t: Date.parse('2026-12-09T00:00:00Z'), label: 'Тау 45.0' };
function history(m: Model, key: string) {
	return m.visits.filter((v) => v.offers.some((o) => m.lookup(o.name) === key));
}
function Name({ m, slug }: { m: Model; slug: string }) {
	const item = m.catalog!.items[slug];
	return (
		<span className="vertical">
			<b>
				{item.ru}
				{item.rank != null && <small className="rank">R{item.rank}</small>}
			</b>
			<small>{item.name}</small>
		</span>
	);
}
function ranked(m: Model, mode: number, q = '', group = 'all', directory = false) {
	const catalog = m.catalog;
	if (!catalog) return [];
	const source =
		mode === 4
			? m.favorites.filter((k) => catalog.items[k]?.slug)
			: directory
				? Object.keys(catalog.items).filter((s) => catalog.items[s].slug)
				: catalog.tracked;
	return source
		.filter((k) => {
			const p = m.prices[k],
				item = catalog.items[k];
			if (group !== 'all' && item.group !== group) return false;
			if (![item.name, item.ru].join(' ').toLowerCase().includes(q.toLowerCase().trim())) return false;
			if (mode === 4) return true;
			if (p?.stale || !p?.usable) return mode === 0;
			if (mode === 1 || mode === 2)
				return p && p.volume >= 5 && p.n >= 2 && (mode === 1 ? (p.change ?? 0) > 0 : (p.change ?? 0) < 0);
			return mode === 0 || p;
		})
		.sort((a, b) => {
			const x = m.prices[a],
				y = m.prices[b];
			if (Boolean(x?.stale) !== Boolean(y?.stale)) return x?.stale ? 1 : -1;
			if (mode === 3) return (y?.price ?? 0) - (x?.price ?? 0);
			if (mode === 1 || mode === 2) return ((y?.change ?? 0) - (x?.change ?? 0)) * (mode === 1 ? 1 : -1);
			return (y?.volume ?? 0) - (x?.volume ?? 0);
		});
}
function Quotes({ m, slug }: { m: Model; slug: string }) {
	const book = m.books[slug]?.at(-1);
	if (!book) return <p className="help">Снимка объявлений пока нет.</p>;
	return (
		<>
			<div className="duoStats">
				<div>
					<small>Лучшая заявка на покупку</small>
					<strong>
						{num(book.bid)} <Plat />
					</strong>
					<small>
						{book.buyers} заявок · лот {book.bidUnits ?? 1} шт.
					</small>
				</div>
				<div>
					<small>Продают от</small>
					<strong>
						{num(book.ask)} <Plat />
					</strong>
					<small>
						{book.sellers} предложений · лот {book.askUnits ?? 1} шт.
					</small>
				</div>
			</div>
			<p className="help">
				Объявления онлайн · {date(book.t, true)}
				{m.now - book.t > 6 * HOUR ? ' · устарели' : ''}. Время округлено до часа. Число заявок не считается
				объёмом продаж.
			</p>
		</>
	);
}
function ComparePeriods({ m, slug }: { m: Model; slug: string }) {
	const rows = marketWindows(m.feed.market.closed[slug], m.now);
	if (!rows.some((r) => r.stat)) return null;
	return (
		<table className="marketTable">
			<caption>Закрытые ордера по периодам</caption>
			<thead>
				<tr>
					<th scope="col">Период</th>
					<th scope="col">Цена, пл.</th>
					<th scope="col">Δ цены</th>
					<th scope="col">Объём</th>
				</tr>
			</thead>
			<tbody>
				{rows.map(({ days, stat }) => (
					<tr key={days}>
						<th scope="row">{days === 1 ? '24 ч' : days + ' дн.'}</th>
						{stat ? (
							<>
								<td>
									<b>{num(stat.price, 2)}</b>
								</td>
								<td>
									<Change n={stat.change} />
								</td>
								<td>{num(stat.volume, 0)}</td>
							</>
						) : (
							<td colSpan={3} className="muted">
								Мало данных
							</td>
						)}
					</tr>
				))}
			</tbody>
		</table>
	);
}

function Price({ m, slug, compact = false }: { m: Model; slug: string; compact?: boolean }) {
	const item = m.catalog?.items[slug];
	const stat = m.prices[slug];
	const d = m.options.days;
	const step = d === 1 ? HOUR : DAY;
	const reference = m.feed.primes?.data[slug];
	const referenceAt = m.feed.primes?.at;
	const freshBook = (m.books[slug]?.at(-1)?.t ?? 0) > m.now - 6 * HOUR;
	const prime = !!(
		reference &&
		referenceAt &&
		m.now - referenceAt < 6 * HOUR &&
		(!stat || stat.stale) &&
		!freshBook
	);
	const primeHistory = m.details[slug]?.primeHistory;
	const book = !prime && (!stat || (!!stat.stale && freshBook));
	const end = Math.floor(m.now / step) * step + (book || prime ? step : 0);
	const snapshots = m.books[slug];
	const records = useMemo(() => {
		const groups = new Map<number, Point>();
		if (prime && reference && referenceAt) {
			const latest = { t: referenceAt, price: reference.avg, volume: reference.today };
			for (const p of [...(primeHistory ?? []), latest].sort((a, b) => a.t - b.t)) {
				const t = Math.floor(p.t / step) * step;
				if (t >= end - d * DAY && t < end) groups.set(t, p);
			}
			return [...groups.values()];
		}
		if (!book && stat) return stat.rows;
		for (const snap of snapshots ?? []) {
			const t = Math.floor(snap.t / step) * step;
			if (snap.ask && t >= end - d * DAY && t < end)
				groups.set(t, { t, price: snap.ask, volume: snap.sellers });
		}
		return [...groups.values()];
	}, [snapshots, stat, step, d, end, book, prime, primeHistory, reference, referenceAt]);
	if (!item)
		return (
			<p className="empty">
				{m.error || m.feed.issues.includes('market')
					? 'Нет свежей сводки. Объявления можно проверить на Warframe.market.'
					: 'Собираем первые рыночные данные…'}
			</p>
		);
	const events = [
		...(d === 1 ? [] : (m.feed.notes?.data.map((n) => ({ t: n.at, label: n.version })) ?? [patch])),
		...(m.world?.news ?? []).flatMap((n) => {
			const version = n.link.match(/\/patch-notes\/pc\/(\d+-\d+-\d+)/)?.[1];
			return version && !m.feed.notes && version !== '45-0-0'
				? [{ t: n.at, label: version.replaceAll('-', '.') }]
				: [];
		}),
		...history(m, slug).map((v) => ({ t: v.start, label: 'Баро' })),
	];
	const periods = d === 1 ? 24 : d;
	const price = book || prime ? records.at(-1)?.price : stat?.price;
	const paused = (m.feed.marketRetryAt ?? 0) > m.now;
	const quote =
		!compact && !prime && (!stat || stat.stale) && !freshBook && recentBoard(m.board, m.now)
			? boardRow(m.board, item)?.at(-1)
			: undefined;
	const unopened = !compact && m.id !== slug && !stat && !snapshots?.length && !prime && !paused && !quote;
	if (unopened)
		return (
			<>
				<Name m={m} slug={slug} />
				<p className="help">Цены этого предмета загружаются по запросу.</p>
				<a className="textLink" href={itemUrl(slug)}>
					Загрузить цены и объявления <ChevronRight size={16} />
				</a>
			</>
		);
	return (
		<>
			<div className="between priceTitle">
				{compact ? (
					<a href={itemUrl(slug)}>
						<Name m={m} slug={slug} />
						<ChevronRight size={18} />
					</a>
				) : (
					<Name m={m} slug={slug} />
				)}
				<Watch m={m} slug={slug} />
			</div>
			{(item.subtype || item.sculpture) && (
				<small className="muted">
					Вариант · {item.sculpture ? 'Без звёзд' : item.subtype === 'regular' ? 'Обычный' : item.subtype}
				</small>
			)}
			{!compact && item.subtype === 'regular' && !m.feed.market.closed[slug] && !!snapshots?.length && (
				<p className="help">
					Истории закрытых ордеров для обычной версии пока нет. Цены без указания версии и предложения
					Atragraph исключены.
				</p>
			)}
			{quote && m.board && (
				<div className="offerHint">
					<b>Дневные заявки · {date(m.board.dates.at(-1)!, true)}</b>
					<p>
						{quote[0]
							? 'Продают от ' + num(quote[0]) + ' пл.' + ((quote[2] ?? 1) > 1 ? ' × ' + quote[2] : '')
							: 'Нет продавцов'}
						{' · '}
						{quote[1]
							? 'Покупают за ' + num(quote[1]) + ' пл.' + ((quote[3] ?? 1) > 1 ? ' × ' + quote[3] : '')
							: 'Нет покупателей'}
					</p>
					<small>Цена за штуку. История предложений за 30 дней приведена ниже.</small>
				</div>
			)}
			{m.fetching === slug && (
				<p role="status" className="help">
					{paused ? 'Читаем сохранённые снимки…' : 'Запрашиваем историю и объявления…'}
				</p>
			)}
			{prime && !compact && m.id !== slug && (
				<a className="textLink" href={itemUrl(slug)}>
					{paused ? 'Открыть историю WFInfo' : 'Загрузить цены и объявления'} <ChevronRight size={16} />
				</a>
			)}
			{!paused && m.failedItem === slug && (
				<p role="status" className="warning">
					Не удалось получить свежую цену.{' '}
					<button className="textLink" onClick={m.retry}>
						Повторить
					</button>
				</p>
			)}
			{paused && !compact && (!stat || stat.stale) && (
				<p className="warning">
					Обновление Warframe.market приостановлено до {date(m.feed.marketRetryAt!, true)}.{' '}
					{prime && referenceAt
						? 'Осталась сводка WFInfo от ' + date(referenceAt, true) + '.'
						: book && snapshots?.length
							? 'Остались снимки объявлений от ' + date(snapshots.at(-1)!.t, true) + ' (не объём продаж).'
							: quote && m.board
								? 'Остались дневные заявки Yumeo от ' + date(m.board.dates.at(-1)!, true) + '.'
								: stat
									? 'Остались устаревшие закрытые ордера от ' + date(stat.at, true) + '.'
									: 'Актуальные объявления можно открыть по ссылке ниже.'}
				</p>
			)}
			{records.length > 0 && (
				<div className="quoteLine">
					<strong>
						{num(price, 2)} <Plat />
					</strong>
					<Change n={book || prime ? undefined : stat?.change} />
					<span className="muted">
						{prime ? 'Оценка WFInfo' : book ? 'Мин. предложение' : 'Объём ' + num(stat?.volume)}
					</span>
				</div>
			)}
			{records.length ? (
				<Suspense fallback={<div className="chart skeleton" />}>
					<Chart
						rows={records}
						events={JSON.stringify(events)}
						days={d}
						end={end}
						book={book}
						prime={prime}
					/>
				</Suspense>
			) : (
				!quote &&
				m.fetching !== slug && (
					<p className="empty">За этот период нет цен. Выбери другое окно или проверь объявления.</p>
				)
			)}
			{records.length > 0 && (
				<div className="legend">
					<span>{prime ? 'WFInfo' : book ? 'Мин. предложение' : 'Закрытые ордера'}</span>
					<span>{prime ? 'Объём за день' : book ? 'Число предложений' : 'Объём ордеров'}</span>
					<small>
						{records.length} из {periods} {d === 1 ? 'ч' : 'дн.'}
						{records.length < periods ? ' · пропуски ' + (periods - records.length) : ''} · UTC
					</small>
				</div>
			)}
			{stat?.stale && !prime && (
				<p className="warning">
					Устаревшие закрытые ордера · {date(stat.at, true)}
					{book && snapshots?.length
						? ' · показаны снимки объявлений от ' + date(snapshots.at(-1)!.t, true)
						: ''}
				</p>
			)}
			{prime && reference && referenceAt && (
				<p className="help">
					WFInfo · {date(referenceAt, true)}. Объём с начала дня на момент снимка · {num(reference.today)}.
					Берём последний снимок каждого интервала. Пропуски оставляем пустыми.
				</p>
			)}
			{!prime &&
				reference &&
				(!stat || stat.stale) &&
				m.feed.primes &&
				m.now - m.feed.primes.at < 6 * HOUR && (
					<div className="offerHint">
						<b>
							Оценка WFInfo · {num(reference.avg)} <Plat />
						</b>
						<p>
							Объём сегодня · {num(reference.today)}. Получено {date(m.feed.primes.at, true)}. Эта сводка
							считается отдельно от графика.
						</p>
					</div>
				)}
			{!prime && !book && stat && !stat.usable && (
				<p className="warning">Мало наблюдений или резкий выброс. Эта цена исключена из расчёта дохода.</p>
			)}
			{!compact && (
				<>
					{!prime && book && !!records.length && (
						<p className="help">
							Для каждого интервала показаны минимальная цена и число предложений в последнем снимке.
						</p>
					)}
					<ComparePeriods m={m} slug={slug} />
					{m.feed.market.closed[slug] && !stat?.stale && (
						<p className="help">
							Закрытые ордера · {date(m.feed.market.closed[slug].at, true)}. Цена взвешена по объёму.
							Изменение рассчитано к предыдущему периоду той же длины. Закрытие ордера не подтверждает сделку
							в игре.
						</p>
					)}
					<Quotes m={m} slug={slug} />
					<div className="between actions">
						<a className="textLink" href={'#market/pro/' + slug}>
							Market Pro ↗
						</a>
						<Outside url={'https://warframe.market/items/' + slug}>На Warframe.market</Outside>
						{item.ducats != null && <small>{item.ducats} дук.</small>}
					</div>
					<div className="stockInline">
						<a className="textLink" href={'#desk/limits/' + slug}>
							Отслеживать цену <ChevronRight size={16} />
						</a>
						<a className="textLink" href={'#desk/journal/' + slug}>
							Записать обмен <ChevronRight size={16} />
						</a>
					</div>
				</>
			)}
		</>
	);
}

export function MarketPreview({ m }: { m: Model }) {
	const [chosen, setChosen] = useState('');
	if (m.reference && m.feed.primes) {
		const refs = Object.entries(m.feed.primes.data)
			.filter(([slug]) => m.catalog?.items[slug])
			.sort((a, b) => b[1].today - a[1].today)
			.slice(0, 5);
		return (
			<section className="panel marketPreview">
				<Head icon={<ChartNoAxesCombined />} label="Прайм-рынок" href="#market/prime" action="Все цены" />
				<p className="help">
					WFInfo · {date(m.feed.primes.at, true)}. Оценка и объём за текущий день. История закрытых ордеров
					устарела или неполна.
				</p>
				{refs.map(([slug, p]) => (
					<a className="earnRow" href={itemUrl(slug)} key={slug}>
						<div>
							<b>{m.catalog?.items[slug]?.ru}</b>
							<small>Объём · {num(p.today)}</small>
						</div>
						<strong>
							{num(p.avg)} <Plat />
						</strong>
						<span className="meter">
							<i style={{ width: (100 * p.today) / Math.max(1, refs[0][1].today) + '%' }} />
						</span>
					</a>
				))}
			</section>
		);
	}
	const eligible = ranked(m, 0).filter((k) => m.prices[k]?.usable && !m.prices[k]?.stale);
	const keys = eligible.slice(0, 4);
	const slug = chosen || keys[0];
	return (
		<section className="panel marketPreview">
			<Head icon={<ChartNoAxesCombined />} label="Рынок">
				<Period m={m} long />
			</Head>
			<Price compact m={m} slug={slug} />
			<div className="between subHead">
				<h3>Лидеры по объёму · {eligible.length} в сравнении</h3>
				<a href="#market" className="textLink">
					Все предметы <ChevronRight size={15} />
				</a>
			</div>
			{keys.map((k) => (
				<button key={k} className="miniRow" aria-pressed={k === slug} onClick={() => setChosen(k)}>
					<span>{m.catalog!.items[k].ru}</span>
					<b>
						{num(m.prices[k]?.price)} <Plat />
					</b>
					<Change n={m.prices[k]?.change} />
				</button>
			))}
		</section>
	);
}
function AroundVisit({ m, v, slug }: { m: Model; v: Visit; slug: string }) {
	const effect = impact(m.feed.market.closed[slug]?.data.daily ?? [], v.start);
	const offer = v.offers.find((o) => m.lookup(o.name) === slug)!;
	return (
		<div className="study">
			<RowLink href={'#baro/' + v.start}>
				<b>
					{date(v.start)} · {offer.ducats} дук.
				</b>
				<span>{num(offer.credits)} кр.</span>
			</RowLink>
			{effect ? (
				<>
					<div className="between">
						<span>
							Цена · {num(effect.before.price)} → {num(effect.after.price)} <Plat />
						</span>
						<Change n={effect.price} />
					</div>
					<div className="between">
						<span>
							Объём · {num(effect.before.volume)} → {num(effect.after.volume)}
						</span>
						<Change n={effect.volume} />
					</div>
				</>
			) : (
				<small>Пока нет шести полных дней с наблюдениями.</small>
			)}
		</div>
	);
}
function Related({ m, slug }: { m: Model; slug: string }) {
	const item = m.catalog?.items[slug];
	const visits = history(m, slug);
	const points = m.feed.market.closed[slug]?.data.daily ?? [];
	const currentStat = m.prices[slug];
	const scenario = baroRevisitScenario(
		points,
		visits,
		currentStat && !currentStat.stale ? currentStat.price : undefined
	);
	const patches = itemPatchNotes(item, m.feed.notes?.data, visits.length > 0);
	const relics = m.all.filter((x) => x.r.rewards.some((w) => w.key === slug));
	const used = loadouts.filter((b) => b.mods.some((name) => m.lookup(name) === slug));
	const methods = m.catalog?.methods?.filter((method) => method.drops.some((w) => w.key === slug)) ?? [];
	return (
		<>
			{patches.length > 0 && (
				<section className="panel">
					<Head icon={<Activity />} label="Упоминания в патчах" count={patches.length} />
					<p className="help">
						Эти обновления PC затрагивают связанную тему ({patches[0].topics.join(', ')}). Проверь изменения
						перед оценкой цены.
					</p>
					{patches.map((n) => (
						<RowLink key={n.version} href={n.url}>
							<b>Патч {n.version}</b>
							<span>{date(n.at)}</span>
						</RowLink>
					))}
				</section>
			)}
			{visits.length > 0 && (
				<section className="panel">
					<Head icon={<Store />} label="Визиты Баро" count={visits.length} />
					<p className="help">
						Сравниваем 3 полных дня до прибытия с 3 днями после отъезда по UTC. На цену могли повлиять и
						другие события.
					</p>
					<div className="headline">
						<h3>Сценарий повторной поставки</h3>
						{scenario.priceDelta ? (
							<>
								<p>
									Сопоставимых визитов: {scenario.comparable} из {scenario.totalVisits}. Цена менялась от{' '}
									{num(scenario.priceDelta.min)}% до {num(scenario.priceDelta.max)}% (медиана{' '}
									{num(scenario.priceDelta.mid)}%).
									{scenario.volumeDelta &&
										` Объём: от ${num(scenario.volumeDelta.min)}% до ${num(scenario.volumeDelta.max)}% (медиана ${num(scenario.volumeDelta.mid)}%).`}
								</p>
								{scenario.projected && (
									<p>
										Ориентир после возврата от текущей цены: {num(scenario.projected.low)} –{' '}
										{num(scenario.projected.high)} пл. (медиана {num(scenario.projected.mid)} пл.).
									</p>
								)}
							</>
						) : (
							<p>
								Прогноз по повторному визиту не строится: {scenario.refusalReason} Ниже приведены все
								доступные прошлые визиты ({scenario.totalVisits}).
							</p>
						)}
					</div>
					{visits.map((v) => (
						<AroundVisit m={m} slug={slug} v={v} key={v.start} />
					))}
				</section>
			)}
			{relics.length > 0 && (
				<section className="panel">
					<Head icon={<Gem />} label="Где добыть" count={relics.length} />
					<div className="scrollList">
						{relics.map(({ r }) => (
							<RowLink key={r.id} href={route(undefined, r)}>
								<RelicIcon tier={r.tier} />
								<b>{r.id}</b>
								<small>{r.sources.length ? 'Миссии' : 'Из запаса'}</small>
							</RowLink>
						))}
					</div>
				</section>
			)}
			{!!methods.length && (
				<section className="panel">
					<Head icon={<Gem />} label="Миссии" count={methods.length} />
					{methods.map((method) => (
						<RowLink key={method.node} href={'#farm/compare/' + encodeURIComponent(method.node)}>
							{method.node} · {method.mode}
						</RowLink>
					))}
				</section>
			)}
			{used.length > 0 && (
				<section className="panel">
					<Head icon={<Activity />} label="Сборки с этим модом" />
					{used.map((b) => (
						<RowLink key={b.id} href={'#builds/' + b.id}>
							{b.name} · {b.task}
						</RowLink>
					))}
				</section>
			)}
		</>
	);
}
export function Market({ m }: { m: Model }) {
	const [category, set] = useState(0);
	const [query, search] = useState('');
	const [group, setGroup] = useState('all');
	const [limit, show] = useState(60);
	const listHeading = useRef<HTMLHeadingElement>(null);
	const detailHeading = useRef<HTMLHeadingElement>(null);
	const selected = m.id && m.catalog?.items[m.id]?.slug ? m.id : '';
	const previous = useRef(selected);
	useEffect(() => {
		// On narrow screens the list moves below the selected item. Keep keyboard focus in view.
		if (previous.current === selected) return;
		previous.current = selected;
		const target = selected ? detailHeading.current : listHeading.current;
		target?.focus({ preventScroll: true });
		target?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
	}, [selected]);
	const keys = useMemo(
		() => ranked(m, category, query, group, true),
		[m.prices, m.catalog, m.favorites, query, group, category]
	);
	if (m.id === 'pro')
		return (
			<Suspense fallback={<p>Загрузка Market Pro…</p>}>
				{m.catalog?<Pro m={m} />:<p>Загрузка каталога…</p>}
			</Suspense>
		);
	if (m.id === 'prime' || m.id === 'rivens') return <Reports key={m.id} m={m} />;
	if (m.id === 'daily') return <DailyPage m={m} />;
	if (m.id === 'outlook') return <Scenarios m={m} />;
	if (m.id === 'sets')
		return (
			<Suspense fallback={<p className="empty">Сравниваем комплекты…</p>}>
				<Sets m={m} />
			</Suspense>
		);
	const slug = selected || keys[0];
	return (
		<>
			<div className="pageTitle">
				<div>
					<small>WARFRAME.MARKET · PC + CROSSPLAY</small>
					<h1>Рынок платины</h1>
				</div>
				<Period m={m} long />
			</div>
			<MarketNav />
			<PriceTransfer m={m} />
			<div className="columns marketPage">
				<section className="panel directory">
					<Head headingRef={listHeading} icon={<TrendingUp />} label="Предметы" count={keys.length} />
					<select
						className="directorySelect"
						value={group}
						onChange={(e) => {
							setGroup(e.target.value);
							show(60);
						}}
						aria-label="Категория предмета"
					>
						{Object.entries(groups).map(([k, v]) => (
							<option value={k} key={k}>
								{v}
							</option>
						))}
					</select>
					<label className="search">
						<Search size={18} />
						<input
							type="search"
							placeholder="Название на русском или английском"
							aria-label="Поиск предмета"
							value={query}
							onChange={(e) => {
								search(e.target.value);
								show(60);
							}}
						/>
					</label>
					<div className="chips">
						{categories.map((name, i) => (
							<button
								aria-pressed={category === i}
								key={name}
								onClick={() => {
									set(i);
									show(60);
								}}
							>
								{i === 4 && <Star size={14} />}
								{name}
							</button>
						))}
					</div>
					{category === 0 && (
						<p className="help">
							{(() => {
								const s = comparisonSummary(m.feed, m.now);
								return `В каталоге ${num(s.catalogTotal, 0)} поз., автосбор ${num(s.tracked, 0)}. В сравнении за 24 ч — ${num(s.fresh24h, 0)}, за 7 дн. — ${num(s.fresh7d, 0)}${s.stale ? `, устарело ${num(s.stale, 0)}` : ''}. Позиции с устаревшей ценой исключены из рекомендаций. `;
							})()}
							<a href="#market/daily" className="textLink">
								Ежедневные заявки по всему рынку
							</a>
						</p>
					)}
					{(category === 1 || category === 2) && (
						<p className="help">От пяти единиц за период и двух точек. Динамика к предыдущему периоду.</p>
					)}
					<div className="marketRow labels">
						<span>Предмет</span>
						<span>Объём</span>
						<span>Цена</span>
						<span>Δ %</span>
					</div>
					<div className="scrollList">
						{keys.slice(0, limit).map((k) => {
							const p = m.prices[k];
							const offer = !p ? currentOffer(m.books[k], m.now) : undefined;
							return (
								<a
									key={k}
									href={itemUrl(k)}
									className="marketRow"
									aria-current={k === slug ? 'true' : undefined}
									onClick={(e) => {
										if (k === selected && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey)
											detailHeading.current?.focus();
									}}
								>
									<span className="vertical">
										<Name m={m} slug={k} />
										{p && (
											<small className="muted">
												{p.stale ? 'Устарела · ' : ''}
												{date(p.at, true)}
											</small>
										)}
										{offer && (
											<small className="muted">
												Продают · {date(offer.at, true)}
												{offer.units > 1 ? ' · лот ' + offer.units : ''}
											</small>
										)}
									</span>
									<span>{p?.stale ? 'Архив' : num(p?.volume)}</span>
									<b>
										{p ? (
											<>
												{num(p.price)} <Plat />
											</>
										) : offer ? (
											<>
												от {num(offer.price)} <Plat />
											</>
										) : (
											<ChevronRight size={16} />
										)}
									</b>
									<Change n={p?.stale ? undefined : p?.change} />
								</a>
							);
						})}
						{keys.length > limit && (
							<button className="textLink" onClick={() => show(limit + 60)}>
								Показать ещё · {keys.length - limit}
							</button>
						)}
						{!keys.length && (
							<p className="empty">
								{m.loading
									? 'Получаем данные…'
									: category === 4
										? 'Добавляй предметы звёздочкой у графика.'
										: 'Нет совпадений. Сбрось фильтр или измени запрос.'}
							</p>
						)}
					</div>
				</section>
				<div className="stack detail">
					<section className="panel marketDetail">
						<Head headingRef={detailHeading} icon={<Activity />} label="Динамика цены" />
						{!slug && m.catalog ? (
							<p className="empty">Выбери предмет из каталога.</p>
						) : (
							<Price m={m} slug={slug} />
						)}
						<a className="backMobile" href="#market">
							К списку предметов
						</a>
					</section>
					{slug && (
						<>
							<Forecast m={m} slug={slug} />
							{boardRow(m.board, m.catalog?.items[slug]) && <DailyChart m={m} slug={slug} key={slug} />}
							<Related m={m} slug={slug} />
						</>
					)}
				</div>
			</div>
		</>
	);
}
