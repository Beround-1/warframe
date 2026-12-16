import { useMemo, useState, useRef } from 'react';
import {
	Target,
	Layers3,
	ReceiptText,
	Bell,
	ArrowUpRight,
	Search,
	Download,
	Upload,
	Timer,
	Plus,
	Trash2,
	ChevronRight,
	CalendarClock,
} from 'lucide-react';
import { type Model, date, num, route, modes, itemUrl, countdown, available } from './model';
import { Plat, Head, RelicIcon, RowLink, Period } from './Atoms';
import {
	journal,
	integer,
	bonusChance,
	routePerformance,
	exportBackup,
	parseBackup,
	type Deal,
	type RunSession,
	type PersonalBackup,
} from '../../utils/desk';
import { frames, restoreKit, type Kit } from '../../utils/workbench';
import { writeBackup } from '../../utils/backup';
import { refinements, type WindowSize } from '../../utils/tenno';
import { recentBoard } from '../../utils/daily';
import { TradeForm, LimitForm } from './Trade';
const modeNames = { all: 'Все режимы', ...modes };
const pages = [
	['', 'Маршрут'],
	['stock', 'Запас'],
	['runs', 'Серии'],
	['journal', 'Журнал'],
	['limits', 'Цены'],
];
const signed = (n: number) => (n > 0 ? '+' : '') + num(n);
const source = (m: Model) =>
	m.daily
		? 'Цены продавцов'
		: m.reference
			? 'Оценка WFInfo'
			: m.options.days === 1
				? 'Закрытые ордера · 24 ч'
				: 'Закрытые ордера · ' + m.options.days + ' дн.';
