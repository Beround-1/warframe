import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
	ArrowLeft,
	ArrowUpRight,
	Bookmark,
	Camera,
	ChevronLeft,
	ChevronRight,
	ChevronsUp,
	Compass,
	Eye,
	Heart,
	Layers,
	Menu,
	Orbit,
	Palette,
	Rotate3D,
	RotateCcw,
	ScanFace,
	Search,
	Settings2,
	Shield,
	ShieldCheck,
	Star,
	Sun,
	Swords,
	X,
	Zap,
} from 'lucide-react';
import { Emblem } from './terminal/Atoms';
import {
	mountArsenalStage,
	FASHION_PRESETS,
	FRAME_DEFAULT_PALETTES,
	FALLBACK_SCULPT_PALETTE,
	type ArsenalCameraView,
	type ArsenalStageHandle,
} from './ArsenalStage3D';
import { channels, newLook, packLook, unpackLook, type Look } from '../utils/studio';
import { metrics, cetusCycleAt, type Feed } from '../utils/tenno';
import { withBase } from '../utils/url';

type Stats = {
	health?: number;
	shields?: number;
	armor?: number;
	energy?: number;
	speed?: number;
	polarity: string;
	aura: string;
};
type Frame = {
	id: string;
	primeId?: string;
	slug: string;
	name: string;
	ru: string;
	fullPbr: boolean;
	base: Stats;
	prime: Stats | null;
	role?: string;
	origin?: string;
	element?: string;
	wiki: string;
	passive?: { name: string; summary: string };
	abilities: { name: string; cost?: string; summary?: string }[];
};
const portrait = (id: string) => withBase('/portraits/' + id + '.webp');
const normalize = (s: string) => s.toLowerCase().replaceAll('ё', 'е').trim();
const original = (slug: string) => FRAME_DEFAULT_PALETTES[slug] ?? FALLBACK_SCULPT_PALETTE;
const initial = (slug: string) => newLook(slug, FASHION_PRESETS[1]);
const storage = 'tenno-arsenal-stars';
function favorites(): string[] {
	try {
		const a = JSON.parse(localStorage.getItem(storage) ?? '[]');
		return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : [];
	} catch {
		return [];
	}
}
const mods = ['Живучесть', 'Перенаправление', 'Стальное волокно', 'Поток', 'Усиление', 'Обтекаемость'];
const fields = [
	['health', 'Здоровье', Heart, '#fb888c', 750],
	['shields', 'Щиты', Shield, '#73ceff', 750],
	['armor', 'Броня', ShieldCheck, '#f6cd85', 600],
	['energy', 'Энергия', Zap, '#b6a2ff', 350],
	['speed', 'Спринт', ChevronsUp, '#73ecd9', 1.5],
] as const;
function Profile({ frame: f, star, toggle }: { frame: Frame; star: boolean; toggle: () => void }) {
	const [variant, set] = useState(false),
		[tab, open] = useState('Профиль'),
		[active, apply] = useState<number[]>([]);
	const [feed, update] = useState<Feed>();
	useEffect(() => {
		const ctrl = new AbortController();
		const refresh = () =>
			fetch(withBase('/api/tenno'), { signal: ctrl.signal })
				.then((r) => (r.ok ? r.json() : undefined))
				.then(update)
				.catch(() => {});
		void refresh();
		const timer = setInterval(refresh, 300000);
		return () => {
			clearInterval(timer);
			ctrl.abort();
		};
	}, []);
	const prime = variant && f.prime;
	const s = prime || f.base;
	const slug = f.slug.replaceAll('-', '_');
	const item = slug + '_prime_set';
	const series = feed?.market?.closed[item];
	const price = series && metrics(series, 7, Date.now());
	const cycle = cetusCycleAt(feed?.world?.data.cetus, Date.now());
	const dossier = withBase('/warframes/' + f.slug + '/');
	const build = withBase('/#builds/frames/' + (prime ? f.primeId : f.id));
	const mult = (i: number) => (active.includes(i) ? 2 : 1);
	const ehp =
		s.health != null && s.armor != null && s.shields != null
			? Math.round(s.health * mult(0) * (1 + (s.armor * mult(2)) / 300) + s.shields * mult(1) * 2)
			: null;
	return (
		<aside className="armInfo">
			<div className="armBetween">
				<span className="armRank">
					<Layers /> Варфрейм
				</span>
				<button title={star ? 'Убрать из избранного' : 'В избранное'} aria-pressed={star} onClick={toggle}>
					<Star fill={star ? 'currentColor' : 'none'} />
				</button>
			</div>
			<h1>{f.name}</h1>
			<div className="armSub">
				{f.ru}
				{f.role ? ' · ' + f.role : ''}
			</div>
			{f.prime && (
				<div className="armVariant" aria-label="Вариант характеристик">
					<button aria-pressed={!prime} onClick={() => set(false)}>
						Базовый
					</button>
					<button aria-pressed={!!prime} onClick={() => set(true)}>
						◇ Prime
					</button>
				</div>
			)}
			{prime && <p className="armNote">Сравнение с базой · модель TennoGen</p>}
			<div className="armTabs">
				{['Профиль', 'Навыки', 'Моды', 'Добыча'].map((t) => (
					<button key={t} aria-pressed={tab === t} onClick={() => open(t)}>
						{t}
					</button>
				))}
			</div>
			{tab === 'Профиль' && (
				<>
					<div className="armStats">
						{fields.map(([key, label, Icon, tone, max]) => {
							const v = s[key],
								base = f.base[key];
							const delta = v != null && base != null ? +(v - base).toFixed(2) : 0;
							return (
								<div key={key} style={{ '--tone': tone } as CSSProperties}>
									<Icon />
									{label}
									<i>
										<i style={{ width: Math.min(100, ((v ?? 0) / max) * 100) + '%' }} />
									</i>
									<b>
										{v ?? '—'}
										{!!delta && (
											<small>
												{delta > 0 ? '+' : ''}
												{delta}
											</small>
										)}
									</b>
								</div>
							);
						})}
					</div>
					<div className="armFact">
						<span>Аура</span>
						<b>{s.aura}</b>
					</div>
					<div className="armFact">
						<span>Полярности</span>
						<b>{s.polarity}</b>
					</div>
					{f.passive && (
						<div className="armPassive">
							<Swords />
							<div>
								<strong>{f.passive.name}</strong>
								<small>Пассивная способность</small>
							</div>
						</div>
					)}
				</>
			)}
			{tab === 'Навыки' && (
				<div className="armSkills">
					{f.element && <strong>Стихия · {f.element}</strong>}
					{f.passive && <p>{f.passive.summary}</p>}
					{f.abilities.map((a, i) => (
						<div key={i}>
							<b>
								{i + 1}　{a.name}
							</b>{' '}
							{a.cost && <small>{a.cost}</small>}
							{a.summary && <p>{a.summary}</p>}
						</div>
					))}
					<a href={f.wiki} target="_blank" rel="noreferrer">
						Подробнее в Wiki ↗
					</a>
				</div>
			)}
			{tab === 'Моды' && (
				<div className="armSkills">
					{mods.map((mod, i) => (
						<label key={mod}>
							<input
								type="checkbox"
								checked={active.includes(i)}
								onChange={() => apply(active.includes(i) ? active.filter((k) => k !== i) : [...active, i])}
							/>
							{mod}
							<small>+{i < 4 ? 100 : 30}%</small>
						</label>
					))}
					<p>
						Здоровье / щиты　{(s.health ?? 0) * mult(0)} / {(s.shields ?? 0) * mult(1)}
						<br />
						Эффективное здоровье ≈ {ehp ?? '—'}
						<br />
						Сила / эффективность　{active.includes(4) ? 130 : 100}% / {active.includes(5) ? 130 : 100}%<br />
						Энергия　{(s.energy ?? 0) * mult(3)} · расход {active.includes(5) ? 70 : 100} из 100
					</p>
					<button onClick={() => apply([])}>Сбросить моды</button>
				</div>
			)}
			{tab === 'Добыча' && (
				<div className="armSkills">
					<p>{!prime && f.origin ? f.origin : 'Проверь источники чертежей в Wiki.'}</p>
					<a href={f.wiki} target="_blank" rel="noreferrer">
						Wiki · {f.name} ↗
					</a>
					{f.slug === 'excalibur' ? (
						<p>Excalibur Prime · эксклюзив Founders</p>
					) : (
						f.prime && (
							<a href={withBase('/#market/' + item)}>
								Prime ·{' '}
								{price?.usable && !price.stale
									? '≈ ' + Math.round(price.price) + ' пл. за комплект · 7 дн.'
									: 'Проверить рынок'}{' '}
								↗
							</a>
						)
					)}
					<a href={withBase('/star-chart/')}>
						Звёздная карта {cycle ? '· Цетус, ' + (cycle.isDay ? 'день' : 'ночь') : ''} ↗
					</a>
					<a href={withBase('/worlds/planet-rotations/')}>Циклы миров ↗</a>
				</div>
			)}
			<div className="armActions">
				<a className="armGold" href={dossier}>
					Открыть досье <ArrowUpRight />
				</a>
				<a href={build}>
					<Layers /> Собрать билд
				</a>
			</div>
		</aside>
	);
}

