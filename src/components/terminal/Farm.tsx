import { useState, useMemo, lazy, Suspense } from 'react';
import { Orbit, ChevronRight, MapPin, Layers3, Crosshair } from 'lucide-react';
import { RELIC_TIERS, type Fissure } from '../../utils/fissures';
import { fits, traces, refinements, farmSeries, HOUR, DAY, type Relic } from '../../utils/tenno';
import { withBase } from '../../utils/url';
import { damage, builds, buildFor } from '../../data/farmBuilds';
import { Compare } from './Compare';
import { Head, Plat, RelicIcon, Outside, Period, RowLink } from './Atoms';
import { type Model, modes, minutes, route, countdown, available, num, itemUrl } from './model';

const Chart = lazy(() => import('./PriceChart'));
const rewardNames: Record<string, string> = {
	'Forma Blueprint': 'Форма (чертёж)',
	'2X Forma Blueprint': 'Форма ×2 (чертёж)',
	'Exilus Weapon Adapter Blueprint': 'Эксилус-адаптер оружия (чертёж)',
	'1200X Kuva': 'Кува ×1 200',
	'Riven Sliver': 'Осколок Разлома',
};

function Earnings({ r, m, rank, duration }: { r: Relic; m: Model; rank: number; duration: number }) {
	const { days, party } = m.options;
	const step = days === 1 ? HOUR : DAY;
	const end = Math.floor(m.now / step) * step;
	const series = useMemo(
		() => farmSeries(r, rank, party, duration, days, end, m.feed.market.closed),
		[r, rank, party, duration, days, end, m.feed.market.closed]
	);
	const rates = series.map((p) => p.price);
	return (
		<section className="panel">
			<Head icon={<Layers3 />} label="Платина в час">
				<Period m={m} long />
			</Head>
			{series.length > 1 ? (
				<>
					<h3>
						{num(Math.min(...rates))} – {num(Math.max(...rates))} <Plat />
						/ч
					</h3>
					<Suspense fallback={<div className="chart" />}>
						<Chart farm book={false} days={days} rows={series} end={end} events="[]" />
					</Suspense>
					<p className="help">
						Оценка для {r.id} при {duration} мин на цикл. В каждой точке берём цены за предыдущие{' '}
						{days === 1 ? '24 часа.' : days + ' дн.'} Точек с ценами всех наград · {series.length} из{' '}
						{days === 1 ? 24 : days}. Время в UTC.
					</p>
				</>
			) : (
				<p className="help">
					Не хватает наблюдений по всем продаваемым наградам для сравнения периодов.
				</p>
			)}
		</section>
	);
}

