import { useState, useMemo } from 'react';
import { Store, CalendarDays, ChevronRight, Search, Hourglass } from 'lucide-react';
import { DAY, impact } from '../../utils/tenno';
import { date, num, itemUrl, type Model } from './model';
import { Change, Head, Plat, Period, Outside } from './Atoms';
import { quoteDiscount, basket } from '../../utils/analysis';
import { boardRow, recentBoard } from '../../utils/daily';
import type { Visit } from '../../utils/tenno';

function ModBasket({ m, visit, limit }: { m: Model; visit: Visit; limit: number }) {
	const [mode, set] = useState<'market' | 'bid'>();
	const { catalog, board, prices } = m;
	const current = recentBoard(board, m.now);
	const mods = useMemo(
		() =>
			visit.offers.flatMap((o) => {
				const slug = m.lookup(o.name);
				const item = slug ? catalog?.items[slug] : undefined;
				if (!slug || !item || item.group !== 'mod' || item.rank !== 0) return [];
				const stat = prices[slug];
				const pair = current ? boardRow(board, item)?.at(-1) : undefined;
				return [
					{
						slug,
						ducats: o.ducats,
						credits: o.credits,
						market: stat?.usable && !stat.stale ? stat.price : 0,
						bid: pair && (pair[3] ?? 1) === 1 && (!pair[0] || pair[0] >= pair[1]) ? pair[1] : 0,
					},
				];
			}),
		[catalog, visit, board, prices, current]
	);
	const source = mode ?? (mods.some((x) => x.market) ? 'market' : 'bid');
	const selection = useMemo(
		() =>
			basket(
				mods.map((x) => ({ ...x, price: x[source] })),
				limit
			),
		[mods, limit, source]
	);
	if (!mods.length) return null;
	return (
		<div className="offerHint basket">
			<div className="between">
				<b>Подбор модов · {num(limit, 0)} дук.</b>
				<div className="segments">
					<button aria-pressed={source === 'market'} onClick={() => set('market')}>
						Рынок
					</button>
					<button aria-pressed={source === 'bid'} onClick={() => set('bid')}>
						Спрос
					</button>
				</div>
			</div>
			{selection.mods.length ? (
				<>
					{selection.mods.map((x) => (
						<a className="between" href={itemUrl(x.slug)} key={x.slug}>
							<span>{catalog!.items[x.slug].ru}</span>
							<b>
								{num(x.price)} <Plat />
							</b>
						</a>
					))}
					<div className="between">
						<small>
							{num(selection.ducats)} дук. · {num(selection.credits)} кр.
						</small>
						<b>
							≈ {num(selection.value)} <Plat />
						</b>
					</div>
				</>
			) : (
				<p>Нет подходящих модов с ценой. Измени бюджет или источник.</p>
			)}
			<p>
				{visit.start <= m.now && m.now < visit.end ? 'В продаже' : 'Архивный ассортимент'} ·{' '}
				{date(visit.start).replace(/\.$/, '')}. Максимальная суммарная оценка по одному экземпляру
				каждого мода R0 в пределах бюджета.{' '}
				{source === 'market'
					? 'Свежие закрытые ордера за выбранный период.'
					: 'Дневные заявки покупателей за одну штуку' +
						(board ? ' · ' + date(board.dates.at(-1)!, true) : '') +
						'.'}{' '}
				Цены меняются, обмен не гарантирован.
			</p>
		</div>
	);
}