function Viewer({
	look,
	spin,
	view,
	reset,
}: {
	reset: number;
	look: Look;
	spin: boolean;
	view: ArsenalCameraView;
}) {
	const ref = useRef<HTMLDivElement>(null),
		handle = useRef<ArsenalStageHandle | null>(null),
		id = useRef(look.frame);
	const [status, say] = useState('Загрузка модели…');
	useEffect(() => {
		const api = mountArsenalStage({
			host: ref.current!,
			initialFrame: id.current,
			baseUrl: import.meta.env.BASE_URL,
			studio: true,
			onFrameLoaded: () => say(''),
			onError: () => say('Не удалось загрузить 3D'),
			onFallback: () => say('Для 3D нужен WebGL 2'),
		});
		handle.current = api;
		return () => {
			api?.dispose();
			handle.current = null;
		};
	}, []);
	useEffect(() => {
		const api = handle.current;
		if (!api) return;
		if (id.current !== look.frame) {
			id.current = look.frame;
			say('Загрузка модели…');
			api.setFrame(id.current);
		}
		api.setColors(look.colors);
		api.style({ ...look, pedestal: false, fx: 'none' });
		api.setAttachment('blade', look.blade);
		api.setAttachment('syandana', look.syandana);
	}, [look]);
	useEffect(() => handle.current?.setAutoSpin(spin), [spin]);
	useEffect(() => handle.current?.setCameraView(view), [view, look.frame, reset]);
	return (
		<>
			<div
				className="armCanvas"
				ref={ref}
				aria-label="3D-модель. Перетащи для вращения, прокрути для приближения."
			/>
			{status && (
				<div className="armLoading" role="status">
					<img src={portrait(look.frame)} alt="" />
					{status}
				</div>
			)}
		</>
	);
}

