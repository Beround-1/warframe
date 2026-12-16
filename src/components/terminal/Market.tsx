import { lazy, Suspense, useState, useMemo } from 'react';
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
import { HOUR, DAY, impact, type Visit, type Point } from '../../utils/tenno';
import { withBase } from '../../utils/url';
import { Change, Head, Plat, Period, Watch, Outside, RelicIcon, RowLink } from './Atoms';
import { date, itemUrl, num, route, type Model } from './model';

const Chart = lazy(() => import('./PriceChart'));
const categories = ['Объём', 'Рост', 'Снижение', 'Дорогие', 'Избранное'];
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
function ranked(m: Model, mode: number, q = '') {
	const catalog = m.catalog;
	if (!catalog) return [];
	const source = mode === 4 ? m.favorites.filter((k) => catalog.items[k]?.slug) : catalog.tracked;
	return source
		.filter((k) => {
			const p = m.prices[k],
				item = catalog.items[k];
			if (![item.name, item.ru].join(' ').toLowerCase().includes(q.toLowerCase().trim())) return false;
			if (mode === 4) return true;
			if (p?.stale) return mode === 0;
			if (mode === 1 || mode === 2)
				return (
					p && p.volume >= 5 && p.n >= 2 && (mode === 1 ? (p.change ?? 0) > 0 : (p.change ?? 0) < 0)
				);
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
					<small>{book.buyers} заявок</small>
				</div>
				<div>
					<small>Продают от</small>
					<strong>
						{num(book.ask)} <Plat />
					</strong>
					<small>{book.sellers} предложений</small>
				</div>
			</div>
			<p className="help">
				Объявления онлайн · {date(book.t, true)}
				{m.now - book.t > 6 * HOUR ? ' · устарели' : ''}. Время округлено до часа.
			</p>
		</>
	);
}
function Price({ m, slug, compact = false }: { m: Model; slug: string; compact?: boolean }) {
	const item = m.catalog?.items[slug];
	const stat = m.prices[slug];
	const d = m.options.days;
	const step = d === 1 ? HOUR : DAY;
	const book = !stat;
	const end = Math.floor(m.now / step) * step + (book ? step : 0);
	const snapshots = m.books[slug];
	const records = useMemo(() => {
		if (stat) return stat.rows;
		const groups = new Map<number, Point>();
		for (const snap of snapshots ?? []) {
			const t = Math.floor(snap.t / step) * step;
			if (snap.ask && t >= end - d * DAY && t < end)
				groups.set(t, { t, price: snap.ask, volume: snap.sellers });
		}
		return [...groups.values()];
	}, [snapshots, stat, step, d, end]);
	if (!item)
		return (
			<p className="empty">
				{m.error || m.feed.issues.includes('market')
					? 'Нет свежей сводки. Объявления можно проверить на Warframe.market.'
					: 'Собираем первые рыночные данные…'}
			</p>
		);
	const events = [
		...(d === 1 ? [] : [patch]),
		...(m.world?.news ?? []).flatMap((n) => {
			const version = n.link.match(/\/patch-notes\/pc\/(\d+-\d+-\d+)/)?.[1];
			return version && version !== '45-0-0' ? [{ t: n.at, label: version.replaceAll('-', '.') }] : [];
		}),
		...history(m, slug).map((v) => ({ t: v.start, label: 'Баро' })),
	];
	const periods = d === 1 ? 24 : d;
	const price = stat?.price ?? records.at(-1)?.price;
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
			<div className="quoteLine">
				<strong>
					{num(price, 2)} <Plat />
				</strong>
				<Change n={stat?.change} />
				<span className="muted">{book ? 'Мин. предложение' : 'Объём ' + num(stat?.volume)}</span>
			</div>
			{records.length ? (
				<Suspense fallback={<div className="chart skeleton" />}>
					<Chart rows={records} events={JSON.stringify(events)} days={d} end={end} book={book} />
				</Suspense>
			) : (
				<p className="empty">За этот период нет цен. Выбери другое окно или проверь объявления.</p>
			)}
			<div className="legend">
				<span>{book ? 'Мин. цена' : 'Средняя цена'}</span>
				<span>{book ? 'Объявления' : 'Объём'}</span>
				<small>
					{records.length} из {periods} {d === 1 ? 'ч' : 'дн.'} · UTC
				</small>
			</div>
			{stat?.stale && <p className="warning">Старая выборка · {date(stat.at, true)}</p>}
			{!compact && (
				<>
					<p className="help">
						{stat
							? 'Закрытые ордера · ' +
								date(stat.at, true) +
								'. Цена взвешена по объёму. Изменение к предыдущему окну. Объём — ' +
								num(stat.volume) +
								' ед. Это косвенный показатель спроса. Фактические сделки в игре не проверяются.'
							: 'Истории закрытых ордеров нет. Показана минимальная цена продажи и число предложений по последнему снимку каждого интервала.'}
					</p>
					<Quotes m={m} slug={slug} />
					<div className="between actions">
						<Outside url={'https://warframe.market/items/' + slug}>На Warframe.market</Outside>
						{item.ducats != null && <small>{item.ducats} дук.</small>}
					</div>
				</>
			)}
		</>
	);
}

