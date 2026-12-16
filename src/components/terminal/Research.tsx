import { useMemo, useState } from 'react';
import { ChartSpline, BookOpen, ArrowUpRight, Search } from 'lucide-react';
import { outlook, quoteDiscount } from '../../utils/analysis';
import { DAY, HOUR, delta } from '../../utils/tenno';
import { Head, Plat, Outside, Change } from './Atoms';
import { type Model, date, itemUrl, num } from './model';

export function Forecast({ m, slug }: { m: Model; slug: string }) {
	const entry = m.feed.market.closed[slug];
	const t = Math.floor(m.now / DAY) * DAY;
	const o = useMemo(() => entry && outlook(entry.data, t), [entry, t]);
	if (!entry || m.now - entry.at > 4 * HOUR) return null;
	const book = m.books[slug]?.at(-1);
	const deal = quoteDiscount(entry.data.daily, book, m.now);
	return (
		<section className="panel outlook">
			<Head icon={<ChartSpline />} label="Оценка на сутки" />
			{o ? (
				<>
					<div className="between">
						<strong>
							{num(o.low)} – {num(o.high)} <Plat />
						</strong>
						<span className="muted">До {date(o.end + DAY)} · UTC</span>
					</div>
					<div className="forecastTrack" aria-hidden>
						<i
							style={{
								left: Math.max(0, Math.min(100, (100 * (o.mid - o.low)) / (o.high - o.low || 1))) + '%',
							}}
						/>
					</div>
					<div className="between">
						<span>
							Медиана · {num(o.mid, 2)} <Plat />
						</span>
						<Change n={delta(o.mid, o.price)} />
					</div>
					<p>
						Цена снижалась в {o.down} из {o.n} наблюдений. При проверке на прошлых данных в диапазон
						попали {o.hits} из {o.tests} цен.
					</p>
					<details>
						<summary>Как считаем диапазон</summary>
						<p>
							К средней цене последних полных суток ({num(o.price, 2)} пл.) применяем изменения между
							соседними днями. Берём от 21 до 30 последних пар за 60 дней, минимум три единицы объёма в
							день. Границы — 10-й и 90-й процентили. Проверяем каждую пару после первых 14 только по
							более ранним данным. События и будущий спрос модель не знает.
						</p>
					</details>
				</>
			) : (
				<p className="help">
					Недостаточно данных для оценки. Нужна вчерашняя цена и хотя бы 21 пара соседних дней с объёмом
					от трёх единиц.
				</p>
			)}
			{deal && (
				<div className="offerHint">
					<div className="between">
						<b>
							{deal.discount <= -10
								? 'Проверить покупку'
								: deal.discount >= 10
									? 'Продажи выше средней'
									: 'Сравнение с неделей'}
						</b>
						<Change n={deal.discount} />
					</div>
					<p>
						Продают от {num(deal.ask)} пл. Средняя за неделю · {num(deal.avg)} пл. Объём ·{' '}
						{num(deal.volume)}.
					</p>
					{o && deal.ask < o.low && (
						<small>Предложение ниже нижней границы. Проверь наличие и спрос перед обменом.</small>
					)}
				</div>
			)}
		</section>
	);
}

export function MarketNav({ id }: { id?: string }) {
	return (
		<nav className="subnav" aria-label="Разделы рынка">
			{[
				['', 'Каталог'],
				['prime', 'Прайм-комплекты'],
				['rivens', 'Моды Разлома'],
			].map(([key, title]) => (
				<a
					key={title}
					aria-current={
						(!key ? !['rivens', 'prime'].includes(id ?? '') : key === id) ? 'page' : undefined
					}
					href={key ? '#market/' + key : '#market'}
				>
					{title}
				</a>
			))}
		</nav>
	);
}