export function Fissures({ m, compact = false }: { m: Model; compact?: boolean }) {
	const [tier, setTier] = useState('');
	const [mode, setMode] = useState('');
	const [ready, setReady] = useState(false);
	const filtered = m.routes.filter(
		({ f, duration }) =>
			(!tier || f.tier === tier) &&
			(!mode || mode === f.mode) &&
			(!ready || f.expiresAt > m.now + duration * 60_000)
	);
	const first = filtered.filter((x, i) => filtered.findIndex((y) => y.f.tier === x.f.tier) === i);
	const visible = compact
		? [...first, ...filtered.filter((x) => !first.includes(x))].slice(0, 6)
		: filtered;
	return (
		<section className="panel fissures">
			<Head
				label="Разломы Бездны"
				icon={<Orbit />}
				count={m.routes.length}
				href={compact ? '#farm' : undefined}
				action="Все маршруты"
			/>
			<div className="chips">
				{['', ...RELIC_TIERS].map((t) => (
					<button key={t} aria-pressed={t === tier} onClick={() => setTier(t)}>
						{t || 'Все'}
					</button>
				))}
			</div>
			{!compact && (
				<div className="between filters">
					<select aria-label="Режим миссии" value={mode} onChange={(e) => setMode(e.target.value)}>
						<option value="">Все режимы</option>
						{Object.entries(modes).map(([k, v]) => (
							<option key={k} value={k}>
								{v}
							</option>
						))}
					</select>
					<label>
						<input type="checkbox" checked={ready} onChange={(e) => setReady(e.target.checked)} /> Хватит
						на забег
					</label>
				</div>
			)}
			<div className="fissureRow labels">
				<span>Реликвия</span>
				<span>Миссия</span>
				<span>Пл./ч</span>
				<span>Осталось</span>
				<span />
			</div>
			<div className={compact ? '' : 'scrollList'}>
				{visible.map(({ f, best, rate, duration }) => (
					<a
						className="fissureRow"
						key={f.id}
						href={route(f, best?.r)}
						aria-current={m.id === f.id ? 'true' : undefined}
					>
						<span className="relicCell">
							<RelicIcon tier={best?.r.tier ?? f.tier} />
							<span className="vertical">
								<b>{best?.r.id ?? f.tier}</b>
								{f.tier === 'Omnia' && <small>Omnia</small>}
							</span>
						</span>
						<span className="vertical">
							<b>{f.mission}</b>
							<small>
								{f.node}
								{f.mode !== 'normal' && ' · ' + modes[f.mode]}
							</small>
						</span>
						<b className="yield">{rate > 0 ? (best?.value?.missing ? '≥ ' : '') + num(rate, 0) : '—'}</b>
						<time className={f.expiresAt - m.now < duration * 60000 ? 'loss' : ''}>
							{countdown(f.expiresAt, m.now)}
						</time>
						<ChevronRight size={16} />
					</a>
				))}
				{!filtered.length && (
					<p className="empty">
						{m.loading
							? 'Получаем разломы…'
							: !m.world && (m.error || m.feed.issues.includes('world'))
								? 'Не удалось проверить разломы. Повторим запрос автоматически.'
								: m.routes.length
									? 'Под эти условия нет разломов. Сними фильтр или выбери другую эру.'
									: 'Активных разломов пока нет. Можно проверить реликвии из запаса.'}
					</p>
				)}
			</div>
			<p className="help">
				{m.daily ? 'Предложения · ' : m.reference ? 'WFInfo · ' : ''}Оценка за час ·{' '}
				{m.options.party === 1 ? 'соло' : m.options.party + ' игрока'} ·{' '}
				{tier === 'Requiem' ? 'Eterna без улучшений' : refinements[m.options.rank].toLowerCase()} ·{' '}
				{m.options.run || 'по типу миссии'}
				{m.options.run ? ' мин' : ''} · добыча {m.options.acquire} мин
			</p>
		</section>
	);
}
function TimeInput({
	label,
	value,
	onChange,
	base = 0,
}: {
	label: string;
	value: number;
	onChange: (x: number) => void;
	base?: number;
}) {
	return (
		<label className="field">
			<span>{label}</span>
			<input
				type="number"
				min="0"
				max="600"
				inputMode="numeric"
				placeholder={String(base)}
				value={value || ''}
				onChange={(e) => onChange(Math.max(0, Math.min(600, Math.round(Number(e.target.value)))))}
			/>
		</label>
	);
}
function Sources({ r }: { r: Relic }) {
	const [more, show] = useState(false);
	return (
		<section className="panel">
			<Head icon={<MapPin />} label="Где взять реликвию" />
			{r.id === 'Requiem Eterna' ? (
				<p>
					Поток Кувы или Сифон Кувы.{' '}
					<Outside url="https://www.warframe.com/en/patch-notes/pc/42-0-0">Правила Eterna</Outside>
				</p>
			) : r.tier === 'Requiem' ? (
				<p>Старая серия. Проверь товары Палладино или свой запас.</p>
			) : !r.sources.length ? (
				<p className="help">
					В таблице обычных миссий нет источника. Используй запас или проверь ротацию Прайм Возрождения.
				</p>
			) : (
				<div className="scrollList">
					{r.sources.slice(0, more ? undefined : 4).map((s, i) => (
						<div key={i} className="between sourceRow">
							<span className="vertical">
								<b>{s.node}</b>
								<small>
									{s.mission}
									{s.rotation ? ' · ротация ' + s.rotation : ''}
								</small>
							</span>
							<b>{num(s.chance, 2)}%</b>
						</div>
					))}
				</div>
			)}
			<div className="between actions">
				{r.sources.length > 4 && (
					<button className="textLink" onClick={() => show(!more)}>
						{more ? 'Свернуть' : 'Все источники (' + r.sources.length + ')'}
					</button>
				)}
				<Outside url="https://www.warframe.com/droptables">Таблицы дропа</Outside>
			</div>
		</section>
	);
}
function Guide({ f }: { f: Fissure }) {
	const frame = buildFor(f);
	const faction = damage[f.enemy];
	return (
		<section className="panel">
			<Head icon={<Crosshair />} label="Сборка под миссию" />
			<RowLink href={'#builds/' + (f.mission === 'Шпионаж' ? 'wukong' : frame)}>
				Моды, цены и патчи
			</RowLink>
			<RowLink href={withBase('/warframes/' + frame + '/#farm-build')}>
				<b>
					{builds[frame].name} · {builds[frame].focus}
				</b>
			</RowLink>
			<p>
				{faction
					? faction[0] + ' · ' + faction[1]
					: 'Сверь фракцию и уязвимости узла на звёздной карте.'}
			</p>
			<p className="help">
				{f.mode === 'normal'
					? 'Базовая сборка для обычных узлов.'
					: 'Базовая сборка для наземного боя. Для этого режима понадобится дополнительная подготовка.'}{' '}
				У разлома могут появиться порабощённые.{' '}
				<Outside url="https://wiki.warframe.com/w/Damage_Types">Уязвимости фракций</Outside>
			</p>
		</section>
	);
}
function Loot({ m, f, r, expired }: { m: Model; f?: Fissure; r: Relic; expired: boolean }) {
	const { run, acquire, party } = m.options;
	const fixed = r.id === 'Requiem Eterna';
	const rank = fixed ? 0 : m.options.rank;
	const time = run || minutes(f);
	const value = m.all.find((x) => x.r.id === r.id)?.value;
	const candidates = m.all.filter(
		(x) =>
			!f || (fits(f.tier, x.r) && (!m.person.onlyMine || m.person.stock[x.r.id] > 0 || x.r.id === r.id))
	);
	const compatible = !f && m.routes.find((row) => fits(row.f.tier, r));
	const earn = (n: number) =>
		value?.ev ? (value.missing ? '≥ ' : '≈ ') + num((value.ev * 60) / n) : '—';
	return (
		<div className="stack detail">
			<section className="panel rewards">
				<div className="heading">
					<h2>
						<RelicIcon tier={r.tier} />
						{r.id}
					</h2>
					{f && <time>{countdown(f.expiresAt, m.now)}</time>}
				</div>
				{expired && (
					<p className="warning">
						Этот разлом уже закрылся или отсутствует в сводке. Выбери новый маршрут.
					</p>
				)}
				{f ? (
					<>
						<h3>
							{f.mission} · {f.node}
						</h3>
						<p className="help">
							{modes[f.mode]} · {f.tier === 'Omnia' ? 'Omnia принимает Lith, Meso, Neo и Axi' : f.tier} ·{' '}
							{f.mode === 'storm'
								? 'Нужен Рэйлджек или отряд'
								: f.mode === 'steel-path'
									? 'Нужен открытый Стальной путь'
									: 'Нужен открытый узел'}{' '}
							· 10 реагента
						</p>
						{f.expiresAt - m.now < time * 60_000 && (
							<p className="warning">До закрытия меньше одного расчётного забега.</p>
						)}
					</>
				) : (
					<p className="help">Расчёт без привязки к разлому. Выбери активную миссию в списке.</p>
				)}
				{compatible && (
					<RowLink href={route(compatible.f, r)}>
						Открыть на {compatible.f.node} · {compatible.f.mission}
					</RowLink>
				)}
				<label className="field">
					<span>Реликвия · {candidates.length} вариантов</span>
					<select
						value={r.id}
						onChange={(e) => {
							location.hash = route(
								f,
								m.catalog?.relics.find((v) => v.id === e.target.value)
							);
						}}
					>
						{candidates.map(({ r, value: v }) => (
							<option key={r.id} value={r.id}>
								{r.id} · {v?.ev ? (v.missing ? '≥ ' : '') + num(v.ev, 2) + ' пл.' : 'нет цены'}
								{!available(r) ? ' · из запаса' : ''}
							</option>
						))}
					</select>
				</label>
				<div className="stockInline">
					<a href="#desk/stock" className="textLink">
						Мой запас · {m.person.stock[r.id] ?? 0}
					</a>
					<button className="textLink" onClick={() => m.setStock(r.id, (m.person.stock[r.id] ?? 0) + 1)}>
						+ В запас
					</button>
					{m.person.stock[r.id] && (
						<button className="textLink" onClick={() => m.setStock(r.id, m.person.stock[r.id] - 1)}>
							Открыта −1
						</button>
					)}
				</div>
				<div className="inputs">
					<label className="field">
						<span>Улучшение</span>
						<select value={rank} disabled={fixed} onChange={(e) => m.update({ rank: +e.target.value })}>
							{refinements.map((s, i) => (
								<option key={s} value={i}>
									{s} · {traces[i]} отг.
								</option>
							))}
						</select>
					</label>
					<label className="field">
						<span>Одинаковых реликвий</span>
						<select value={party} onChange={(e) => m.update({ party: +e.target.value })}>
							{[1, 2, 3, 4].map((n) => (
								<option key={n} value={n}>
									{n === 1 ? 'Соло' : n + ' в отряде'}
								</option>
							))}
						</select>
					</label>
					<TimeInput
						label="Забег, мин"
						base={minutes(f)}
						value={run}
						onChange={(run) => m.update({ run })}
					/>
					<TimeInput label="Добыча, мин" value={acquire} onChange={(acquire) => m.update({ acquire })} />
				</div>
				<div className="trio">
					<div>
						<small>За открытие</small>
						<b>
							{value?.ev ? (value.missing ? '≥ ' : '') + num(value.ev, 2) : '—'} <Plat />
						</b>
					</div>
					<div>
						<small>Из запаса / ч</small>
						<b>
							{earn(time)} <Plat />
						</b>
					</div>
					<div>
						<small>С добычей / ч</small>
						<b>
							{earn(time + acquire)} <Plat />
						</b>
					</div>
				</div>
				{!!value?.missing && (
					<p className="warning">
						Нет свежей цены для {num(value.missing * 100, 2)}% выпадений. Показана нижняя оценка по
						известным ценам.
					</p>
				)}
				<details>
					<summary>Как получилась оценка</summary>
					<p>
						Для соло складываем цену каждой награды, умноженную на её шанс. В отряде считаем максимум из{' '}
						{party} независимых открытий одинаковой реликвии. Все собирают реагент и выбирают самую
						дорогую награду.
					</p>
					<p>
						{m.daily
							? 'Берём минимальные цены продавцов из дневного снимка. Это ориентир для выставления, наличие покупателей неизвестно.'
							: m.reference
								? 'Используем отдельную сводку WFInfo по Прайм-предметам.'
								: 'Используем средневзвешенную цену закрытых ордеров.'}{' '}
						Непередаваемые предметы дают 0 пл. Делим ожидание на {time + acquire} мин и умножаем на 60.
						Время забега {run ? 'задано вручную' : 'оценено по типу миссии'}. Добычу, включая отголоски,
						задаёшь сам. Время торговли и налоги не учтены. Продажа по этой цене не гарантирована.
					</p>
				</details>
				<div className="rewardRow labels">
					<span>Награда</span>
					<span>Шанс</span>
					<span>Дук.</span>
					<span>Цена</span>
				</div>
				{[...r.rewards]
					.sort((a, b) => a.chances[rank] - b.chances[rank])
					.map((w) => {
						const item = m.catalog?.items[w.key];
						const p = m.farmPrices[w.key];
						const link = !!item?.slug && !w.bound;
						const label = item?.ru ?? w.key;
						const cells = (
							<>
								<span>{rewardNames[label] ?? label}</span>
								<span>{num(w.chances[rank], 2)}%</span>
								<span>{item?.ducats ?? '—'}</span>
								<b>
									{w.bound ? 'Личное' : p?.stale ? '—' : num(p?.price)}
									{link && <Plat />}
								</b>
							</>
						);
						return link ? (
							<a className="rewardRow" key={w.key} href={itemUrl(w.key)}>
								{cells}
							</a>
						) : (
							<div className="rewardRow" key={w.key}>
								{cells}
							</div>
						);
					})}
				<p className="help">
					Шанс на одно открытие.{' '}
					{m.daily
						? 'Дневные предложения продавцов за единицу. Отдельные лоты требуют несколько предметов. '
						: m.reference
							? 'Берём оценки WFInfo с объёмом от пяти единиц за сегодня и вчера.'
							: 'Для оценки нужны две точки и объём от пяти единиц. Выбросы исключаем.'}
					Нажми на награду для графика.
				</p>
				<a className="backMobile" href="#farm">
					К списку разломов
				</a>
			</section>
			{!m.daily && !m.reference && <Earnings r={r} m={m} rank={rank} duration={time + acquire} />}
			<Sources key={r.id} r={r} />
			{f && <Guide f={f} />}
		</div>
	);
}
export function Farm({ m }: { m: Model }) {
	const match = m.routes.find((x) => x.f.id === m.id);
	const expired = !!m.id && m.id !== '-' && !match;
	const selected = m.id ? match : m.routes[0];
	const f = selected?.f;
	const r =
		m.all.find((x) => x.r.id === m.key && (!f || fits(f.tier, x.r)))?.r ??
		selected?.best?.r ??
		(f
			? m.all.find((x) => fits(f.tier, x.r) && (!m.person.onlyMine || m.person.stock[x.r.id] > 0))?.r
			: m.all[0]?.r);
	return (
		<>
			<div className="pageTitle">
				<div>
					<small>{m.id === 'compare' ? 'СРАВНЕНИЕ' : 'РЕЛИКВИИ'} · PC + CROSSPLAY</small>
					<h1>Маршруты фарма</h1>
				</div>
				{m.daily ? (
					<a href="#market/daily" className="textLink">
						Дневные заявки
					</a>
				) : m.reference ? (
					<a href="#market/prime" className="textLink">
						Оценки WFInfo
					</a>
				) : (
					<Period m={m} long />
				)}
			</div>
			<div className="priceBasis">
				<div className="segments">
					<button aria-pressed={!m.daily} onClick={() => m.update({ daily: false })}>
						По рынку
					</button>
					<button aria-pressed={m.daily} onClick={() => m.update({ daily: true })}>
						По ценам продавцов
					</button>
				</div>
				<a href="#desk/stock" className="textLink">
					{m.person.onlyMine ? 'Только мой запас' : 'Учесть мой запас'}
				</a>
			</div>
			{m.daily && (
				<p className="warning">
					{Object.keys(m.farmPrices).length
						? 'Оценка по дневным ценам выставления. Покупка и продажа по ним не гарантированы.'
						: 'Свежей сводки предложений нет. Переключись на расчёт по рынку.'}
				</p>
			)}
			{m.reference && (
				<p className="warning">
					Мало свежих рыночных данных. Временный расчёт только по оценкам Прайм-предметов WFInfo. У
					сводки свой период, переключение окон недоступно.
				</p>
			)}
			<nav className="subnav" aria-label="Режим фарма">
				<a href="#farm" aria-current={m.id !== 'compare' ? 'page' : undefined}>
					Разломы и реликвии
				</a>
				<a href="#farm/compare" aria-current={m.id === 'compare' ? 'page' : undefined}>
					Сравнить доход
				</a>
			</nav>
			{m.id === 'compare' ? (
				<Compare m={m} />
			) : (
				<div className="columns farmPage">
					<div className="stack directory">
						<Fissures m={m} />
						<section className="panel">
							<Head icon={<Layers3 />} label="Реликвии из запаса" />
							<p className="help">
								Чтобы посмотреть шансы без действующего разлома, открой весь каталог.
							</p>
							<a className="textLink" href="#farm/-/">
								Все реликвии · {m.all.length}
								<ChevronRight size={16} />
							</a>
						</section>
					</div>
					{r ? (
						<Loot m={m} f={f} r={r} expired={expired} />
					) : (
						<p className="empty">
							{m.error || m.feed.issues.includes('catalog')
								? 'Каталог временно недоступен. Повторим запрос автоматически.'
								: m.catalog
									? 'Нет подходящих реликвий. Проверь запас или выбери другой разлом.'
									: 'Каталог загружается…'}
						</p>
					)}
				</div>
			)}
		</>
	);
}