function NumberField({
	title,
	start,
	max,
	onSave,
}: {
	title: string;
	start: number;
	max: number;
	onSave: (n: number) => void;
}) {
	const [edit, change] = useState<string>();
	return (
		<label className="field">
			<span>{title}</span>
			<input
				aria-label={title}
				type="number"
				inputMode="numeric"
				min="1"
				max={max}
				value={edit ?? start}
				onChange={(e) => {
					change(e.target.value);
					if (integer(+e.target.value, 1, max)) onSave(+e.target.value);
				}}
				onBlur={() => change(undefined)}
			/>
		</label>
	);
}
function Week({ m }: { m: Model }) {
	const { goal } = m.person;
	const week = journal(m.person.deals, 7, m.now);
	return (
		<section className="panel">
			<Head icon={<Target />} label="Цель на 7 дней" href="#desk/journal" action="Журнал" />
			<div className="netLine">
				<strong>
					{signed(week.net)} <Plat />
				</strong>
				<span>из {num(goal)} пл.</span>
			</div>
			<progress
				className="goalProgress"
				max={goal}
				value={Math.max(0, Math.min(goal, week.net))}
				aria-label="Прогресс за семь дней"
			/>
			<div className="between">
				<span>{week.net >= goal ? 'Цель достигнута' : 'Осталось ' + num(goal - week.net) + ' пл.'}</span>
				<small>Операций за неделю · {week.list.length}</small>
			</div>
			<p className="help">
				В расчёте только записанные продажи за вычетом покупок за последние 168 часов.
			</p>
			<NumberField
				title="Цель в платине"
				max={1000000}
				start={goal}
				onSave={(goal) => m.save({ goal })}
			/>
		</section>
	);
}
function Plan({ m }: { m: Model }) {
	const { person, save, options, update } = m;
	const best = m.plan[0],
		rank = best?.r.id === 'Requiem Eterna' ? 0 : options.rank;
	const chance = best && bonusChance(best.r, rank, options.party, best.runs, m.farmPrices);
	const matches = m.targets.filter((t) => t.met);
	return (
		<div className="columns deskGrid">
			<div className="stack">
				<section className="panel configure">
					<Head icon={<Timer />} label="Время на игру">
						{!m.reference && !m.daily && <Period m={m} long />}
					</Head>
					<div className="chips">
						{[15, 30, 60, 90, 120].map((n) => (
							<button key={n} aria-pressed={n === person.budget} onClick={() => save({ budget: n })}>
								{n} мин
							</button>
						))}
					</div>
					<div className="deskFields">
						<NumberField
							title="Время, мин"
							start={person.budget}
							max={240}
							onSave={(budget) => save({ budget })}
						/>
						<label className="field">
							<span>Режим</span>
							<select
								value={person.mode}
								onChange={(e) => save({ mode: e.target.value as typeof person.mode })}
							>
								{Object.entries(modeNames).map(([id, label]) => (
									<option key={id} value={id}>
										{label}
									</option>
								))}
							</select>
						</label>
						<label className="field">
							<span>Улучшение</span>
							<select value={options.rank} onChange={(e) => update({ rank: +e.target.value })}>
								{refinements.map((s, i) => (
									<option key={s} value={i}>
										{s}
									</option>
								))}
							</select>
						</label>
						<label className="field">
							<span>Группа</span>
							<select value={options.party} onChange={(e) => update({ party: +e.target.value })}>
								{[1, 2, 3, 4].map((n) => (
									<option key={n} value={n}>
										{n === 1 ? 'Соло' : n + ' игрока'}
									</option>
								))}
							</select>
						</label>
					</div>
					<div className="stockInline">
						<label>
							<input
								type="checkbox"
								checked={person.onlyMine}
								onChange={(e) => save({ onlyMine: e.target.checked })}
							/>{' '}
							Только из моего запаса
						</label>
						<a className="textLink" href="#desk/stock">
							Запас · {Object.values(person.stock).reduce((s, n) => s + n, 0)} <ChevronRight size={16} />
						</a>
					</div>
					<div className="stockInline">
						<span className="muted">Источник цены</span>
						<div className="segments">
							<button aria-pressed={!m.daily} onClick={() => update({ daily: false })}>
								Рынок
							</button>
							<button aria-pressed={m.daily} onClick={() => update({ daily: true })}>
								Предложения
							</button>
						</div>
					</div>
					{(options.run > 0 || options.acquire > 0) && (
						<div className="stockInline">
							<span className="help">
								Забег · {options.run ? options.run + ' мин' : 'по миссии'} · добыча {options.acquire} мин
							</span>
							<button className="textLink" onClick={() => update({ run: 0, acquire: 0 })}>
								Сбросить время
							</button>
						</div>
					)}
				</section>
				{best ? (
					<section className="planHero">
						<div className="between">
							<span className="kicker">ВЫБОР НА {best.minutes} МИН</span>
							<time>
								<CalendarClock size={16} />
								{countdown(best.f.expiresAt, m.now)}
							</time>
						</div>
						<div className="runTitle">
							<RelicIcon tier={best.r.tier} />
							<div>
								<h2>
									{best.r.id} × {best.runs}
								</h2>
								<p>
									{best.f.mission} · {best.f.node} · {modeNames[best.f.mode]}
								</p>
							</div>
						</div>
						<div className="sessionTotal">
							<strong>
								≈ {num(best.expected)} <Plat />
							</strong>
							<span>за серию открытий</span>
						</div>
						<div className="sessionFacts">
							<p>
								<small>За открытие</small>
								{num(best.perRun, 2)} пл.
							</p>
							<p>
								<small>Цикл</small>
								{num(best.duration + options.acquire)} мин
							</p>
							<p>
								<small>Отголоски</small>
								{num(best.traces)}
							</p>
						</div>
						{chance && (
							<p className="odds">
								Шанс увидеть {chance.keys.map((k) => m.catalog?.items[k]?.ru).join(' или ')} хотя бы раз
								за серию — <b>{num(chance.probability * 100, 1)}%</b>.
							</p>
						)}
						<div className="chips">
							<a href={route(best.f, best.r)} className="primary">
								Награды и маршрут <ArrowUpRight size={17} />
							</a>
							<a href="#desk/runs" className="textLink">
								Записать серию забегов <ChevronRight size={16} />
							</a>
						</div>
						<p className="conditions">
							{source(m)} · {refinements[rank]}. У каждого в группе одинаковая реликвия. На добычу
							добавлено {options.acquire} мин за цикл. Время на торговлю не включено.
						</p>
					</section>
				) : (
					<section className="panel">
						<Head label="Подходящих маршрутов нет" icon={<Timer />} />
						<p>
							{m.error || m.stale
								? 'Нужны свежие данные о разломах.'
								: person.onlyMine && !Object.keys(person.stock).length
									? 'Сначала укажи, какие реликвии есть у тебя.'
									: 'Проверь время, режим и запас. В план попадают только доступные разломы с оценкой всех наград.'}
						</p>
						<RowLink href={person.onlyMine ? '#desk/stock' : '#farm'}>
							{person.onlyMine ? 'Изменить запас' : 'Проверить разломы'}
						</RowLink>
						{!m.daily && recentBoard(m.board, m.now) && (
							<button className="textLink" onClick={() => update({ daily: true })}>
								Рассчитать по предложениям продавцов
							</button>
						)}
					</section>
				)}
			</div>
			<div className="stack">
				<Week m={m} />
				{matches.length > 0 && (
					<section className="panel">
						<Head
							label="Цена достигнута"
							icon={<Bell />}
							count={matches.length}
							href="#desk/limits"
							action="Проверить"
						/>
						{matches.slice(0, 4).map((t) => (
							<RowLink key={t.slug + t.direction} href={itemUrl(t.slug)}>
								<b>{m.catalog?.items[t.slug]?.ru}</b>
								<span>{num(t.priceNow)} пл.</span>
							</RowLink>
						))}
					</section>
				)}
				<section className="panel">
					<Head label="Другие маршруты" icon={<Layers3 />} />
					{m.plan.slice(1, 6).map((p) => (
						<a className="earnRow" href={route(p.f, p.r)} key={p.f.id}>
							<div>
								<b>
									{p.r.id} × {p.runs}
								</b>
								<small>
									{p.f.node} · {p.minutes} мин
								</small>
							</div>
							<strong>
								≈ {num(p.expected)} <Plat />
							</strong>
							<span className="meter">
								<i style={{ width: (p.expected / best.expected) * 100 + '%' }} />
							</span>
						</a>
					))}
					<p className="help">
						Сравниваем по одной серии на каждом узле. Считаем только полные циклы до закрытия разлома.{' '}
						{person.onlyMine ? 'Количество ограничено запасом.' : 'Предполагаем, что реликвий хватит.'}{' '}
						Для архивных реликвий добавь их в запас.
					</p>
					<RowLink href="#farm/compare">Сравнить с обычными миссиями</RowLink>
				</section>
			</div>
		</div>
	);
}
function Stock({ m }: { m: Model }) {
	const [q, find] = useState(''),
		[owned, only] = useState(false),
		[limit, show] = useState(50);
	const { person: p } = m;
	const key = q.trim().toLowerCase();
	const rows = useMemo(
		() =>
			m.all.filter(
				({ r }) =>
					(!owned || p.stock[r.id]) &&
					(!key ||
						r.id.toLowerCase().includes(key) ||
						r.rewards.some((w) => {
							const i = m.catalog?.items[w.key];
							return i && (i.name + ' ' + i.ru).toLowerCase().includes(key);
						}))
			),
		[m.all, key, p.stock, owned, m.catalog]
	);
	return (
		<section className="panel">
			<Head
				icon={<Layers3 />}
				label="Мои реликвии"
				count={Object.values(p.stock).reduce((s, n) => s + n, 0)}
				href="#desk"
				action="Рассчитать"
			/>
			<div className="reportTools">
				<label className="search">
					<Search size={18} />
					<input
						aria-label="Поиск реликвии"
						type="search"
						placeholder="Реликвия или награда"
						value={q}
						onChange={(e) => {
							find(e.target.value);
							show(50);
						}}
					/>
				</label>
				<div className="chips">
					<button aria-pressed={!owned} onClick={() => only(false)}>
						Все
					</button>
					<button aria-pressed={owned} onClick={() => only(true)}>
						В запасе
					</button>
				</div>
			</div>
			<div className="stockInline">
				<label>
					<input
						type="checkbox"
						checked={p.onlyMine}
						onChange={(e) => m.save({ onlyMine: e.target.checked })}
					/>{' '}
					Только мой запас в рекомендациях
				</label>
				<span>
					{source(m)} · {refinements[m.options.rank]}
				</span>
			</div>
			<p className="help">
				Укажи общее количество. Уровень улучшения выбирается в плане. На странице наград можно списать
				открытые реликвии. При отсутствии истории попробуй цены продавцов.
			</p>
			<div className="inventoryList">
				{rows.slice(0, limit).map(({ r, value }) => {
					const n = p.stock[r.id] ?? 0;
					return (
						<div className="inventory" key={r.id}>
							<a href={route(undefined, r)}>
								<RelicIcon tier={r.tier} />
								<span className="vertical">
									<b>{r.id}</b>
									<small>{available(r) ? 'Есть источник' : 'Из запаса'}</small>
								</span>
							</a>
							<span>{value?.ev ? (value.missing ? '≥ ' : '≈ ') + num(value.ev) + ' пл.' : '—'}</span>
							<div className="quantity">
								<button
									disabled={!n}
									aria-label={'Убрать ' + r.id}
									onClick={() => m.setStock(r.id, n - 1)}
								>
									−
								</button>
								<input
									type="number"
									min="0"
									max="9999"
									aria-label={'Количество ' + r.id}
									value={n || ''}
									placeholder="0"
									onChange={(e) => {
										if (integer(+e.target.value, 0, 9999)) m.setStock(r.id, +e.target.value);
									}}
								/>
								<button
									disabled={n === 9999}
									aria-label={'Добавить ' + r.id}
									onClick={() => m.setStock(r.id, n + 1)}
								>
									+
								</button>
							</div>
						</div>
					);
				})}
				{!rows.length && (
					<p className="empty">
						{owned
							? 'В запасе нет подходящих реликвий. Выбери «Все», чтобы добавить.'
							: 'Реликвии не найдены.'}
					</p>
				)}
				{rows.length > limit && (
					<button className="textLink" onClick={() => show(limit + 50)}>
						Показать ещё
					</button>
				)}
			</div>
		</section>
	);
}