export function Reports({ m }: { m: Model }) {
	const riven = m.id === 'rivens';
	const [q, search] = useState('');
	const [mode, select] = useState(0);
	const text = q.trim().toLowerCase();
	const source = riven ? m.feed.rivens : m.feed.primes;
	const mods = useMemo(
		() =>
			m.feed.rivens?.data.filter(
				(r) => (mode === 0 || r.rolled === (mode === 2)) && r.name.toLowerCase().includes(text)
			) ?? [],
		[mode, text, m.feed.rivens]
	);
	const items = useMemo(
		() =>
			Object.entries(m.feed.primes?.data ?? {})
				.filter(([s]) => {
					const x = m.catalog?.items[s];
					return (
						x &&
						(mode === 0 ? x.group === 'set' : mode === 1 ? x.group !== 'set' : true) &&
						(x.ru + ' ' + x.name).toLowerCase().includes(text)
					);
				})
				.sort((a, b) => (mode === 2 ? b[1].avg - a[1].avg : b[1].today - a[1].today)),
		[m.feed.primes, m.catalog, text, mode]
	);
	const choices = riven ? ['Все', 'Без циклов', 'С циклами'] : ['Наборы', 'Детали', 'Дорогие'];
	return (
		<>
			<div className="pageTitle">
				<div>
					<small>{riven ? 'DIGITAL EXTREMES · PC' : 'WFINFO · PRIME'}</small>
					<h1>{riven ? 'Моды Разлома' : 'Прайм-комплекты'}</h1>
				</div>
			</div>
			<MarketNav id={m.id} />
			<section className="panel reports">
				<Head
					icon={<BookOpen />}
					label={riven ? 'Обмены за неделю' : 'Сводка WFInfo'}
					count={riven ? mods.length : items.length}
				/>
				<div className="reportTools">
					<label className="search">
						<Search size={18} />
						<input
							type="search"
							aria-label="Искать в сводке"
							placeholder={riven ? 'Например, Acceltra' : 'Название на русском или английском'}
							value={q}
							onChange={(e) => search(e.target.value)}
						/>
					</label>
					<div className="chips">
						{choices.map((v, i) => (
							<button key={v} aria-pressed={mode === i} onClick={() => select(i)}>
								{v}
							</button>
						))}
					</div>
				</div>
				<p className="help">
					{riven
						? 'Последний недельный отчёт Digital Extremes. Популярность — относительный индекс до 100. Отдельный мод может сильно отличаться по цене из-за свойств.'
						: 'Оценка WFInfo и объём за текущий и предыдущий день по данным источника. Сегодняшний день ещё идёт. Нажми на строку, чтобы открыть график и объявления.'}{' '}
					{source
						? 'Сводка получена ' + date(source.at, true) + '.'
						: m.error || m.feed.issues.includes(riven ? 'rivens' : 'primes')
							? 'Сводка временно недоступна.'
							: 'Сводка загружается.'}
				</p>
				{source && m.now - source.at > (riven ? 8 * DAY : 6 * HOUR) && (
					<p className="warning">Сводка устарела.</p>
				)}
				<div className="reportRow labels">
					<span>Предмет</span>
					<span>{riven ? 'Индекс' : 'Вчера'}</span>
					<span>{riven ? 'Мин. – макс.' : 'Сегодня'}</span>
					<span>{riven ? 'Медиана' : 'Оценка'}</span>
				</div>
				<div className="scrollList reportList">
					{riven
						? mods.map((r, i) => (
								<div className="reportRow" key={r.name + i}>
									<span className="vertical">
										<b>{r.name}</b>
										<small>
											{r.rolled ? 'С циклами' : 'Без циклов'} · средняя {num(r.avg)}
										</small>
									</span>
									<span className="meter">
										{num(r.pop)}
										<i style={{ width: r.pop + '%' }} />
									</span>
									<span>
										{num(r.low)} – {num(r.high)}
									</span>
									<b>
										{num(r.median)} <Plat />
									</b>
								</div>
							))
						: items.map(([s, p]) => (
								<a className="reportRow" key={s} href={itemUrl(s)}>
									<span className="vertical">
										<b>{m.catalog!.items[s].ru}</b>
										<small>
											{m.catalog!.items[s].name} <ArrowUpRight size={13} />
										</small>
									</span>
									<span>{num(p.previous)}</span>
									<span>{num(p.today)}</span>
									<b>
										{num(p.avg)} <Plat />
									</b>
								</a>
							))}
					{!(riven ? mods.length : items.length) && (
						<p className="empty">{source ? 'Нет совпадений.' : 'Нет доступной сводки.'}</p>
					)}
				</div>
				<div className="actions">
					<Outside
						url={
							riven
								? 'https://forums.warframe.com/topic/1077490-riven-trading-toolbuilders-phase-1/'
								: 'https://api.warframestat.us/wfinfo/prices'
						}
					>
						{riven ? 'Методика Digital Extremes' : 'Источник WFInfo'}
					</Outside>
				</div>
			</section>
		</>
	);
}
