import { useMemo, useState } from 'react';
import { ChartSpline, BookOpen, ArrowUpRight, Search } from 'lucide-react';
import { outlook, outlookDiagnosis, offerOutlook, quoteDiscount, itemPatchNotes } from '../../utils/analysis';
import { boardRow } from '../../utils/daily';
import { DAY, HOUR, delta } from '../../utils/tenno';
import { Head, Plat, Outside, Change } from './Atoms';
import { type Model, date, itemUrl, num } from './model';

export function Forecast({ m, slug }: { m: Model; slug: string }) {
	const entry = m.feed.market.closed[slug];
	const item = m.catalog?.items[slug];
	const t = Math.floor(m.now / DAY) * DAY;
	const diag = useMemo(() => entry && outlookDiagnosis(entry.data, t), [entry, t]);
	const o = diag?.range;
	const isBaro = m.visits.some((v) => v.offers.some((x) => m.lookup(x.name) === slug));
	const patches = itemPatchNotes(item, m.feed.notes?.data, isBaro);
	if (!entry || m.now - entry.at > 4 * HOUR) return null;
	const book = m.books[slug]?.at(-1);
	const deal = quoteDiscount(entry.data.daily, book, m.now);
	return (
		<section className="panel outlook">
			<Head icon={<ChartSpline />} label="Оценка на сутки" />
			{patches.length > 0 && (
				<p className="warning">
					Затронуто патчем {patches[0].version} ({patches[0].topics.join(', ')}). Модель прошлых колебаний не
					учитывает изменения механик.
				</p>
			)}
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
						Цена снижалась в {o.down} из {o.n} наблюдений. В диапазон попали {o.hits} из {o.tests} цен.
						Средняя ошибка медианы: {num(o.modelMae, 2)} пл. ({num(o.modelMape)}%) против {num(o.naiveMae, 2)}{' '}
						пл. ({num(o.naiveMape)}%) у прогноза «цена останется прежней».
					</p>
					<details>
						<summary>Как считаем диапазон</summary>
						<p>
							К последней полной суточной цене ({num(o.price, 2)} пл.) применяем изменения между соседними
							днями. Берём от 21 до 30 последних пар за 60 дней, минимум три единицы объёма в день. Границы —
							10-й и 90-й процентили. На каждой прошлой дате используем только данные, доступные до неё, и
							сравниваем ошибку с базовым прогнозом «цена не изменится». События и будущий спрос модель не
							знает.
						</p>
					</details>
				</>
			) : (
				<p className="help">
					Прогноз отклонён: {diag?.reason} Доступно полных дней с объёмом от 3 ед. за 60 суток:{' '}
					{diag?.historyDays ?? 0}
					{diag?.lastPoint ? `, последняя цена ${num(diag.lastPoint.price, 2)} пл.` : ''}.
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
						Продают от {num(deal.ask)} пл. Средняя за неделю · {num(deal.avg)} пл. Объём · {num(deal.volume)}.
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
				['pro', 'Market Pro'],
				['', 'Каталог'],
				['daily', 'Заявки'],
				['outlook', 'Прогнозы'],
				['sets', 'Комплекты'],
				['prime', 'Прайм'],
				['rivens', 'Моды Разлома'],
			].map(([key, title]) => (
				<a
					key={title}
					aria-current={
						(!key ? !['pro', 'rivens', 'prime', 'daily', 'sets', 'outlook'].includes(id ?? '') : key === id)
							? 'page'
							: undefined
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

const scenarioGroups = ['Все', 'Баро', 'Моды', 'Наборы', 'Избранное'];
export function Scenarios({ m }: { m: Model }) {
	const [sort, order] = useState(0),
		[query, search] = useState(''),
		[filter, change] = useState(0),
		[size, expand] = useState(40);
	const [source, choose] = useState<'closed' | 'offers'>();
	const { catalog, board, feed, visits } = m;
	const minute = Math.floor(m.now / 60000) * 60000;
	const sales = useMemo(
		() =>
			Object.entries(feed.market.closed).flatMap(([slug, entry]) => {
				const item = catalog?.items[slug];
				if (!item || minute - entry.at > 4 * HOUR) return [];
				const range = outlook(entry.data, minute);
				return range ? [{ slug, item, range }] : [];
			}),
		[feed.market.closed, catalog, minute]
	);
	const offers = (source ?? (sales.length ? 'closed' : 'offers')) === 'offers';
	const rows = useMemo(
		() =>
			!offers || !board || !catalog
				? []
				: Object.entries(catalog.items).flatMap(([slug, item]) => {
						const points = boardRow(board, item);
						if (!points) return [];
						const range = offerOutlook(board, points, minute);
						return range ? [{ slug, item, range }] : [];
					}),
		[offers, board, catalog, minute]
	);
	const baro = useMemo(
		() => new Set(visits.flatMap((v) => v.offers.map((x) => m.lookup(x.name)))),
		[visits, catalog]
	);
	const data = offers ? rows : sales;
	const shown = useMemo(() => {
		const q = query.toLowerCase().trim();
		return data
			.filter(({ item, slug, range: r }) => {
				if ((sort === 0 && r.mid >= r.price) || (sort === 1 && r.mid <= r.price)) return false;
				if (
					(filter === 1 && !baro.has(slug)) ||
					(filter === 2 && item.group !== 'mod') ||
					(filter === 3 && item.group !== 'set') ||
					(filter === 4 && !m.favorites.includes(slug))
				)
					return false;
				return (item.ru + ' ' + item.name).toLowerCase().includes(q);
			})
			.sort(({ range: a }, { range: b }) =>
				sort === 2 ? b.price - a.price : (a.mid / a.price - b.mid / b.price) * (sort === 0 ? 1 : -1)
			);
	}, [query, filter, sort, baro, m.favorites, data]);
	const target = data[0]?.range.end;
	return (
		<>
			<div className="pageTitle">
				<div>
					<small>ОЦЕНКИ · PC + CROSSPLAY</small>
					<h1>Прогнозы цен</h1>
				</div>
				<div className="segments">
					<button aria-pressed={!offers} onClick={() => choose('closed')}>
						Закрытые ордера
					</button>
					<button aria-pressed={offers} onClick={() => choose('offers')}>
						Заявки
					</button>
				</div>
			</div>
			<MarketNav id="outlook" />
			<section className="panel">
				<Head
					icon={<ChartSpline />}
					label={offers ? 'Минимум продавцов' : 'Средняя цена за сутки'}
					count={shown.length}
				/>
				<p className="help">
					{offers
						? 'Оценка следующего дневного снимка Yumeo по цене за одну штуку.'
						: 'Оценка средней цены закрытых ордеров Warframe.market за текущий день.'}{' '}
					{target &&
						'Дата оценки · ' +
							new Date(target).toLocaleDateString('ru-RU', {
								timeZone: 'UTC',
								day: 'numeric',
								month: 'long',
							}) +
							' UTC.'}{' '}
					Новые патчи и содержание будущих визитов Баро неизвестны.
				</p>
				<div className="reportTools">
					<label className="search">
						<Search size={17} />
						<input
							type="search"
							aria-label="Поиск в прогнозах"
							value={query}
							onChange={(e) => search(e.target.value)}
							placeholder="Название предмета"
						/>
					</label>
					<select
						className="directorySelect"
						aria-label="Категория прогноза"
						value={filter}
						onChange={(e) => change(+e.target.value)}
					>
						{scenarioGroups.map((s, i) => (
							<option key={s} value={i}>
								{s}
							</option>
						))}
					</select>
					<div className="chips">
						{['Снижение', 'Рост', 'Все цены'].map((s, i) => (
							<button key={s} onClick={() => order(i)} aria-pressed={i === sort}>
								{s}
							</button>
						))}
					</div>
				</div>
				<details>
					<summary>Как читать прогноз</summary>
					<p className="help">
						К последней цене применяем изменения между соседними днями. Берём медиану и диапазон от 10-го до
						90-го процентиля. Нужно от 21 до 30 пар.{' '}
						{offers
							? 'Пропускаем оптовые лоты и заявки с ценой покупки выше продажи. Используем данные за месяц.'
							: 'Берём полные дни за 60 суток с объёмом от трёх единиц. Источник должен быть обновлён в последние четыре часа.'}{' '}
						Проверка показывает, сколько прошлых цен попало в диапазон, рассчитанный по более ранним дням.
						Начинаем после 14 пар. Фильтр «Баро» отбирает предметы из доступной истории визитов. Это не список
						будущих поставок.
					</p>
				</details>
				{shown.length > 0 && (
					<div className="reportRow scenarioRow labels">
						<span>Предмет</span>
						<span>Цена</span>
						<span>Прогноз, пл.</span>
						<span>Проверка</span>
					</div>
				)}
				{shown.slice(0, size).map(({ slug, item, range: r }) => {
					const patches = itemPatchNotes(item, m.feed.notes?.data, baro.has(slug));
					return (
						<a className="reportRow scenarioRow" key={slug} href={itemUrl(slug)}>
							<span>
								<b>
									{item.ru}
									{item.rank != null ? ' · R' + item.rank : ''}
								</b>
								<small>
									{item.name}
									{patches.length > 0 ? ' · Патч ' + patches[0].version : ''}
								</small>
							</span>
							<span>
								{num(r.price)}
								<small>
									<Change n={delta(r.mid, r.price)} />
								</small>
							</span>
							<span>
								<b>{num(r.mid, 2)}</b>
								<small>
									{num(r.low)} – {num(r.high)}
								</small>
							</span>
							<span>
								{r.hits} / {r.tests}
								<small>
									{num(r.modelMape)}% vs {num(r.naiveMape)}%
								</small>
							</span>
						</a>
					);
				})}
				{!shown.length && (
					<p className="empty">
						{m.loading
							? 'Обновляем источники…'
							: data.length
								? 'Ничего не найдено. Выбери «Все цены» или измени фильтр.'
								: offers
									? 'Мало сопоставимых заявок за месяц или ещё нет сегодняшнего снимка.'
									: 'Нет свежего ряда закрытых ордеров. Проверь вкладку «Заявки».'}
					</p>
				)}
				{shown.length > size && (
					<button className="textLink" onClick={() => expand(size + 40)}>
						Показать ещё · {shown.length - size}
					</button>
				)}
			</section>
		</>
	);
}
