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
import { validPersonal, journal, integer, bonusChance, type Deal } from '../../utils/desk';
import { refinements, type WindowSize } from '../../utils/tenno';
import { recentBoard } from '../../utils/daily';
import { TradeForm, LimitForm } from './Trade';
const modeNames = { all: 'Все режимы', ...modes };
const pages = [
	['', 'Маршрут'],
	['stock', 'Запас'],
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
				<small>{week.list.length} операций</small>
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
						<a href={route(best.f, best.r)} className="primary">
							Награды и маршрут <ArrowUpRight size={17} />
						</a>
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
function Backup({ m }: { m: Model }) {
	const ref = useRef<HTMLInputElement>(null);
	const [message, say] = useState('');
	const [pending, ask] = useState<typeof m.person>();
	return (
		<details className="panel localData">
			<summary>Данные на этом устройстве · перенос и резервная копия</summary>
			<p className="help">
				Запас, цели и журнал сохраняются в этом браузере. Файл можно перенести на другое устройство или в
				закрытое превью. Импорт заменяет эти данные только после подтверждения.
			</p>
			<div className="stockInline">
				<button
					className="textLink"
					onClick={() => {
						const a = document.createElement('a');
						a.href = URL.createObjectURL(
							new Blob([JSON.stringify({ format: 'tenno-personal-1', data: m.person })], {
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
							const x = JSON.parse(await f.text());
							if (x.format !== 'tenno-personal-1' || !validPersonal(x.data)) throw Error();
							ask(x.data);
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
						В файле {pending.deals.length} операций, {pending.limits.length} целей по цене и{' '}
						{Object.keys(pending.stock).length} видов реликвий. Текущие записи будут заменены.
					</p>
					<div className="chips">
						<button
							onClick={() => {
								if (m.save(pending)) {
									say('Копия загружена.');
									ask(undefined);
								}
							}}
						>
							Заменить записи
						</button>
						<button onClick={() => ask(undefined)}>Отмена</button>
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