export function VisitTime({ m }: { m: Model }) {
	const b = m.world?.trader;
	if (!b || b.end <= m.now) return <p className="help">Ожидаем расписание от World State.</p>;
	const active = b.start <= m.now;
	const left = (active ? b.end : b.start) - m.now;
	return (
		<div className="traderTime">
			<span className="kicker">
				<Hourglass size={14} />
				{active ? 'Улетит' : 'Прибудет'} через {Math.floor(left / DAY)} дн.{' '}
				{Math.floor((left % DAY) / 3600000)} ч {Math.floor((left % 3600000) / 60000)} мин
			</span>
			<h3>{b.location}</h3>
			<span>
				{date(b.start, true)} — {date(b.end, true)}
			</span>
		</div>
	);
}
export function Baro({ m }: { m: Model }) {
	const [query, search] = useState('');
	const [mods, filter] = useState(false);
	const [budget, setBudget] = useState('');
	const [efficiency, toggleEfficiency] = useState(false);
	const visit = m.visits.find((v) => v.start === Number(m.id)) ?? m.visits[0];
	const active = m.world?.trader.start && m.world.trader.start <= m.now && m.world.trader.end > m.now;
	const offers =
		visit?.offers
			.map((o) => {
				const slug = m.lookup(o.name);
				const item = slug ? m.catalog?.items[slug] : undefined;
				const stat = slug && m.prices[slug]?.usable && !m.prices[slug]?.stale ? m.prices[slug] : undefined;
				const study = slug
					? impact(m.feed.market.closed[slug]?.data.daily ?? [], visit.start)
					: undefined;
				return { ...o, slug, item, stat, study };
			})
			.filter(
				(o) =>
					(!mods || o.item?.rank != null) &&
					[o.name, o.item?.ru].join(' ').toLowerCase().includes(query.trim().toLowerCase())
			)
			.filter((o) => !budget || o.ducats <= Number(budget))
			.sort(
				(a, b) =>
					(b.stat?.price ?? 0) / (efficiency ? Math.max(1, b.ducats) : 1) -
					(a.stat?.price ?? 0) / (efficiency ? Math.max(1, a.ducats) : 1)
			) ?? [];
	const ideas = [...new Set(m.visits.flatMap((v) => v.offers.map((o) => m.lookup(o.name))))]
		.flatMap((key) => {
			if (!key || m.catalog?.items[key]?.group !== 'mod') return [];
			const entry = m.feed.market.closed[key];
			if (!entry || m.now - entry.at > 14400000) return [];
			const comparison = quoteDiscount(entry.data.daily, m.books[key]?.at(-1), m.now);
			return comparison && comparison.discount <= -5 ? [{ key, ...comparison }] : [];
		})
		.sort((a, b) => a.discount - b.discount)
		.slice(0, 6);
	return (
		<>
			<div className="pageTitle">
				<div>
					<small>ТОРГОВЕЦ БЕЗДНЫ</small>
					<h1>Баро Ки’Тиир</h1>
				</div>
				<Period m={m} long />
			</div>
			<div className="columns baroPage">
				<div className="stack">
					<section className="panel">
						<Head icon={<Store />} label={active ? 'Уже в реле' : 'Ближайший визит'} />
						<VisitTime m={m} />
						{!m.world?.trader.offers.length && (
							<p className="help">Ассортимент появится после открытия магазина.</p>
						)}
					</section>
					<section className="panel">
						<Head icon={<Store />} label="Моды со скидкой" count={ideas.length} />
						<p className="help">
							Из всего архива. Предложение дешевле средней за неделю минимум на 5%. От пяти продавцов и
							30 единиц объёма. Проверь цену перед обменом.
						</p>
						{ideas.map((x) => (
							<a className="earnRow" href={itemUrl(x.key)} key={x.key}>
								<div>
									<b>{m.catalog?.items[x.key].ru}</b>
									<small>
										От {num(x.ask)} пл. · за неделю {num(x.avg)} пл.
									</small>
								</div>
								<Change n={x.discount} />
							</a>
						))}
						{!ideas.length && <p className="empty">Подходящих предложений сейчас нет.</p>}
					</section>
					<section className="panel">
						<Head icon={<CalendarDays />} label="Визиты" count={m.visits.length} />
						<label className="field mobileSelect">
							<span>Дата визита</span>
							<select value={visit?.start} onChange={(e) => (location.hash = '#baro/' + e.target.value)}>
								{m.visits.map((v) => (
									<option key={v.start} value={v.start}>
										{date(v.start)}
									</option>
								))}
							</select>
						</label>
						<div className="visitList">
							{m.visits.map((v) => (
								<a
									href={'#baro/' + v.start}
									key={v.start}
									aria-current={visit === v ? 'true' : undefined}
									className="rowLink"
								>
									<b>{date(v.start)}</b>
									<span>{v.offers.length} поз.</span>
									<ChevronRight size={16} />
								</a>
							))}
						</div>
						<div className="actions">
							<Outside url="https://wiki.warframe.com/w/Module:Baro/data">Архив Warframe Wiki</Outside>
						</div>
					</section>
				</div>
				<section className="panel offers">
					<Head icon={<Store />} label={visit ? 'Предложения · ' + date(visit.start) : 'Ассортимент'} />
					<p className="help">
						Моды без улучшения. Изменение показывает разницу между тремя днями до визита и тремя после
						отъезда.
					</p>
					<div className="reportTools">
						<label className="field">
							<span>Запас дукатов</span>
							<input
								type="number"
								value={budget}
								min={0}
								placeholder="Укажи для подбора"
								onChange={(e) => setBudget(e.target.value)}
							/>
						</label>
						<label className="field">
							<span>Сортировка</span>
							<select
								value={efficiency ? 'ratio' : 'price'}
								onChange={(e) => toggleEfficiency(e.target.value === 'ratio')}
							>
								<option value="price">Дорогие первыми</option>
								<option value="ratio">Платина за 100 дукатов</option>
							</select>
						</label>
					</div>
					{visit && (
						<div className="chips">
							{['500', '1000', '1500', ''].map((v) => (
								<button key={v} aria-pressed={budget === v} onClick={() => setBudget(v)}>
									{v ? v + ' дук.' : 'Без лимита'}
								</button>
							))}
						</div>
					)}
					{visit && Number.isSafeInteger(Number(budget)) && Number(budget) > 0 && (
						<ModBasket m={m} visit={visit} limit={+budget} />
					)}
					<div className="filters">
						<label className="search">
							<Search size={18} />
							<input
								type="search"
								aria-label="Искать у Баро"
								placeholder="Найти предмет"
								value={query}
								onChange={(e) => search(e.target.value)}
							/>
						</label>
						<label>
							<input type="checkbox" checked={mods} onChange={(e) => filter(e.target.checked)} /> Рынок
							модов
						</label>
					</div>
					<div className="baroRow labels">
						<span>Предмет</span>
						<span>Дукаты</span>
						<span>Кредиты</span>
						<span>{efficiency ? 'За 100' : 'Цена'}</span>
						<span>После</span>
					</div>
					{offers.map((o) => {
						const cells = (
							<>
								<span className="vertical">
									<b>{o.item?.ru ?? o.name}</b>
									{o.item && <small>{o.name}</small>}
								</span>
								<span>{num(o.ducats)}</span>
								<span>{num(o.credits)}</span>
								<b>
									{num(
										efficiency && o.ducats && o.stat ? (100 * o.stat.price) / o.ducats : o.stat?.price
									)}
									{o.stat && <Plat />}
								</b>
								<Change n={o.study?.price} />
							</>
						);
						return o.slug ? (
							<a className="baroRow" href={itemUrl(o.slug)} key={o.name}>
								{cells}
							</a>
						) : (
							<div className="baroRow" key={o.name}>
								{cells}
							</div>
						);
					})}
					{!offers.length && (
						<p className="empty">
							{visit
								? 'Нет совпадений.'
								: m.loading
									? 'Получаем архив…'
									: 'Сведения об архиве пока недоступны.'}
						</p>
					)}
					<p className="help">
						Прочерк означает, что в нашей выборке нет цены или недостаточно наблюдений. Архив охватывает
						полгода обычных визитов с датированными предложениями.
					</p>
				</section>
			</div>
		</>
	);
}