function Runs({ m }: { m: Model }) {
	const [period, viewPeriod] = useState<WindowSize>(7);
	const [editing, setEditing] = useState('');
	const [saleQuery, searchSale] = useState('');
	const [order, sortRoutes] = useState<'actualPlat' | 'actualRate'>('actualRate');
	const best = m.plan[0];
	const [relicId, setRelicId] = useState(best?.r.id ?? '');
	const [mission, setMission] = useState(best ? `${best.f.mission} · ${best.f.node}` : '');
	const [runsCount, setRunsCount] = useState(String(best?.runs ?? 1));
	const [expectedPlat, setExpectedPlat] = useState(best ? String(Math.round(best.expected)) : '');
	const [acquireMin, setAcquireMin] = useState(String(best ? best.runs * m.options.acquire : 0));
	const [openMin, setOpenMin] = useState(String(best ? best.runs * best.duration : 10));
	const [tradeMin, setTradeMin] = useState('5');
	const [dropsText, setDropsText] = useState('');
	const [actualPlat, setActualPlat] = useState('');
	const [linkedIds, setLinkedIds] = useState<string[]>([]);
	const [msg, say] = useState('');
	const perf = useMemo(
		() => routePerformance(m.person.runs ?? [], m.person.deals, period, m.now),
		[m.person.runs, m.person.deals, m.now, period]
	);
	const availableSales = useMemo(
		() =>
			m.person.deals
				.filter((d) => d.side === 'sell' && d.at <= m.now && !perf.owners.has(d.id))
				.sort((a, b) => b.at - a.at),
		[m.person.deals, m.now, perf]
	);
	const recentSales = availableSales.filter((d) => d.at > m.now - 7 * 86400_000).slice(0, 12);
	const filteredSales = availableSales.filter((d) =>
		d.name.toLowerCase().includes(saleQuery.trim().toLowerCase())
	);
	const rows = [...perf.routes].sort((a, b) => b[order] - a[order]);
	const expected = order === 'actualRate' ? 'expectedRate' : 'expectedPlat';
	const max = Math.max(1, ...rows.flatMap((r) => [r[order], r[expected]]));
	const units = order === 'actualRate' ? 'пл./ч' : 'пл.';
	function toggleSale(session: RunSession, id: string) {
		const prior = perf.owners.get(id);
		if (prior && prior !== session.id) return;
		const runs = m.person.runs?.map((r) => {
			const ids = (r.dealIds ?? []).filter((i) => i !== id);
			if (r.id === session.id && !prior) ids.push(id);
			return { ...r, dealIds: ids };
		});
		if (m.save({ runs })) setLinkedIds((current) => current.filter((i) => i !== id));
	}
	return (
		<div className="columns">
			<div className="stack">
				<section className="panel">
					<Head icon={<Timer />} label="Доход по маршрутам" count={perf.routes.length} />
					<div className="runFilters">
						<div className="chips" role="group" aria-label="Период серий">
							{([1, 7, 30] as const).map((p) => (
								<button key={p} aria-pressed={period === p} onClick={() => viewPeriod(p)}>
									{p === 1 ? '24 часа' : p === 7 ? '7 дней' : '30 дней'}
								</button>
							))}
						</div>
						<div className="chips" role="group" aria-label="Показатель графика">
							<button aria-pressed={order === 'actualRate'} onClick={() => sortRoutes('actualRate')}>
								За час
							</button>
							<button aria-pressed={order === 'actualPlat'} onClick={() => sortRoutes('actualPlat')}>
								Всего
							</button>
						</div>
					</div>
					<div className="cashLegend runLegend">
						<span>Ожидалось · {num(perf.totals.expectedPlat)} пл.</span>
						<span>Получено · {num(perf.totals.actualPlat)} пл.</span>
						<span>Факт · {num(perf.totals.actualRate)} пл./ч</span>
					</div>
					<p className="help">
						Серий · {perf.totals.sessions} / Открытий · {perf.totals.runs} / Время ·{' '}
						{perf.totals.totalMin} мин (добыча {perf.totals.acquireMin} · открытие {perf.totals.openMin}{' '}
						· торговля {perf.totals.tradeMin} мин).
					</p>
					{rows.length > 0 && (
						<p className="help">
							Серии сгруппированы по дате записи. Факт учитывает время торговли и все привязанные
							продажи. Прогноз за час учитывает добычу и открытие.
						</p>
					)}
					{perf.duplicates > 0 && (
						<p className="help">
							Повторные привязки в журнале ({perf.duplicates}) пропущены. Продажа учтена в самой ранней
							серии.
						</p>
					)}
					{rows.map((row) => (
						<div className="runCompare" key={row.key}>
							<b>{row.key}</b>
							<small>
								{row.runs} откр. · {row.totalMin} мин · разница {signed(row.diffPlat)} пл.
							</small>
							<div>
								<span>Прогноз</span>
								<i aria-hidden="true">
									<u style={{ width: (row[expected] / max) * 100 + '%' }} />
								</i>
								<b>
									{num(row[expected])} {units}
								</b>
							</div>
							<div>
								<span>Факт</span>
								<i aria-hidden="true">
									<u style={{ width: (row[order] / max) * 100 + '%' }} />
								</i>
								<b>
									{num(row[order])} {units}
								</b>
							</div>
						</div>
					))}
					{!perf.routes.length && (
						<p className="empty">
							Запиши серию забегов, чтобы сравнить ожидание маршрута с фактической платиной и временем на
							добычу, открытие и торговлю.
						</p>
					)}
				</section>
				<section className="panel">
					<Head icon={<ReceiptText />} label="Журнал серий" count={perf.recent.length} />
					{perf.recent.map((s) => (
						<div key={s.id}>
							<div className="ledgerRow">
								<span className="vertical">
									<b>
										{s.relicId} × {s.runs} · {s.mission}
									</b>
									<small>
										{date(s.at, true)} · {s.acquireMin}+{s.openMin}+{s.tradeMin} мин
										{s.drops.length ? ' · ' + s.drops.join(', ') : ''}
									</small>
									<button
										className="textLink"
										aria-expanded={editing === s.id}
										onClick={() => {
											searchSale('');
											setEditing(editing === s.id ? '' : s.id);
										}}
									>
										Продажи · {perf.linkedByRun.get(s.id)?.length ?? 0}
									</button>
								</span>
								<span className="vertical">
									<strong>
										{num(perf.actualByRun.get(s.id))} <Plat />
									</strong>
									<small>Ожид. {num(s.expectedPlat)} пл.</small>
								</span>
								<button
									className="iconBtn"
									aria-label={'Удалить серию ' + s.relicId}
									onClick={() => m.save({ runs: (m.person.runs ?? []).filter((r) => r.id !== s.id) })}
								>
									<Trash2 size={16} />
								</button>
							</div>
							{editing === s.id && (
								<div className="runSales">
									{perf.linkedByRun.get(s.id)?.map((d) => (
										<button className="textLink" key={d.id} onClick={() => toggleSale(s, d.id)}>
											Отвязать · {d.name} · {num(d.price * d.units)} пл. · {date(d.at, true)}
										</button>
									))}
									{availableSales.length > 0 ? (
										<>
											<label className="field">
												Найти продажу в журнале
												<input
													type="search"
													value={saleQuery}
													onChange={(e) => searchSale(e.target.value)}
												/>
											</label>
											{filteredSales.slice(0, 30).map((d) => (
												<button
													className="textLink"
													disabled={(s.dealIds?.length ?? 0) >= 200}
													key={d.id}
													onClick={() => toggleSale(s, d.id)}
												>
													Привязать · {d.name} · {num(d.price * d.units)} пл. · {date(d.at, true)}
												</button>
											))}
											{filteredSales.length > 30 && (
												<small>Показаны последние 30. Уточни название.</small>
											)}
											{!filteredSales.length && <small>Продаж с таким названием нет.</small>}
										</>
									) : (
										<small>Нет свободных продаж. Добавь продажу в журнал, затем привяжи её здесь.</small>
									)}
								</div>
							)}
						</div>
					))}
				</section>
			</div>
			<section className="panel">
				<Head icon={<Plus />} label="Записать серию забегов" />
				{best && (
					<button
						type="button"
						className="textLink"
						onClick={() => {
							setRelicId(best.r.id);
							setMission(`${best.f.mission} · ${best.f.node}`);
							setRunsCount(String(best.runs));
							setExpectedPlat(String(Math.round(best.expected)));
							setAcquireMin(String(best.runs * m.options.acquire));
							setOpenMin(String(best.runs * best.duration));
						}}
					>
						Подставить из текущего плана ({best.r.id} × {best.runs})
					</button>
				)}
				<form
					className="deskForm"
					onSubmit={(e) => {
						e.preventDefault();
						const session: RunSession = {
							id: crypto.randomUUID(),
							at: Date.now(),
							relicId: relicId.trim(),
							mission: mission.trim(),
							runs: Number(runsCount),
							expectedPlat: Number(expectedPlat || 0),
							acquireMin: Number(acquireMin || 0),
							openMin: Number(openMin || 0),
							tradeMin: Number(tradeMin || 0),
							drops: dropsText
								.split(',')
								.map((s) => s.trim())
								.filter(Boolean)
								.slice(0, 50),
							actualPlat: Number(actualPlat || 0),
							...(linkedIds.length
								? { dealIds: linkedIds.filter((id) => recentSales.some((d) => d.id === id)) }
								: {}),
						};
						const nextRuns = [session, ...(m.person.runs ?? [])];
						if (m.save({ runs: nextRuns })) {
							say('Серия сохранена.');
							setDropsText('');
							setActualPlat('');
							setLinkedIds([]);
						} else {
							say('Проверь корректность чисел и заполнение маршрута.');
						}
					}}
				>
					<div className="deskFields">
						<label className="field">
							<span>Реликвия</span>
							<input
								required
								maxLength={50}
								placeholder="Например, Axi A1"
								value={relicId}
								onChange={(e) => setRelicId(e.target.value)}
							/>
						</label>
						<label className="field">
							<span>Миссия / маршрут</span>
							<input
								required
								maxLength={160}
								placeholder="Захват · Hepit"
								value={mission}
								onChange={(e) => setMission(e.target.value)}
							/>
						</label>
						<label className="field">
							<span>Открытий</span>
							<input
								type="number"
								required
								min="1"
								max="999"
								value={runsCount}
								onChange={(e) => setRunsCount(e.target.value)}
							/>
						</label>
						<label className="field">
							<span>Ожидалось, пл.</span>
							<input
								type="number"
								min="0"
								max="1000000"
								value={expectedPlat}
								onChange={(e) => setExpectedPlat(e.target.value)}
							/>
						</label>
					</div>
					<div className="deskFields">
						<label className="field">
							<span>Добыча, мин</span>
							<input
								type="number"
								min="0"
								max="1440"
								value={acquireMin}
								onChange={(e) => setAcquireMin(e.target.value)}
							/>
						</label>
						<label className="field">
							<span>Открытие, мин</span>
							<input
								type="number"
								min="0"
								max="1440"
								value={openMin}
								onChange={(e) => setOpenMin(e.target.value)}
							/>
						</label>
						<label className="field">
							<span>Торговля, мин</span>
							<input
								type="number"
								min="0"
								max="1440"
								value={tradeMin}
								onChange={(e) => setTradeMin(e.target.value)}
							/>
						</label>
						<label className="field">
							<span>Доход без привязанных продаж, пл.</span>
							<input
								type="number"
								min="0"
								max="1000000"
								placeholder="0"
								value={actualPlat}
								onChange={(e) => setActualPlat(e.target.value)}
							/>
						</label>
					</div>
					<label className="field">
						<span>Выпавшие награды (через запятую)</span>
						<input
							maxLength={400}
							placeholder="Gauss Prime Systems, Forma Blueprint"
							value={dropsText}
							onChange={(e) => setDropsText(e.target.value)}
						/>
					</label>
					{recentSales.length > 0 && (
						<div className="stack">
							<small>Последние продажи за неделю · каждую можно учесть один раз</small>
							<div className="chips">
								{recentSales.map((d) => {
									const active = linkedIds.includes(d.id);
									return (
										<button
											type="button"
											key={d.id}
											aria-pressed={active}
											onClick={() =>
												setLinkedIds(active ? linkedIds.filter((x) => x !== d.id) : [...linkedIds, d.id])
											}
										>
											{d.name} (+{d.price * d.units})
										</button>
									);
								})}
							</div>
						</div>
					)}
					<button type="submit" className="primary">
						<Plus size={17} />
						Сохранить серию
					</button>
					{msg && (
						<p role="status" className="help">
							{msg}
						</p>
					)}
				</form>
			</section>
		</div>
	);
}
function Journal({ m }: { m: Model }) {
	const [days, windowSize] = useState<WindowSize>(7);
	const [chosen, select] = useState<number>();
	const [removed, undo] = useState<Deal>();
	const [limit, more] = useState(25);
	const [all, showAll] = useState(false);
	const totals = journal(m.person.deals, days, m.now);
	const max = Math.max(1, ...totals.buckets.flatMap((b) => [b.buy, b.sell]));
	const entry = totals.buckets[chosen ?? totals.buckets.length - 1];
	const deals = all ? [...m.person.deals].sort((a, b) => b.at - a.at) : totals.list;
	return (
		<div className="columns">
			<div className="stack">
				<section className="panel">
					<Head icon={<ReceiptText />} label="Баланс обменов">
						<div className="segments">
							{([1, 7, 30] as const).map((n) => (
								<button
									key={n}
									aria-pressed={days === n}
									onClick={() => {
										windowSize(n);
										select(undefined);
										showAll(false);
									}}
								>
									{n === 1 ? '24 ч' : n + ' д'}
								</button>
							))}
						</div>
					</Head>
					<div className="netLine">
						<strong>
							{signed(totals.net)} <Plat />
						</strong>
					</div>
					<div className="cashLegend">
						<span>Продажи · {num(totals.sell)}</span>
						<span>Покупки · {num(totals.buy)}</span>
					</div>
					<div className="ledgerBars">
						{totals.buckets.map((b, i) => (
							<button
								key={i}
								aria-label={date(b.t, true) + ' · продажи ' + b.sell + ', покупки ' + b.buy}
								aria-pressed={i === chosen}
								onPointerEnter={() => select(i)}
								onFocus={() => select(i)}
								onClick={() => select(i)}
							>
								<i style={{ height: (b.sell / max) * 100 + '%' }} />
								<i style={{ height: (b.buy / max) * 100 + '%' }} />
							</button>
						))}
					</div>
					<div className="between">
						<small>{date(m.now - 86400000 * days, true)}</small>
						<small>Сейчас</small>
					</div>
					{entry && (
						<p className="help">
							За {days === 1 ? 'час' : 'сутки'} до {date(entry.t, true)} · +{num(entry.sell)} / −
							{num(entry.buy)} пл.
						</p>
					)}
				</section>
				<section className="panel">
					<Head icon={<ReceiptText />} label="Операции" count={deals.length}>
						<button className="textLink" onClick={() => showAll(!all)}>
							{all ? 'Выбранный период' : 'За всё время'}
						</button>
					</Head>
					{removed && (
						<div className="stockInline" role="status">
							<span>Запись удалена</span>
							<button
								className="textLink"
								onClick={() => {
									if (m.save({ deals: [removed, ...m.person.deals] })) undo(undefined);
								}}
							>
								Отменить
							</button>
						</div>
					)}
					{deals.slice(0, limit).map((d) => (
						<div key={d.id} className="ledgerRow">
							<span className="vertical">
								{d.slug ? (
									<a href={itemUrl(d.slug)}>
										<b>{d.name}</b>
									</a>
								) : (
									<b>{d.name}</b>
								)}
								<small>
									{date(d.at, true)} · {num(d.units)} × {num(d.price)} пл.
								</small>
							</span>
							<strong className={d.side === 'sell' ? 'good' : 'spent'}>
								{signed((d.side === 'sell' ? 1 : -1) * d.price * d.units)} <Plat />
							</strong>
							<button
								className="iconBtn"
								aria-label={'Удалить операцию ' + d.name}
								onClick={() => {
									if (m.save({ deals: m.person.deals.filter((v) => v.id !== d.id) })) undo(d);
								}}
							>
								<Trash2 size={16} />
							</button>
						</div>
					))}
					{!deals.length && (
						<p className="empty">
							Здесь появятся совершённые обмены. Запиши первый, чтобы увидеть баланс за выбранный период.
						</p>
					)}
					{deals.length > limit && (
						<button className="textLink" onClick={() => more(limit + 25)}>
							Показать ещё
						</button>
					)}
				</section>
			</div>
			<TradeForm m={m} key={m.catalog?.items[m.key]?.slug ?? ''} />
		</div>
	);
}
function Limits({ m }: { m: Model }) {
	const list = [...m.targets].sort((a, b) => Number(b.met) - Number(a.met));
	return (
		<div className="columns">
			<section className="panel">
				<Head icon={<Bell />} label="Отслеживание цен" count={list.length} />
				{!list.length && (
					<p className="empty">Выбери предмет и цену, при которой хочешь купить или продать его.</p>
				)}
				{list.map((t) => (
					<div className="ledgerRow" key={t.slug + t.direction}>
						<a className="vertical" href={itemUrl(t.slug)}>
							<b>{m.catalog?.items[t.slug]?.ru ?? t.slug}</b>
							<small>
								{t.direction === 'buy' ? 'Купить до' : 'Продать от'} {t.price} пл. ·{' '}
								{t.at ? (t.daily ? 'Архив ' : 'Онлайн ') + date(t.at, true) : 'Снимка нет'}
							</small>
						</a>
						<span className="vertical">
							<b className={t.met ? 'good' : ''}>
								{t.priceNow ? amountLabel(t.priceNow, t.units) : '—'}
							</b>
							<small>{t.met ? 'Цена достигнута' : t.crossed ? 'Сверь заявки' : 'Ждём цену'}</small>
						</span>
						<button
							className="iconBtn"
							aria-label={'Удалить цель ' + t.slug}
							onClick={() =>
								m.save({
									limits: m.person.limits.filter(
										(l) => l.slug !== t.slug || l.direction !== t.direction
									),
								})
							}
						>
							<Trash2 size={16} />
						</button>
					</div>
				))}
				<RowLink href="#market/daily">Открыть рынок заявок</RowLink>
			</section>
			<LimitForm key={m.catalog?.items[m.key]?.slug ?? ''} m={m} />
		</div>
	);
}
function amountLabel(n: number, units: number) {
	return num(n) + ' пл.' + (units > 1 ? ' × ' + units : '');
}
function readSavedKits(): Record<string, Kit> {
	const out: Record<string, Kit> = {};
	for (const frame of frames) {
		try {
			const raw = localStorage.getItem('tenno-kit-v1-' + frame.id);
			if (!raw) continue;
			const kit = restoreKit(frame, JSON.parse(raw));
			if (kit) out[frame.id] = kit;
		} catch {}
	}
	return out;
}
function isFrameKitValid(frameId: string, kit: unknown) {
	const frame = frames.find((f) => f.id === frameId);
	return !!frame && !!restoreKit(frame, kit);
}
function Backup({ m }: { m: Model }) {
	const ref = useRef<HTMLInputElement>(null);
	const [message, say] = useState('');
	const [pending, ask] = useState<PersonalBackup>();
	return (
		<details className="panel localData">
			<summary>Данные на этом устройстве · перенос и резервная копия</summary>
			<p className="help">
				Запас, цели, серии, журнал, сохранённые сборки, избранное и настройки фарма сохраняются в этом
				браузере. Файл переносится между ПК и приватным превью (поддерживается и старый формат). Импорт
				заменяет данные только после подтверждения.
			</p>
			<div className="stockInline">
				<button
					className="textLink"
					onClick={() => {
						const payload = exportBackup(m.person, m.favorites, m.options, readSavedKits());
						const a = document.createElement('a');
						a.href = URL.createObjectURL(
							new Blob([JSON.stringify(payload)], {
								type: 'application/json',
							})
						);
						a.download = 'tenno-plan-' + new Date().toISOString().slice(0, 10) + '.json';
						a.click();
						const href = a.href;
						setTimeout(() => URL.revokeObjectURL(href), 20000);
					}}
				>
					<Download size={16} />
					Сохранить файл
				</button>
				<input
					hidden
					type="file"
					ref={ref}
					accept="application/json,.json"
					onChange={async (e) => {
						const f = e.target.files?.[0];
						e.target.value = '';
						if (!f) return;
						ask(undefined);
						say('');
						try {
							if (f.size > 5_000_000) throw Error();
							const parsed = parseBackup(JSON.parse(await f.text()), isFrameKitValid);
							if (!parsed) throw Error();
							ask(parsed);
						} catch {
							say('Файл повреждён или не подходит. Данные не изменены.');
						}
					}}
				/>
				<button className="textLink" onClick={() => ref.current?.click()}>
					<Upload size={16} />
					Загрузить копию
				</button>
			</div>
			{pending && (
				<>
					<p>
						Операций в файле — {pending.data.deals.length}, серий — {pending.data.runs?.length ?? 0},{' '}
						ценовых целей — {pending.data.limits.length}, видов реликвий —{' '}
						{Object.keys(pending.data.stock).length}
						{pending.format === 'tenno-personal-2'
							? `, в избранном — ${pending.favorites?.length ?? 0}, сборок — ${Object.keys(pending.kits ?? {}).length}`
							: ' (предыдущий формат)'}
						. Текущие записи будут заменены.
					</p>
					<div className="chips">
						<button
							onClick={() => {
								try {
									writeBackup(localStorage, pending);
									m.applyBackup(pending);
									say('Копия загружена.');
									ask(undefined);
								} catch (e) {
									say(
										e instanceof AggregateError
											? 'Не удалось завершить импорт и откатить все записи. Сохрани копию данных из этой вкладки.'
											: 'Не удалось записать копию. Исходные записи сохранены. Проверь свободное место и доступ к хранилищу.'
									);
								}
							}}
						>
							Заменить записи
						</button>
						<button
							onClick={() => {
								ask(undefined);
								say('Импорт отменён. Исходные записи не изменены.');
							}}
						>
							Отмена
						</button>
					</div>
				</>
			)}
			{message && <p role="status">{message}</p>}
		</details>
	);
}
export function Desk({ m }: { m: Model }) {
	const id = pages.some((p) => p[0] === m.id) ? m.id : '';
	return (
		<>
			<div className="pageTitle">
				<div>
					<small>ЛИЧНЫЕ ДАННЫЕ · В БРАУЗЕРЕ</small>
					<h1>Мой план</h1>
				</div>
				<a className="primary" href="#desk/journal">
					<Plus size={18} />
					Записать обмен
				</a>
			</div>
			<nav className="subnav" aria-label="Личный план">
				{pages.map(([key, title]) => (
					<a
						key={key}
						href={key ? '#desk/' + key : '#desk'}
						aria-current={key === id ? 'page' : undefined}
					>
						{title}
					</a>
				))}
			</nav>
			{id === 'stock' ? (
				<Stock m={m} />
			) : id === 'runs' ? (
				<Runs m={m} />
			) : id === 'journal' ? (
				<Journal m={m} />
			) : id === 'limits' ? (
				<Limits m={m} />
			) : (
				<Plan m={m} />
			)}
			<Backup m={m} />
		</>
	);
}
