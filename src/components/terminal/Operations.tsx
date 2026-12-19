import { useState, useMemo, useEffect } from 'react';
import {
	ArrowLeft,
	MonitorUp,
	Bell,
	ScanEye,
	Target,
	Crosshair,
	ChevronRight,
	Star,
	Play,
} from 'lucide-react';
import { type Model, countdown, num, itemUrl, route, modes, date } from './model';
import { Cycles, Dispatch, useIntel } from './Intel';
import type { Ops } from './useOperations';
import { validRun, totals, type Run } from '../../utils/operations';
import { withBase } from '../../utils/url';

type Props = { m: Model; o: Ops };
function readHistory(): Run[] {
	const rows = JSON.parse(localStorage.getItem('tenno-log') || '[]');
	if (!Array.isArray(rows) || !rows.every(validRun)) throw Error();
	return rows;
}
function Session({ m, o }: Props) {
	const { run, active, save, best, stats, count } = o;
	const [history, archive] = useState<Run[]>(() => {
		try {
			return readHistory();
		} catch {
			return [];
		}
	});
	const [error, warn] = useState('');
	useEffect(() => {
		function sync(e: StorageEvent) {
			if (e.key === 'tenno-log' || !e.key)
				try {
					archive(readHistory());
				} catch {
					warn('Архив недоступен');
				}
		}
		window.addEventListener('storage', sync);
		return () => window.removeEventListener('storage', sync);
	}, []);
	function finish() {
		if (!run) return;
		try {
			const next = [run, ...readHistory().filter((r) => r.start !== run.start)].slice(0, 50);
			localStorage.setItem('tenno-log', JSON.stringify(next));
			archive(next);
			save(null);
		} catch {
			warn('Не удалось сохранить отчёт. Проверь место в браузере.');
		}
	}
	return (
		<>
			{!run ? (
				<form
					className="opFlex"
					onSubmit={(e) => {
						e.preventDefault();
						const start = Date.now();
						save({ start, end: start + o.budget * 60000, goal: o.goal, loot: [], selected: best?.f.id });
					}}
				>
					<label>
						Время, мин
						<input
							type="number"
							required
							min="5"
							max="480"
							value={o.budget || ''}
							onChange={(e) => o.duration(+e.target.value)}
						/>
					</label>
					<label>
						Цель, пл.
						<input
							type="number"
							required
							min="1"
							max="100000"
							value={o.goal || ''}
							onChange={(e) => o.target(+e.target.value)}
						/>
					</label>
					<button className="opGold">
						<Play size={16} /> Начать операцию
					</button>
				</form>
			) : (
				<>
					<div className="opFlex">
						<strong className="opClock">{active ? countdown(run.end, m.now) : 'Итоги операции'}</strong>
						{active ? (
							<button onClick={() => save({ ...run, stopped: Date.now() })}>Завершить</button>
						) : (
							<button onClick={finish}>В архив и к новой операции</button>
						)}
					</div>
					<div className="opRow">
						<span>
							Продано{' '}
							<b>
								{num(stats.paid)} / {run.goal} пл.
							</b>
						</span>
						<span>В добыче ≈ {num(stats.held)} пл.</span>
					</div>
					<div className="opMeter">
						<i style={{ width: Math.min(100, (100 * (stats.paid + stats.held)) / run.goal) + '%' }} />
						<i style={{ width: Math.min(100, (100 * stats.paid) / run.goal) + '%' }} />
					</div>
					{error && <p>{error}</p>}
				</>
			)}
			{best ? (
				<div className="opPlan">
					<div className="opRow">
						<a href={route(best.f, best.r)}>
							<b>
								{best.f.mission} · {best.f.node} <ChevronRight size={17} />
							</b>
							<small>
								{modes[best.f.mode]} · закрытие через {countdown(best.f.expiresAt, m.now)}
							</small>
						</a>
						<strong>
							{best.r.id}
							{count ? ' × ' + count : ''}
						</strong>
					</div>
					<p>
						<em>◇ VEX</em>{' '}
						{count
							? 'За ' +
								num((count * best.minutes) / best.runs) +
								' мин можно получить добычу примерно на ' +
								num(count * best.perRun) +
								' пл. ' +
								(best.expected < stats.left
									? 'Одной серии мало. После забега пересчитаю остаток.'
									: 'Этого может хватить для цели.')
							: !run
								? 'Укажи цель в платине.'
								: stats.paid >= run.goal
									? 'Цель по выручке достигнута.'
									: 'Добыча покрывает цель по оценке. Проверь цены продажи.'}
					</p>
					<small>
						{m.person.onlyMine ? 'Из моего запаса' : 'Все доступные реликвии'} ·{' '}
						{m.options.party === 1 ? 'Соло' : 'Отряд × ' + m.options.party} ·{' '}
						{m.daily ? 'Заявки' : m.reference ? 'WFInfo' : 'Закрытые ордера'} ·{' '}
						<a href="#desk">Настроить запас ↗</a>
					</small>
					{active && run && o.plans.length > 1 && (
						<details>
							<summary>Другие маршруты · {o.plans.length - 1}</summary>
							{o.plans
								.filter((p) => p !== best)
								.map((p) => (
									<button type="button" key={p.f.id} onClick={() => save({ ...run, selected: p.f.id })}>
										{p.f.node} · {p.r.id} × {p.runs} ≈ {num(p.expected)} пл.
									</button>
								))}
						</details>
					)}
				</div>
			) : (
				(!run || active) && (
					<p>
						{m.loading
							? 'Ищу маршрут…'
							: m.error || m.stale
								? 'Сводка разломов недоступна. Жду обновления.'
								: 'Нет маршрута с проверенной ценой на оставшееся время. Уточни запас или длительность.'}{' '}
						<a href="#desk">Мой план ↗</a>
					</p>
				)
			)}
			{run && <Journal key={run.start} m={m} o={o} run={run} />}
			{!!history.length && (
				<details>
					<summary>Архив · {history.length}</summary>
					{history.map((r) => (
						<details key={r.start}>
							<summary>
								{date(r.start, true)} · {r.loot.length} наград · продано на {totals(r).paid} пл.
							</summary>
							{r.loot.map((x, i) => (
								<small key={i}>
									{x.relic} · {x.name} · {x.sold ?? '≈ ' + num(x.value)} пл.
								</small>
							))}
						</details>
					))}
				</details>
			)}
		</>
	);
}
function Journal({ m, o, run }: Props & { run: Run }) {
	const [relic, select] = useState(''),
		[key, pick] = useState('');
	const id = relic || o.best?.r.id || '';
	const r = m.catalog?.relics.find((x) => x.id === id);
	const items = m.catalog?.items;
	const value = (k: string) => {
		const p = m.farmPrices[k];
		return p && !p.stale && p.usable !== false ? p.price : 0;
	};
	const loot = run.loot;
	const options = useMemo(
		() => m.catalog?.relics.map((x) => <option key={x.id}>{x.id}</option>),
		[m.catalog]
	);
	return (
		<>
			<form
				className="opFlex opLoot"
				onSubmit={(e) => {
					e.preventDefault();
					const reward = r?.rewards.find((w) => w.key === key);
					if (!reward) return;
					o.save({
						...run,
						selected: undefined,
						loot: [
							...loot,
							{ name: items?.[key]?.ru || key, value: reward.bound ? 0 : value(key), relic: id },
						],
					});
					pick('');
					select('');
				}}
			>
				<label>
					Реликвия
					<select
						aria-label="Реликвия"
						value={id}
						required
						onChange={(e) => {
							select(e.target.value);
							pick('');
						}}
					>
						<option value="">Выбери</option>
						{options}
					</select>
				</label>
				<label className="opGrow">
					Награда
					<select
						aria-label="Награда"
						required
						value={key}
						onChange={(e) => {
							pick(e.target.value);
							select(id);
						}}
					>
						<option value="">Выбери предмет</option>
						{r?.rewards.map((w, i) => (
							<option key={i} value={w.key}>
								{items?.[w.key]?.ru || w.key} ·{' '}
								{w.bound || !value(w.key) ? 'без оценки' : '≈ ' + num(value(w.key)) + ' пл.'}
							</option>
						))}
					</select>
				</label>
				<button>+ Записать</button>
			</form>
			{loot.length > 0 && (
				<details open>
					<summary>Журнал · {loot.length}</summary>
					{loot.map((x, i) => (
						<div className="opRow" key={i}>
							<div>
								{x.name}
								<small>
									{x.relic} · ≈ {num(x.value)} пл.
								</small>
							</div>
							{x.sold == null ? (
								<form
									className="opFlex"
									onSubmit={(e) => {
										e.preventDefault();
										const sold = Number(new FormData(e.currentTarget).get('price'));
										o.save({ ...run, loot: loot.map((v, j) => (i === j ? { ...v, sold } : v)) });
									}}
								>
									<input
										type="number"
										name="price"
										min={1}
										max={1000000}
										placeholder="Пл."
										aria-label="Сумма продажи"
										required
									/>
									<button>Продано</button>
								</form>
							) : (
								<button
									onClick={() =>
										o.save({ ...run, loot: loot.map((v, j) => (i === j ? { ...v, sold: undefined } : v)) })
									}
								>
									Отменить продажу · {x.sold} пл.
								</button>
							)}
						</div>
					))}
					<button onClick={() => o.save({ ...run, loot: loot.slice(0, -1) })}>Убрать последнюю запись</button>
				</details>
			)}
			<small>Отмечай добычу и продажи вручную. Расход реликвий учитывается только в этой операции.</small>
		</>
	);
}
function Hunter({ m, o }: Props) {
	const [query, set] = useState('');
	const found = useMemo(
		() =>
			query.trim()
				? Object.entries(m.catalog?.items ?? {})
						.filter(
							([k, x]) =>
								!m.favorites.includes(k) &&
								(x.ru + ' ' + x.name).toLowerCase().includes(query.trim().toLowerCase())
						)
						.slice(0, 6)
				: [],
		[query, m.catalog, m.favorites]
	);
	return (
		<section>
			<h2>
				<ScanEye /> Охотник за платиной
			</h2>
			<input
				className="opSearch"
				aria-label="Поиск предмета"
				placeholder="Название на русском или английском"
				type="search"
				value={query}
				onChange={(e) => set(e.target.value)}
			/>
			{query.trim() && !found.length && <p>Новых совпадений нет</p>}
			{found.map(([k, x]) => (
				<button
					key={k}
					onClick={() => {
						m.toggle(k);
						set('');
					}}
				>
					+ {x.ru || x.name}
				</button>
			))}
			{!o.watched.length && (
				<p>
					Добавь предмет или отметь звёздочкой на <a href="#market">рынке</a>.
				</p>
			)}
			{o.watched.map((w) => (
				<div className="opRow" key={w.key}>
					<a href={itemUrl(w.key)}>
						<b>{w.name}</b>
						<small>
							{w.liquidity === 'Мало данных' ? w.liquidity : w.liquidity + ' ликвидность'} · объём{' '}
							{w.volume ?? '—'} · покупателей {w.buyers ?? '—'}
						</small>
					</a>
					<div>
						{w.price != null ? num(w.price) + ' пл.' : 'Нет цены'}
						<small>{w.jump != null ? (w.jump > 0 ? '+' : '') + num(w.jump) + '%' : 'Нет сравнения'}</small>
					</div>
					<button aria-label={'Не следить · ' + w.name} onClick={() => m.toggle(w.key)}>
						<Star size={16} fill="currentColor" />
					</button>
				</div>
			))}
			<small>
				Закрытые ордера за 24 ч к предыдущим суткам. Ликвидность оценена по объёму и числу покупателей. Цена
				продажи не гарантирована.
			</small>
		</section>
	);
}
function Alerts({ o }: { o: Ops }) {
	const { settings: s, configure } = o;
	const [note, set] = useState('');
	return (
		<section>
			<h2>
				<Bell /> Сигналы VEX
			</h2>
			<div className="opFlex">
				<button
					aria-pressed={s.enabled}
					onClick={() => configure({ ...s, enabled: !s.enabled, desktop: false })}
				>
					{s.enabled ? 'Сигналы включены' : 'Включить сигналы'}
				</button>
				<label>
					Скачок от
					<select value={s.threshold} onChange={(e) => configure({ ...s, threshold: +e.target.value })}>
						{[5, 10, 15, 20, 30, 50].map((n) => (
							<option key={n} value={n}>
								{n}%
							</option>
						))}
					</select>
				</label>
				{s.enabled && (
					<button
						aria-pressed={s.desktop}
						onClick={async () => {
							if (s.desktop) {
								configure({ ...s, desktop: false });
								return;
							}
							try {
								if ((await Notification.requestPermission()) === 'granted') {
									configure({ ...s, desktop: true });
									set('');
									return;
								}
							} catch {}
							set('Браузер не разрешил уведомления. Сигналы на сайте остаются включены.');
						}}
					>
						{s.desktop ? 'Системные включены' : 'Уведомления ОС'}
					</button>
				)}
			</div>
			<small>
				{note ||
					'Разломы, ночь на Цетусе, цены и цель операции. Оставь открытым Орбитер, терминал или мини-окно. Озвучка включается в чате VEX.'}
			</small>
			{o.alerts.slice(0, 5).map((a) => (
				<p key={a.key}>{a.text}</p>
			))}
		</section>
	);
}
export default function Operations({ m, o }: Props) {
	const mini = m.id === 'mini';
	const feed = useIntel();
	return (
		<main className={'ops' + (mini ? ' opMini' : '')}>
			<header>
				<a href={mini ? '#ops' : '#orbiter'}>
					<ArrowLeft size={17} /> {mini ? 'В штаб' : 'Орбитер'}
				</a>
				<b>TENNO OS</b>
				{!mini && (
					<a
						href="#ops/mini"
						target="tennoMini"
						onClick={(e) => {
							const popup = window.open('#ops/mini', 'tennoMini', 'popup,width=460,height=790');
							if (popup) {
								e.preventDefault();
								popup.focus();
							}
						}}
					>
						<MonitorUp size={18} /> Мини-окно
					</a>
				)}
			</header>
			<div
				className="opHero"
				style={{
					backgroundImage:
						'linear-gradient(90deg,#071321 5%,#07132170 70%),url(' + withBase('/bridge.webp') + ')',
				}}
			>
				<h1>{mini ? 'Операция' : 'Штаб операций'}</h1>
				<Cycles m={m} cycles={feed.cycles} />
			</div>
			{o.failed && <p>Локальное хранилище недоступно. Синхронизация окон не гарантирована.</p>}
			<div className="opGrid">
				<div>
					<section>
						<h2>
							<Target /> Игровая сессия
						</h2>
						<Session m={m} o={o} />
					</section>
					{!mini && <Hunter m={m} o={o} />}
					<Alerts o={o} />
				</div>
				{!mini && (
					<div>
						<Dispatch m={m} feed={feed} />
						<a href="#today">
							<Crosshair size={18} /> Открыть терминал
						</a>
					</div>
				)}
			</div>
		</main>
	);
}
