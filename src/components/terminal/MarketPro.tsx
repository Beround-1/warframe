import { useState, useMemo, useEffect } from 'react';
import { Activity, Wallet, ChartCandlestick, Bell, Orbit, Search, ExternalLink } from 'lucide-react';
import { MarketNav } from './Research';
import { date, route, type Model } from './model';
import { Watch } from './Atoms';
import { HOUR, DAY, period, summarize, type Item, type Series } from '../../utils/tenno';
import { itemPatchNotes } from '../../utils/analysis';
import { journal } from '../../utils/desk';
import { bundles } from '../../utils/workbench';
import { recentBoard } from '../../utils/daily';
import {
	advice,
	depthRows,
	urlPro,
	movers,
	readPro,
	portfolioKey,
	alertsKey,
	ruleTypes,
	dailyMark,
	eventEffect,
	type Depth,
	type Portfolio,
	type Rule,
} from '../../utils/pro';
import { addRule, proEvent, writePro, readLog, ruleId, useDepth } from './proMonitor';
import { fmt, signed, ProChart } from './ProChart';
import '../../styles/pro.css';
const tabs = ['Терминал', 'Возможности', 'Портфель', 'Сигналы', 'События'];
const icons = [ChartCandlestick, Activity, Wallet, Bell, Orbit];
const label = (i?: Item) => i?.ru || i?.name || 'Предмет';
const money = (n?: number) => (n == null ? '—' : fmt(n) + ' пл.');
const when = (t?: number) => (t ? date(t, true) : 'нет снимка');
const tint = (v?: number) => (v == null ? '' : v > 0 ? 'gain' : v < 0 ? 'loss' : '');
function Picker({ m, select, placeholder }: { m: Model; select: (s: string) => void; placeholder: string }) {
	const [q, type] = useState(''),
		[open, show] = useState(false);
	const list = useMemo(() => {
		const f = q.toLowerCase().trim().replaceAll('_', ' ').replaceAll('ё', 'е');
		return Object.entries(m.catalog?.items || {})
			.filter(
				([k, i]) =>
					i.slug === k &&
					[i.name, i.ru, k.replaceAll('_', ' ')].some((x) =>
						x?.toLowerCase().replaceAll('ё', 'е').includes(f)
					)
			)
			.sort(([a], [b]) => Number(!!m.apiClosed[b]) - Number(!!m.apiClosed[a]) || a.length - b.length)
			.slice(0, 24);
	}, [m.catalog, q, m.apiClosed]);
	function pick(s: string) {
		select(s);
		show(false);
		type('');
	}
	return (
		<div
			className="pickPro"
			onBlur={(e) => {
				if (!e.currentTarget.contains(e.relatedTarget)) show(false);
			}}
		>
			<Search />
			<input
				value={q}
				aria-label={placeholder}
				placeholder={placeholder}
				onFocus={() => show(true)}
				onChange={(e) => {
					type(e.target.value);
					show(true);
				}}
				onKeyDown={(e) => {
					if (e.key === 'Enter' && list[0]) pick(list[0][0]);
					if (e.key === 'Escape') show(false);
				}}
			/>
			{open && (
				<div>
					{list.map(([slug, i]) => (
						<button key={slug} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(slug)}>
							{label(i)}
							<small>
								{i.name}
								{i.rank != null ? ' · R' + i.rank : ''}
							</small>
						</button>
					))}
					{!list.length && <p>Ничего не найдено</p>}
				</div>
			)}
		</div>
	);
}
function Book({ d, now }: { d?: Depth; now: number }) {
	const [status, filter] = useState<'active' | 'ingame' | 'all'>('active'),
		[lot, unit] = useState(1);
	const lots = [...new Set(d?.levels.map((l) => l.lot))].sort((a, b) => a - b);
	const selected = lots.includes(lot) ? lot : lots[0] || 1;
	const { buys, sells, bid, ask } = depthRows(d, status, selected);
	const max = Math.max(1, ...buys.concat(sells).map((r) => r.count));
	const n = (rows: typeof buys) => rows.reduce((a, b) => a + b.count, 0);
	return (
		<section className="proPanel">
			<div className="proRow">
				<h3>Стакан</h3>
				<select
					aria-label="Статус игроков"
					value={status}
					onChange={(e) => filter(e.target.value as typeof status)}
				>
					<option value="active">Онлайн</option>
					<option value="ingame">В игре</option>
					<option value="all">Все статусы</option>
				</select>
				{lots.length > 1 && (
					<select aria-label="Размер лота" value={selected} onChange={(e) => unit(+e.target.value)}>
						{lots.map((l) => (
							<option key={l} value={l}>
								× {l}
							</option>
						))}
					</select>
				)}
			</div>
			<small className={d && now - d.at > 300000 ? 'loss' : ''}>
				{when(d?.at)} · лот ×{selected}
				{d && now - d.at > 300000 ? ' · устарел' : ''}
			</small>
			<div className="orderGrid">
				{[buys, sells].map((rows, i) => (
					<div key={i} className={i ? 'asks' : 'bids'}>
						<b>
							{i ? 'Продажа' : 'Покупка'} · {n(rows)}
						</b>
						{rows.slice(0, 12).map((l) => (
							<div
								key={l.price}
								title={l.ingame + ' в игре · ' + l.online + ' онлайн · ' + l.offline + ' офлайн'}
							>
								<i style={{ width: (100 * l.count) / max + '%' }} />
								<strong>{fmt(l.price)}</strong>
								<span>{l.count}</span>
							</div>
						))}
						{!rows.length && <p>Нет заявок</p>}
					</div>
				))}
			</div>
			<p>
				Спред　<b>{bid && ask ? money(ask - bid) + ' · ' + signed(100 * (ask / bid - 1)) + '%' : '—'}</b>
			</p>
			<small>
				Слева в каждом столбце цена, справа число ордеров. «Онлайн» включает игроков в игре. Пересечение цен
				не гарантирует сделку.
			</small>
		</section>
	);
}
function Events({ m, slug, series }: { m: Model; slug: string; series?: Series }) {
	const [manual, set] = useState('');
	const item = m.catalog!.items[slug],
		rows = series?.daily || [];
	const visits = m.visits.filter((v) => v.offers.some((o) => o.slug === slug || m.lookup(o.name) === slug));
	const notes = itemPatchNotes(item, m.feed.notes?.data, !!visits.length);
	const relics = m.catalog!.relics.filter((r) =>
		r.rewards.some((x) =>
			slug.endsWith('_prime_set') ? x.key.startsWith(slug.slice(0, -3)) : x.key === slug
		)
	);
	const vault = [
		{ at: Date.UTC(2026, 8, 23), ids: ['xaku', 'quassus', 'trumna'], version: '44-0-0' },
		{ at: Date.UTC(2026, 11, 9), ids: ['lavos', 'cedo', 'dual_zoren'], version: '45-0-0' },
	].filter((e) => e.ids.some((id) => slug.startsWith(id + '_prime_')));
	const events = [
		...vault.map((e) => ({
			at: e.at,
			name: 'Уход в Prime Vault',
			url: 'https://www.warframe.com/en/patch-notes/pc/' + e.version,
		})),
		...visits.map((v) => ({ at: v.start, name: 'Визит Баро', url: '/#baro' })),
		...(m.feed.notes?.data || []).map((n) => ({
			at: n.at,
			name:
				(n.topics.includes('Prime Vault') ? 'Prime Vault / Resurgence · ' : '') +
				'Патч ' +
				n.version +
				(notes.includes(n) ? ' · совпадение тем' : ''),
			url: n.url,
		})),
	]
		.filter((e) => e.at < m.now)
		.sort((a, b) => b.at - a.at);
	if (manual) events.unshift({ name: 'Prime Vault · выбранная дата', at: Date.parse(manual), url: '' });
	return (
		<section className="proPanel">
			<h3>Цена до и после события</h3>
			<p>
				Сравнение двух окон по 7 дней UTC. Событие может совпасть с движением цены, причинная связь не
				установлена.
			</p>
			{relics.length > 0 && (
				<p>
					Реликвии с предметом или деталями · {relics.length}. С известными местами добычи сейчас ·{' '}
					{relics.filter((x) => x.sources.length).length}. Отсутствие источника само по себе не подтверждает
					Vault.
				</p>
			)}
			<a href="https://www.warframe.com/en/shop/prime/resurgence" rel="noreferrer" target="_blank">
				Ротация Prime Resurgence ↗
			</a>
			　
			<label>
				Проверить дату Prime Vault　
				<input
					type="date"
					value={manual}
					onChange={(e) => set(e.target.value)}
					max={new Date().toISOString().slice(0, 10)}
				/>
			</label>
			{events.map((e) => {
				const r = eventEffect(
					rows.filter((p) => p.t + DAY <= m.now),
					e.at
				);
				return (
					<div className="proEntry" key={e.at + e.name}>
						<div>
							{e.url ? <a href={e.url}>{e.name} ↗</a> : e.name}
							<small>{when(e.at)}</small>
						</div>
						{r ? (
							<>
								<span>
									{money(r.a.price)} → {money(r.b.price)}
									<small>
										Объём {r.a.volume} → {r.b.volume} · дней {r.a.n} / {r.b.n}
									</small>
								</span>
								<b className={tint(r.change)}>{signed(r.change)}%</b>
							</>
						) : (
							<small>Недостаточно наблюдений</small>
						)}
					</div>
				);
			})}
			{!events.length && <p>Нет событий в архиве.</p>}
		</section>
	);
}
function Signals({
	slug,
	rules,
	portfolio,
	items,
}: {
	slug: string;
	rules: Rule[];
	portfolio: Portfolio;
	items: Record<string, Item>;
}) {
	const [kind, choose] = useState<Rule['kind']>('below'),
		[limit, set] = useState(''),
		[msg, say] = useState(''),
		[logs, log] = useState(readLog);
	const [desktop, enable] = useState(
		() =>
			localStorage.getItem('tenno-market-desktop') === '1' &&
			'Notification' in window &&
			Notification.permission === 'granted'
	);
	useEffect(() => {
		function refresh() {
			log(readLog());
		}
		window.addEventListener('tenno:signals', refresh);
		return () => window.removeEventListener('tenno:signals', refresh);
	}, []);
	return (
		<section className="proPanel">
			<h3>Ценовые сигналы</h3>
			<p>
				Условия проверяются примерно раз в 2 минуты при открытом терминале Tenno OS или Орбитере. Цены берутся
				из онлайн-заявок за одну единицу, проценты роста и падения — из закрытых ордеров за два соседних
				периода по 24 ч.
			</p>
			<form
				className="proRow"
				onSubmit={(e) => {
					e.preventDefault();
					if (kind === 'profit' && !portfolio[slug]?.cost)
						return say('Добавь предмет с ненулевой себестоимостью в портфель.');
					if (addRule({ slug, kind, limit: +limit })) {
						set('');
						say('Сигнал добавлен.');
					} else say('Проверь порог, дубликаты и лимит в 16 правил.');
				}}
			>
				<select aria-label="Условие" value={kind} onChange={(e) => choose(e.target.value as Rule['kind'])}>
					{Object.entries(ruleTypes).map(([k, v]) => (
						<option key={k} value={k}>
							{v}
						</option>
					))}
				</select>
				<input
					type="number"
					aria-label="Порог"
					placeholder="Порог"
					min=".01"
					step=".01"
					required
					value={limit}
					onChange={(e) => set(e.target.value)}
				/>
				<button className="proActive">Добавить сигнал</button>
				<button
					type="button"
					onClick={async () => {
						if (
							!desktop &&
							(!('Notification' in window) || (await Notification.requestPermission()) !== 'granted')
						)
							return say('Нет разрешения браузера. Сигналы останутся на сайте.');
						localStorage.setItem('tenno-market-desktop', desktop ? '0' : '1');
						enable(!desktop);
					}}
				>
					{desktop ? 'Отключить уведомления' : 'Разрешить уведомления'}
				</button>
			</form>
			<p role="status">{msg}</p>
			{rules.map((r) => (
				<div key={ruleId(r)} className="proEntry">
					<a href={urlPro(r.slug)}>{label(items[r.slug])}</a>
					<b>
						{ruleTypes[r.kind]} {r.limit}
					</b>
					<button
						onClick={() =>
							writePro(
								alertsKey,
								rules.filter((x) => ruleId(x) !== ruleId(r))
							)
						}
					>
						Удалить
					</button>
				</div>
			))}
			<h3>Журнал на устройстве</h3>
			{logs.length ? (
				logs.map((s, i) => <p key={i}>{s}</p>)
			) : (
				<p>Пока нет срабатываний. При нехватке свежих данных сигнал пропускается.</p>
			)}
		</section>
	);
}
function Holdings({
	m,
	slug,
	portfolio,
	series,
	at,
}: {
	m: Model;
	slug: string;
	portfolio: Portfolio;
	series?: Series;
	at: number;
}) {
	const held = portfolio[slug];
	const [qty, amount] = useState(String(held?.qty ?? 1)),
		[cost, basis] = useState(String(held?.cost ?? 0));
	const items = m.catalog!.items;
	const rows = Object.entries(portfolio).map(([k, h]) => {
		const src = k === slug ? { data: series, at } : m.apiClosed[k];
		const { price, prev } = dailyMark(src && m.now - src.at <= 4 * HOUR ? src.data : undefined, m.now);
		return { k, h, price, prev };
	});
	const priced = rows.filter((r) => r.price != null),
		paired = priced.filter((r) => r.prev != null);
	const total = priced.reduce((s, r) => s + r.price! * r.h.qty, 0);
	const gain = priced.reduce((s, r) => s + (r.price! - r.h.cost) * r.h.qty, 0);
	const before = paired.reduce((s, r) => s + r.prev! * r.h.qty, 0),
		current = paired.reduce((s, r) => s + r.price! * r.h.qty, 0);
	const deals = journal(m.person.deals, 30, m.now);
	return (
		<section className="proPanel">
			<div className="proNumbers">
				<div>
					Оценка позиций<strong>{money(priced.length ? total : undefined)}</strong>
				</div>
				<div>
					Сутки · {paired.length} поз.
					<strong>{before ? signed((current / before - 1) * 100) + '%' : '—'}</strong>
				</div>
				<div>
					К себестоимости<strong className={tint(gain)}>{priced.length ? signed(gain) + ' пл.' : '—'}</strong>
				</div>
				<div>
					Продажи за 30 д<strong>{money(deals.sell)}</strong>
				</div>
			</div>
			<p>
				Цены за 24 ч по закрытым ордерам · оценено {priced.length} из {rows.length}. Динамика только по
				сопоставимым позициям при текущем количестве. Продажи из <a href="#desk">«Моего плана»</a> · покупки{' '}
				{money(deals.buy)} · баланс {signed(deals.net)} пл.
			</p>
			<form
				className="proRow"
				onSubmit={(e) => {
					e.preventDefault();
					writePro(portfolioKey, { ...portfolio, [slug]: { qty: +qty, cost: +cost } });
				}}
			>
				<b>{label(items[slug])}</b>
				<label>
					Количество
					<input
						type="number"
						min="1"
						max="1000000"
						step="1"
						required
						value={qty}
						onChange={(e) => amount(e.target.value)}
					/>
				</label>
				<label>
					Затраты за шт., пл.
					<input
						type="number"
						min="0"
						max="1000000"
						step=".01"
						required
						value={cost}
						onChange={(e) => basis(e.target.value)}
					/>
				</label>
				<button className="proActive">{held ? 'Сохранить позицию' : 'Добавить в портфель'}</button>
			</form>
			{rows.map(({ k, h, price }) => (
				<div key={k} className="proEntry">
					<a href={urlPro(k)}>
						{label(items[k])}
						<small>
							{h.qty} шт. · затраты {money(h.cost * h.qty)}
						</small>
					</a>
					<strong>
						{money(price && price * h.qty)}
						<small>
							{price ? 'К затратам ' + signed((price - h.cost) * h.qty) + ' пл.' : 'Нет свежей оценки'}
						</small>
					</strong>
					<button
						onClick={() => {
							if (confirm('Убрать позицию из портфеля?')) {
								const next = { ...portfolio };
								delete next[k];
								writePro(portfolioKey, next);
							}
						}}
					>
						Убрать
					</button>
				</div>
			))}
			<p>
				Учитываются вручную внесённые позиции. Портфель и правила входят в{' '}
				<a href="/profile/#cloud">облачную копию</a>.
			</p>
		</section>
	);
}
function Opportunities({ m, select }: { m: Model; select: (s: string) => void }) {
	const [tab, go] = useState(0);
	const all = useMemo(
		() => movers({ ...m.feed, market: { closed: m.apiClosed, books: m.books } }, m.now),
		[m.apiClosed, m.books, Math.floor(m.now / 60000)]
	);
	const rows = all
		.filter((r) =>
			tab === 2
				? r.spread != null && r.spread > 0 && r.book!.buyers >= 2 && r.volume >= 10
				: r.change != null && (tab === 0 ? r.change < 0 : r.change > 0)
		)
		.sort((a, b) =>
			tab === 2 ? b.spread! - a.spread! : tab === 1 ? b.change! - a.change! : a.change! - b.change!
		);
	const sets = bundles(m.board, m.catalog)
		.filter((x) => x.diff != null)
		.sort((a, b) => a.diff! - b.diff!);
	const top = m.routes.find((r) => r.ready && r.best);
	return (
		<>
			{top && (
				<section className="proPanel">
					<small>VEX　/　МАРШРУТ ПО НАСТРОЙКАМ ФАРМА</small>
					<h3>
						{top.f.mission} · {top.f.node} · {top.best?.r.id}
					</h3>
					<p>
						Ожидаемая ценность наград {fmt(top.rate)} пл./ч · в запасе {m.person.stock[top.best!.r.id] || 0} ·{' '}
						{m.daily
							? 'дневные заявки'
							: m.reference
								? 'есть резервные оценки'
								: 'статистика закрытых ордеров'}
						. Скорость продажи не учтена.
					</p>
					<a href={route(top.f, top.best?.r)}>К разлому ↗</a>
				</section>
			)}
			<section className="proPanel">
				<div className="proRow">
					{['Подешевели', 'Выросли', 'Перепродажа', 'Комплекты'].map((v, i) => (
						<button key={v} aria-pressed={i === tab} onClick={() => go(i)}>
							{v}
						</button>
					))}
				</div>
				{tab === 3 ? (
					<>
						<p>
							Продажа комплекта по лучшей цене продавца минус покупка четырёх деталей по отдельности. Это
							возможная разница, не готовая сделка. Дневной снимок · {when(m.board?.dates.at(-1))}
						</p>
						{!recentBoard(m.board, m.now) ? (
							<p>Дневной снимок устарел или недоступен.</p>
						) : sets.length ? (
							sets.map((x) => (
								<div className="proEntry" key={x.slug}>
									<button onClick={() => select(x.slug)}>{x.f.name}</button>
									<div>
										Детали {money(x.total)} · набор {money(x.price)}
										<small>{x.parts.map((y) => fmt(y.price)).join(' + ')}</small>
									</div>
									<strong className={tint(-x.diff!)}>{signed(-x.diff!)} пл.</strong>
								</div>
							))
						) : (
							<p>Нет полных комплектов с сопоставимыми ценами.</p>
						)}
					</>
				) : (
					<>
						<p>
							{tab === 2
								? 'Разница между выставленными ценами продавца и покупателя. Для её получения нужно дождаться обеих сторон. Только единичные лоты с двумя покупателями и объёмом от 10.'
								: 'Изменение средневзвешенной цены за два соседних периода по 24 часа. Слабые выборки исключены.'}
						</p>
						{rows.slice(0, 40).map((r) => (
							<div className="proEntry" key={r.slug}>
								<button onClick={() => select(r.slug)}>{label(r.item)}</button>
								<div>
									{tab === 2 ? money(r.book?.bid) + ' → ' + money(r.book?.ask) : money(r.price)}
									<small>
										Объём {r.volume} · {tab === 2 ? when(r.book?.t) : r.item.name}
									</small>
								</div>
								<strong className={tint(tab === 2 ? r.spread : r.change)}>
									{tab === 2 ? money(r.spread) : signed(r.change) + '%'}
								</strong>
							</div>
						))}
						{!rows.length && <p>Подходящих свежих наблюдений пока нет.</p>}
					</>
				)}
			</section>
		</>
	);
}
export default function MarketPro({ m }: { m: Model }) {
	const items = m.catalog!.items;
	const slug = m.key && items[m.key]?.slug === m.key ? m.key : 'volt_prime_set',
		item = items[slug];
	const [tab, go] = useState(0),
		[compare, set] = useState<string[]>([]);
	const [local, update] = useState(readPro);
	useEffect(() => {
		function sync() {
			update(readPro());
		}
		window.addEventListener(proEvent, sync);
		window.addEventListener('storage', sync);
		return () => {
			window.removeEventListener(proEvent, sync);
			window.removeEventListener('storage', sync);
		};
	}, []);
	const info = useDepth(slug),
		a = useDepth(compare[0] || ''),
		b = useDepth(compare[1] || '');
	const others = compare.map((k, i) => ({
		name: items[k]?.name || k,
		series: (i ? b : a).d?.history?.data || m.apiClosed[k]?.data,
	}));
	const history = info.d?.history || m.apiClosed[slug],
		series = history?.data,
		at = history?.at || 0;
	const depth = info.d?.depth;
	const stat = series && summarize(period(series, 1, m.now));
	const { change } = dailyMark(series, m.now);
	const { bid, ask } = depthRows(depth, 'active', 1);
	const select = (s: string) => {
		set(compare.filter((x) => x !== s));
		location.hash = urlPro(s);
	};
	if (!item) return <p>Каталог загружается…</p>;
	return (
		<>
			<MarketNav id="pro" />
			<section className="marketPro">
				<div className="proRow proBrand">
					<div>
						<small>WARFRAME.MARKET　 /　 PC + CROSSPLAY</small>
						<h1>
							Tenno Market <em>Pro</em>
						</h1>
					</div>
					<Picker m={m} select={select} placeholder="Найти предмет · RU / EN" />
				</div>
				<div className="proRow">
					<Watch m={m} slug={slug} />
					<h2>
						{label(item)} {item.rank != null ? '· R' + item.rank : ''}
					</h2>
					<span>
						{item.name} {item.subtype || ''}
					</span>
					<a
						className="proExt"
						target="_blank"
						rel="noreferrer"
						href={'https://warframe.market/items/' + slug}
					>
						Warframe Market <ExternalLink size={15} />
					</a>
				</div>
				<div className="proNumbers">
					<div>
						Средняя за 24 ч<strong>{money(stat?.price)}</strong>
					</div>
					<div>
						Изменение<strong className={tint(change)}>{change == null ? '—' : signed(change) + '%'}</strong>
					</div>
					<div>
						Объём за 24 ч<strong>{fmt(stat?.volume)}</strong>
					</div>
					<div>
						Покупка / продажа · ×1
						<strong>
							{fmt(bid)} / {fmt(ask)}
						</strong>
					</div>
				</div>
				<div className="proRow proTabs">
					{tabs.map((t, i) => {
						const Icon = icons[i];
						return (
							<button key={t} aria-pressed={tab === i} onClick={() => go(i)}>
								<Icon size={16} />
								{t}
							</button>
						);
					})}
				</div>
				{info.error && <p className="loss">Новый снимок недоступен. Повтор через минуту.</p>}
				{!info.d && !info.error && <p>Запрашиваю стакан и свечи…</p>}
				{info.d?.retry && <p>Пауза Warframe Market до {when(info.d.retry)}</p>}
				<small className={m.now - at > 4 * HOUR ? 'loss' : ''}>
					Закрытые ордера · {when(at)} {m.now - at > 4 * HOUR ? ' · нет свежей статистики' : ''}　/　Заявки ·{' '}
					{when(depth?.at)} {depth && m.now - depth.at > 300000 ? ' · устарели' : ''}
				</small>
				{tab === 0 && (
					<>
						<div className="proGrid">
							<section className="proPanel">
								<div className="proRow">
									<h3>Цена и объём</h3>
									{compare.length < 2 && (
										<Picker
											m={m}
											placeholder="＋ Сравнить предмет"
											select={(k) => {
												if (k !== slug && !compare.includes(k)) set([...compare, k]);
											}}
										/>
									)}
									{compare.map((k) => (
										<button key={k} onClick={() => set(compare.filter((x) => x !== k))}>
											{items[k].name} ×
										</button>
									))}
								</div>
								<ProChart key={slug} series={series} others={others} now={m.now} />
							</section>
							<Book key={slug} d={depth} now={m.now} />
						</div>
						<section className="proPanel proVex">
							<small>VEX　/　РАЗБОР РЫНКА</small>
							<p>{advice(item, series, at, depth, m.now, local.portfolio[slug])}</p>
							<div className="proRow">
								<button onClick={() => go(3)}>Следить за ценой</button>
								<button onClick={() => go(2)}>Моя позиция</button>
								<a href={'#market/' + slug}>Карточка предмета ↗</a>
							</div>
						</section>
					</>
				)}
				{tab === 1 && (
					<Opportunities
						m={m}
						select={(k) => {
							select(k);
							go(0);
						}}
					/>
				)}
				{tab === 2 && (
					<Holdings key={slug} m={m} slug={slug} portfolio={local.portfolio} series={series} at={at} />
				)}
				{tab === 3 && <Signals slug={slug} items={items} portfolio={local.portfolio} rules={local.rules} />}
				{tab === 4 && <Events key={slug} m={m} slug={slug} series={series} />}
			</section>
		</>
	);
}
