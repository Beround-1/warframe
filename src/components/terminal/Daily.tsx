import { useMemo, useState } from 'react';
import { ChartSpline, Search, ScanLine, ArrowUpRight } from 'lucide-react';
import { boardRow, dailySource, movement, recentBoard, seriesFor } from '../../utils/daily';
import { type Model, num, itemUrl, date } from './model';
import { Head, Change, Outside, Watch } from './Atoms';
import { MarketNav } from './Research';

const short = (t: number) => new Date(t).toISOString().slice(5, 10).split('-').reverse().join('.');
const amount = (p?: number, n = 1) => (p ? num(p) + ' пл.' + (n > 1 ? ' × ' + n : '') : '—');

export function DailyChart({ m, slug, link = false }: { m: Model; slug: string; link?: boolean }) {
	const [days, setDays] = useState(30);
	const [cursor, track] = useState<number>();
	const { board } = m,
		item = m.catalog?.items[slug],
		row = boardRow(board, item);
	if (!board || !row || !item) return null;
	const data = seriesFor(board, row, days);
	const selected = Math.min(days - 1, cursor ?? days - 1),
		p = data[selected];
	const vals = data.flatMap((d) => [d.ask ?? 0, d.bid ?? 0]).filter((n) => n > 0);
	const floor = Math.max(0, Math.min(...vals) - 1),
		ceil = Math.max(...vals) + 1;
	const x = (i: number) => 10 + (420 * i) / (days - 1);
	const y = (n: number) => 143 - (127 * (n - floor)) / (ceil - floor);
	const trend = movement(board, row);
	return (
		<section className="panel dailyChart">
			<Head label="Заявки по дням" icon={<ChartSpline />}>
				<div className="segments">
					{[7, 30].map((t) => (
						<button
							key={t}
							aria-pressed={days === t}
							onClick={() => {
								setDays(t);
								track(undefined);
							}}
						>
							{t} д
						</button>
					))}
				</div>
			</Head>
			{link && (
				<div className="between">
					<a className="dailyName" href={itemUrl(slug)}>
						{item.ru}
						{item.rank != null ? ' · R' + item.rank : ''} <ArrowUpRight size={17} />
					</a>
					<Watch m={m} slug={slug} />
				</div>
			)}
			<div className="quoteKeys">
				<time>{short(p.t)}</time>
				<span>
					Продают <b>{amount(p.ask, p.askUnits)}</b>
				</span>
				<span>
					Покупают <b>{amount(p.bid, p.bidUnits)}</b>
				</span>
			</div>
			{vals.length ? (
				<>
					<div className="plotHost">
						<svg viewBox="0 0 480 172" aria-hidden>
							{[0, 0.5, 1].map((v) => {
								const n = floor + v * (ceil - floor);
								return (
									<g key={v}>
										<line
											x1="10"
											x2="430"
											y1={y(n)}
											y2={y(n)}
											stroke="var(--line)"
											strokeDasharray="4 4"
										/>
										<text x="439" y={y(n) + 4}>
											{num(n)}
										</text>
									</g>
								);
							})}
							{[0, Math.floor((days - 1) / 2), days - 1].map((i, j) => (
								<text
									key={i}
									x={x(i)}
									y="165"
									textAnchor={j === 0 ? 'start' : j === 1 ? 'middle' : 'end'}
								>
									{short(data[i].t)}
								</text>
							))}
							<line
								x1={x(selected)}
								x2={x(selected)}
								y1="7"
								y2="146"
								stroke="var(--muted)"
								opacity=".5"
							/>
							{(['ask', 'bid'] as const).map((key) => (
								<g key={key} style={{ color: key === 'ask' ? 'var(--accent)' : 'var(--gain)' }}>
									<path
										fill="none"
										stroke="currentColor"
										strokeWidth="2.4"
										strokeLinejoin="round"
										d={data
											.map((r, i) =>
												r[key] ? (data[i - 1]?.[key] ? 'L' : 'M') + x(i) + ' ' + y(r[key]) : ''
											)
											.join(' ')}
									/>
									{data.map((r, i) =>
										r[key] ? (
											<circle
												key={i}
												cx={x(i)}
												cy={y(r[key])}
												r={i === selected ? 4.6 : 2.2}
												fill="currentColor"
											/>
										) : null
									)}
								</g>
							))}
						</svg>
						<input
							type="range"
							min="0"
							max={days - 1}
							value={selected}
							aria-label="День снимка"
							aria-valuetext={
								short(p.t) +
								' · продают ' +
								amount(p.ask, p.askUnits) +
								' · покупают ' +
								amount(p.bid, p.bidUnits)
							}
							onChange={(e) => track(+e.target.value)}
							onPointerMove={(e) => {
								if (e.pointerType === 'mouse') {
									const b = e.currentTarget.getBoundingClientRect();
									track(
										Math.max(
											0,
											Math.min(days - 1, Math.round(((e.clientX - b.left) * (days - 1)) / b.width))
										)
									);
								}
							}}
						/>
					</div>
				</>
			) : (
				<p className="empty">За это время не нашли подходящих заявок.</p>
			)}
			{trend?.typical && (
				<div className="between">
					<small>
						Медиана продажи за {trend.n} дн. · {num(trend.typical)} пл.
					</small>
					<Change n={trend.change} />
				</div>
			)}
			<p className="help">
				{item.subtype ? item.subtype + ' · ' : ''}Цена за единицу. Множитель показывает размер лота. До
				пяти лучших заявок с каждой стороны, с учётом варианта. Последний снимок ·{' '}
				{date(board.dates.at(-1)!, true)}.
			</p>
			{!recentBoard(board, m.now) && (
				<p className="warning">Снимок старше 36 часов. Сверь предложения перед обменом.</p>
			)}
			<div className="between actions">
				<Outside url={dailySource}>Архив Yumeo</Outside>
				<a className="textLink" href={link ? itemUrl(slug) : '#market/daily'}>
					{link ? 'Карточка предмета' : 'К заявкам'}
				</a>
			</div>
		</section>
	);
}
const modes = ['Спрос', 'Снижение', 'Рост', 'Дорогие', 'Все'];
export function DailyPage({ m }: { m: Model }) {
	const [query, find] = useState(''),
		[sort, order] = useState(0),
		[selected, pick] = useState(''),
		[limit, show] = useState(60);
	const { board, catalog } = m;
	const items = useMemo(() => {
		if (!board || !catalog) return [];
		const q = query.toLowerCase().trim();
		const group = Object.values(catalog.items).flatMap((item) => {
			if (!item.slug || !(item.ru + ' ' + item.name).toLowerCase().includes(q)) return [];
			const row = boardRow(board, item),
				last = row?.at(-1);
			if (!row || !last) return [];
			const trend = movement(board, row);
			const [ask, bid] = last;
			if (
				(sort === 0 && !bid) ||
				(sort === 1 && !(trend?.change && trend.change < 0)) ||
				(sort === 2 && !(trend?.change && trend.change > 0)) ||
				(sort === 3 && !ask)
			)
				return [];
			return [{ item, key: item.slug, ask, bid, delta: trend?.change }];
		});
		return group.sort((a, b) =>
			sort === 0
				? b.bid - a.bid
				: sort === 3
					? b.ask - a.ask
					: sort === 4
						? a.item.ru.localeCompare(b.item.ru)
						: ((b.delta ?? 0) - (a.delta ?? 0)) * (sort === 1 ? -1 : 1)
		);
	}, [board, catalog, query, sort]);
	const chosen = items.find((i) => i.key === selected) ?? items[0];
	return (
		<>
			<div className="pageTitle">
				<div>
					<small>YUMEO · СНИМКИ WARFRAME.MARKET</small>
					<h1>Заявки на рынке</h1>
				</div>
				{board && (
					<small>
						{board.dates.length} снимков · {date(board.dates.at(-1)!, true)}
					</small>
				)}
			</div>
			<MarketNav id="daily" />
			<div className="columns">
				<section className="panel">
					<Head label="Предметы" icon={<ScanLine />} count={items.length} />
					<label className="search">
						<Search size={18} />
						<input
							type="search"
							aria-label="Поиск по заявкам"
							placeholder="Название или часть названия"
							value={query}
							onChange={(e) => {
								find(e.target.value);
								pick('');
								order(4);
								show(60);
							}}
						/>
					</label>
					<div className="chips">
						{modes.map((name, i) => (
							<button
								key={name}
								aria-pressed={sort === i}
								onClick={() => {
									order(i);
									pick('');
									show(60);
								}}
							>
								{name}
							</button>
						))}
					</div>
					<p className="help">
						{sort === 0 ? 'Сверху самые высокие заявки на покупку. ' : ''}Изменение минимальной цены
						продавца к медиане предыдущей недели. Нужны хотя бы четыре дня с тем же размером лота. Объём
						сделок здесь неизвестен.
					</p>
					<div className="boardRow labels">
						<span>Предмет</span>
						<span>Купят</span>
						<span>Продадут</span>
						<span>Δ %</span>
					</div>
					<div className="scrollList boardList">
						{items.slice(0, limit).map((i) => (
							<button
								className="boardRow"
								key={i.key}
								aria-pressed={chosen?.key === i.key}
								onClick={() => {
									pick(i.key);
									if (matchMedia('(max-width:935px)').matches)
										document.querySelector('.dailyChart')?.scrollIntoView({ block: 'start' });
								}}
							>
								<span className="vertical">
									<b>
										{i.item.ru}
										{i.item.rank != null ? ' · R' + i.item.rank : ''}
									</b>
									<small>{i.item.name}</small>
								</span>
								<span>{num(i.bid || undefined)}</span>
								<b>{num(i.ask || undefined)}</b>
								<Change n={i.delta} />
							</button>
						))}
						{!items.length && (
							<p className="empty">
								{board
									? 'Нет заявок по выбранным условиям.'
									: m.boardError || m.error
										? 'Архив временно недоступен.'
										: 'Загружаем архив…'}
							</p>
						)}
						{limit < items.length && (
							<button className="textLink" onClick={() => show(limit + 60)}>
								Показать ещё
							</button>
						)}
					</div>
				</section>
				{chosen && (
					<div className="stack">
						<DailyChart m={m} slug={chosen.key} link key={chosen.key} />
						<section className="panel">
							<Head label="Перед обменом" icon={<ChartSpline />} />
							<p>
								Снимок фиксирует открытые предложения на момент сбора. Заявка может исчезнуть, а ранг или
								минимальное количество — отличаться. Проверь условия у продавца.
							</p>
							<Outside url={'https://warframe.market/items/' + chosen.key}>
								Проверить на Warframe.market
							</Outside>
						</section>
					</div>
				)}
			</div>
		</>
	);
}