export default function Arsenal({ roster }: { roster: Frame[] }) {
	const ids = roster.map((f) => f.slug);
	const [look, dress] = useState(() => {
		const q = new URLSearchParams(location.search).get('frame') || '';
		return unpackLook(location.hash, ids) ?? initial(ids.includes(q) ? q : ids[0]);
	});
	const [stars, save] = useState(favorites),
		[query, type] = useState(''),
		[filter, show] = useState('Все');
	const [reset, recenter] = useState(0);
	const [view, angle] = useState<ArsenalCameraView>('full'),
		[spin, rotate] = useState(false),
		[paint, color] = useState(false),
		[menu, expand] = useState(false);
	const catalog = useRef<HTMLDialogElement>(null);
	const [mobile, screen] = useState(matchMedia('(max-width: 960px)').matches);
	const f = roster[ids.indexOf(look.frame)];
	useEffect(() => {
		const selected = document.querySelector<HTMLElement>('.armCard[aria-pressed=true]');
		if (selected && !mobile) selected.scrollIntoView({ block: 'nearest' });
	}, [f.slug, mobile, filter, query]);
	useEffect(() => {
		const dismiss = (e: PointerEvent) => {
			if (!(e.target as Element).closest('.arm header')) expand(false);
		};
		document.addEventListener('pointerdown', dismiss);
		return () => document.removeEventListener('pointerdown', dismiss);
	}, []);
	const list = roster.filter(
		(x) =>
			(filter === 'Все' ||
				(filter === 'Prime'
					? x.prime
					: filter === 'PBR'
						? x.fullPbr
						: filter === 'Tint'
							? !x.fullPbr
							: stars.includes(x.slug))) &&
			normalize(x.name + ' ' + x.ru).includes(normalize(query))
	);
	const studio = withBase('/studio/?frame=' + f.slug) + packLook(look);
	const star = stars.includes(f.slug);
	function toggle() {
		const next = star ? stars.filter((x) => x !== f.slug) : [...stars, f.slug];
		save(next);
		try {
			localStorage.setItem(storage, JSON.stringify(next));
		} catch {}
	}
	function choose(slug: string) {
		if (slug !== look.frame) {
			dress(initial(slug));
			angle('full');
		}
		catalog.current?.close();
	}
	function cycle(dir: number) {
		const pool = list.length ? list : roster;
		const i = pool.indexOf(f);
		choose(pool[i < 0 ? 0 : (i + dir + pool.length) % pool.length].slug);
	}
	useEffect(() => {
		const mq = matchMedia('(max-width: 960px)');
		const sync = () => screen(mq.matches);
		mq.addEventListener('change', sync);
		return () => mq.removeEventListener('change', sync);
	}, []);
	useEffect(() => {
		const url = new URL(location.href);
		url.searchParams.set('frame', look.frame);
		url.hash = JSON.stringify(initial(look.frame)) === JSON.stringify(look) ? '' : packLook(look);
		history.replaceState(history.state, '', url);
		document.title = f.name + ' · Арсенал — Tenno OS';
	}, [look]);
	useEffect(() => {
		function press(e: KeyboardEvent) {
			if (
				e.altKey ||
				e.metaKey ||
				e.ctrlKey ||
				(e.target as Element)?.closest('input,textarea,select,[contenteditable],.vexRoot') ||
				document.querySelector(
					'.vexPanel, #wf-hud-backdrop:not([hidden]), #liset-modal:not([hidden]),dialog[open]'
				)
			)
				return;
			if (e.key === 'Escape') {
				color(false);
				expand(false);
			}
			if (e.key === 'ArrowLeft') cycle(-1);
			if (e.key === 'ArrowRight') cycle(1);
			if (['1', '2', '3'].includes(e.key)) choose(ids[+e.key - 1]);
			if (e.code === 'KeyT' || e.code === 'KeyS')
				window.dispatchEvent(new CustomEvent(e.code === 'KeyT' ? 'wf:open-tasks' : 'wf:open-settings'));
			if (e.code === 'KeyM') document.querySelector<HTMLButtonElement>('[data-toggle-surface-mode]')?.click();
			if (e.key === 'Enter' && e.target === document.body)
				location.assign(withBase('/warframes/' + f.slug + '/'));
		}
		window.addEventListener('keydown', press);
		return () => window.removeEventListener('keydown', press);
	});
	const cards = (
		<>
			<div className="armBetween">
				<h2>
					Варфреймы <small>{list.length}</small>
				</h2>
				{mobile && (
					<button aria-label="Закрыть каталог" onClick={() => catalog.current?.close()}>
						<X />
					</button>
				)}
			</div>
			<label className="armSearch">
				<Search />
				<input
					type="search"
					aria-label="Поиск варфрейма"
					value={query}
					placeholder="Имя варфрейма"
					onChange={(e) => type(e.target.value)}
				/>
			</label>
			<div className="armFilters">
				{['Все', 'Prime', 'PBR', 'Tint', 'Избранное'].map((t) => (
					<button key={t} title={t} aria-label={t} aria-pressed={filter === t} onClick={() => show(t)}>
						{t === 'Избранное' ? <Star /> : t}
					</button>
				))}
			</div>
			<div className="armList">
				{list.map((x) => (
					<button
						className="armCard"
						aria-pressed={f === x}
						key={x.slug}
						onClick={() => choose(x.slug)}
						title={x.ru}
					>
						<img width="96" height="96" src={portrait(x.slug)} alt="" />
						{stars.includes(x.slug) && <Star fill="currentColor" />}
						<span>{x.name}</span>
					</button>
				))}
			</div>
			{!list.length && (
				<p>
					{filter === 'Избранное' && !stars.length
						? 'Нажми звезду возле имени, чтобы добавить варфрейма.'
						: 'Ничего не найдено.'}{' '}
					<button
						onClick={() => {
							show('Все');
							type('');
						}}
					>
						Показать всех
					</button>
				</p>
			)}
		</>
	);
	return (
		<main className="arm" style={{ '--room': 'url(' + withBase('/atelier.webp') + ')' } as CSSProperties}>
			<header>
				<a href={withBase('/#orbiter')} title="Вернуться в Орбитер">
					<ArrowLeft />
					<Emblem /> Орбитер
				</a>
				<span>Арсенал</span>
				<nav className={menu ? 'armMenu' : ''} onClick={() => expand(false)}>
					<a href={withBase('/star-chart/')}>
						<Compass /> Карта
					</a>
					<button onClick={() => document.querySelector<HTMLButtonElement>('[data-open-liset]')?.click()}>
						<Orbit /> Ангар
					</button>
					<button data-open-tenno-tasks>
						<Bookmark /> Задачи
					</button>
					<button data-open-hud-settings title="Настройки" aria-label="Настройки">
						<Settings2 />
					</button>
					<button data-toggle-surface-mode title="Тема терминала" aria-label="Тема терминала">
						<Sun />
					</button>
					{menu && (
						<>
							<a href={withBase('/#builds/pilots')}>Пилоты</a>
							<a href={withBase('/wiki/')}>Кодекс</a>
							<a href={withBase('/glyphs/')}>Глифы</a>
							<a href={withBase('/#baro')}>Баро</a>
							<a href={withBase('/#today')}>Терминал</a>
						</>
					)}
				</nav>
				<button aria-label="Меню" aria-expanded={menu} onClick={() => expand(!menu)}>
					{menu ? <X /> : <Menu />}
				</button>
			</header>
			<div className="armBody">
				{mobile ? (
					<dialog className="armCatalog" ref={catalog}>
						{cards}
					</dialog>
				) : (
					<aside className="armCatalog">{cards}</aside>
				)}
				<section className="armBay">
					<div className="armPlatform" />
					<Viewer reset={reset} look={look} view={view} spin={spin} />
					<div className="armSwitch">
						<button title="Предыдущий варфрейм" onClick={() => cycle(-1)}>
							<ChevronLeft />
						</button>
						{mobile ? (
							<button
								onClick={() => {
									catalog.current?.showModal();
									catalog.current
										?.querySelector<HTMLElement>('.armCard[aria-pressed=true]')
										?.scrollIntoView({ block: 'nearest' });
								}}
							>
								<Layers /> {f.name} · Выбрать
							</button>
						) : (
							<span>
								{String(ids.indexOf(f.slug) + 1).padStart(2, '0')} / {ids.length}
							</span>
						)}
						<button title="Следующий варфрейм" onClick={() => cycle(1)}>
							<ChevronRight />
						</button>
					</div>
					<div className="armTools">
						<button aria-pressed={spin} title="Автовращение" onClick={() => rotate(!spin)}>
							<Rotate3D />
						</button>
						<button
							aria-pressed={view === 'head'}
							title="Портрет"
							onClick={() => angle(view === 'head' ? 'full' : 'head')}
						>
							<ScanFace />
						</button>
						<button
							aria-pressed={view === 'back'}
							title="Со спины"
							onClick={() => angle(view === 'back' ? 'full' : 'back')}
						>
							<Eye />
						</button>
						<button
							title="Сброс камеры"
							onClick={() => {
								angle('full');
								rotate(false);
								recenter((x) => x + 1);
							}}
						>
							<RotateCcw />
						</button>
					</div>
					{paint && (
						<div className="armPaint">
							<div className="armBetween">
								<h2>Палитра</h2>
								<button onClick={() => color(false)} aria-label="Закрыть палитру">
									<X />
								</button>
							</div>
							<div>
								{FASHION_PRESETS.map((p) => (
									<button
										key={p.id}
										onClick={() => dress({ ...look, colors: p.id === 'original' ? original(f.slug) : p })}
									>
										{p.label}
									</button>
								))}
							</div>
							<div>
								{(Object.keys(channels) as (keyof typeof channels)[]).map((k) => (
									<label key={k} title={channels[k]}>
										<input
											type="color"
											aria-label={channels[k]}
											value={look.colors[k]}
											onChange={(e) =>
												dress({ ...look, colors: { ...look.colors, [k]: e.target.value, tintStrength: 1 } })
											}
										/>
									</label>
								))}
							</div>
							<div>
								{(['syandana', 'blade'] as const).map((k) => (
									<button key={k} aria-pressed={look[k]} onClick={() => dress({ ...look, [k]: !look[k] })}>
										{k === 'blade' ? 'Клинок' : 'Сандана'}
									</button>
								))}
							</div>
						</div>
					)}
					<div className="armDock">
						<button aria-expanded={paint} onClick={() => color(!paint)}>
							<Palette /> Внешний вид
						</button>
						<a href={studio}>
							<Camera /> Фотостудия
						</a>
					</div>
				</section>
				<Profile frame={f} star={star} toggle={toggle} />
			</div>
			<footer>
				<a href={withBase('/#today')}>Терминал</a>
				<a href={withBase('/intro/new-player-guide/')}>Новичкам</a>
				<a href={withBase('/arsenal/modding-basics/')}>Моддинг</a>
				<a href={withBase('/#builds/pilots')}>Пилоты</a>
				<a href={withBase('/wiki/')}>Кодекс</a>
				<a href={withBase('/glyphs/')}>Глифы</a>
				<a href={withBase('/#baro')}>Баро</a>
				<span>TennoGen SDK © Digital Extremes · Фан-проект</span>
			</footer>
		</main>
	);
}