export function MarketPreview({ m }: { m: Model }) {
	const [chosen, setChosen] = useState('');
	const keys = ranked(m, 0)
		.filter((k) => m.prices[k] && !m.prices[k]?.stale)
		.slice(0, 4);
	const slug = chosen || keys[0];
	return (
		<section className="panel marketPreview">
			<Head icon={<ChartNoAxesCombined />} label="Рынок">
				<Period m={m} long />
			</Head>
			<Price compact m={m} slug={slug} />
			<div className="between subHead">
				<h3>Лидеры по объёму</h3>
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
	const visits = history(m, slug);
	const points = m.feed.market.closed[slug]?.data.daily ?? [];
	const effects = visits
		.map((v) => impact(points, v.start)?.price)
		.filter((x): x is number => x !== undefined);
	const relics = m.all.filter((x) => x.r.rewards.some((w) => w.key === slug));
	const used = ['primed_continuity', 'primed_flow'].includes(slug);
	return (
		<>
			{visits.length > 0 && (
				<section className="panel">
					<Head icon={<Store />} label="Визиты Баро" count={visits.length} />
					<p className="help">
						Сравниваем 3 полных дня до прибытия с 3 днями после отъезда по UTC. На цену могли повлиять и
						другие события.
					</p>
					{effects.length >= 2 && (
						<div className="headline">
							<h3>Если мод вернётся</h3>
							<p>
								В прошлые разы цена менялась от {num(Math.min(...effects))}% до{' '}
								{num(Math.max(...effects))}%. Полных сравнений · {effects.length}. Для уверенного
								прогноза данных мало.
							</p>
						</div>
					)}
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
			{used && (
				<section className="panel">
					<RowLink href={withBase('/warframes/volt/#farm-build')}>Сборка Вольта для фарма</RowLink>
				</section>
			)}
		</>
	);
}
export function Market({ m }: { m: Model }) {
	const [category, set] = useState(0);
	const [query, search] = useState('');
	const keys = ranked(m, category, query);
	const slug = m.id && m.catalog?.items[m.id]?.slug ? m.id : (keys[0] ?? ranked(m, 0)[0]);
	return (
		<>
			<div className="pageTitle">
				<div>
					<small>WARFRAME.MARKET · PC + CROSSPLAY</small>
					<h1>Рынок платины</h1>
				</div>
				<Period m={m} long />
			</div>
			<div className="columns marketPage">
				<section className="panel directory">
					<Head icon={<TrendingUp />} label="Предметы" count={keys.length} />
					<label className="search">
						<Search size={18} />
						<input
							type="search"
							placeholder="Название на русском или английском"
							aria-label="Поиск предмета"
							value={query}
							onChange={(e) => search(e.target.value)}
						/>
					</label>
					<div className="chips">
						{categories.map((name, i) => (
							<button aria-pressed={category === i} key={name} onClick={() => set(i)}>
								{i === 4 && <Star size={14} />}
								{name}
							</button>
						))}
					</div>
					{(category === 1 || category === 2) && (
						<p className="help">
							От пяти единиц за период и двух точек. Динамика к предыдущему периоду.
						</p>
					)}
					<div className="marketRow labels">
						<span>Предмет</span>
						<span>Объём</span>
						<span>Цена</span>
						<span>Δ %</span>
					</div>
					<div className="scrollList">
						{keys.map((k) => (
							<a
								key={k}
								href={itemUrl(k)}
								className="marketRow"
								aria-current={k === slug ? 'true' : undefined}
							>
								<Name m={m} slug={k} />
								<span>{m.prices[k]?.stale ? 'Архив' : num(m.prices[k]?.volume)}</span>
								<b>
									{num(m.prices[k]?.price)} <Plat />
								</b>
								<Change n={m.prices[k]?.stale ? undefined : m.prices[k]?.change} />
							</a>
						))}
						{!keys.length && (
							<p className="empty">
								{m.loading
									? 'Получаем данные…'
									: category === 4
										? 'Добавляй предметы звёздочкой у графика.'
										: 'Нет совпадений в отслеживаемом каталоге.'}
							</p>
						)}
					</div>
				</section>
				<div className="stack detail">
					<section className="panel marketDetail">
						<Head icon={<Activity />} label="Динамика цены" />
						<Price m={m} slug={slug} />
						<a className="backMobile" href="#market">
							К списку предметов
						</a>
					</section>
					{slug && <Related m={m} slug={slug} />}
				</div>
			</div>
		</>
	);
}
