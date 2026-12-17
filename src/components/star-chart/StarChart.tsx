import { useEffect, useMemo, useState, useRef, type CSSProperties } from 'react';
import {
	ArrowRight,
	ChevronLeft,
	ChevronRight,
	ChevronDown,
	ArrowLeft,
	Maximize,
	Minimize,
	Crosshair,
	MapPin,
	Waypoints,
	Flame,
	Moon,
	Orbit,
	RotateCw,
	Shield,
	Snowflake,
	Sparkles,
	Store,
	Sun,
} from 'lucide-react';
import {
	CYCLE_SEQUENCES,
	live,
	parseWorldCycles,
	projectCycle,
	type DuviriChoice,
	type Feed,
	type WorldCycle,
	type WorldCycles,
} from '../../utils/tenno';
import { withBase } from '../../utils/url';
import { Outside } from '../terminal/Atoms';
import { SiteHeader } from '../terminal/SiteHeader';
import { clock, countdown, date } from '../terminal/model';
import { StarChartMap3D } from './StarChartMap3D';
import { DestinationSearch } from './DestinationSearch';
import {
	destinations,
	nameOf,
	missions,
	bodies,
	worldBody,
	type BodyId,
	type WorldId,
	type Destination,
} from './origin';
import { displayFissure, type Fissure } from '../../utils/fissures';

type PhaseMeta = {
	label: string;
	tone: 'warm' | 'cool' | 'void' | 'crimson' | 'gold';
	summary: string;
};

type WorldDescriptor = {
	id: WorldId;
	name: string;
	planet: string;
	hub: string;
	syndicate: string;
	cadence: string;
	wikiUrl: string;
	phases: Record<string, PhaseMeta>;
};

const WORLDS: readonly WorldDescriptor[] = [
	{
		id: 'cetus',
		name: 'Равнины Эйдолона',
		planet: 'Земля',
		hub: 'Цетус',
		syndicate: 'Острон · Перья',
		cadence: '100 мин день / 50 мин ночь',
		wikiUrl: '/worlds/star-chart-and-open-worlds/',
		phases: {
			day: {
				label: 'День',
				tone: 'warm',
				summary: 'Заказы Острон, дневная рыбалка и добыча руды на Равнинах.',
			},
			night: {
				label: 'Ночь',
				tone: 'cool',
				summary: 'Охота на Эйдолонов (Тералист, Гантулист, Гидролист) и ночная рыба.',
			},
		},
	},
	{
		id: 'earth',
		name: 'Лесные миссии',
		planet: 'Земля',
		hub: 'Роща',
		syndicate: 'Новая Лока · Сканирование',
		cadence: '100 мин день / 50 мин ночь',
		wikiUrl: '/worlds/planet-rotations/',
		phases: {
			day: {
				label: 'День',
				tone: 'warm',
				summary: 'Растения дневного цикла (Нефритовый лист, Коготь Рук) для эликсиров Рощи.',
			},
			night: {
				label: 'Ночь',
				tone: 'cool',
				summary: 'Растения ночного цикла (Лунная кувшинка, Драконий шип) на узлах Земли.',
			},
		},
	},
	{
		id: 'vallis',
		name: 'Долина Сфер',
		planet: 'Венера',
		hub: 'Фортуна',
		syndicate: 'Солярис · Глас Солярис',
		cadence: '6м 40с тепло / 20 мин холод',
		wikiUrl: '/worlds/star-chart-and-open-worlds/',
		phases: {
			warm: {
				label: 'Тепло',
				tone: 'warm',
				summary: 'Короткое окно тёплой погоды: ловля редкой серворобы (Карапас, Синтавид).',
			},
			cold: {
				label: 'Холод',
				tone: 'cool',
				summary: 'Холодный период: заказы Фортуны, Сферы и рыба холодных озёр.',
			},
		},
	},
	{
		id: 'cambion',
		name: 'Камбионский Дрейф',
		planet: 'Деймос',
		hub: 'Некралиск',
		syndicate: 'Энтрати · Некралоид',
		cadence: '100 мин Фэз / 50 мин Воум',
		wikiUrl: '/worlds/star-chart-and-open-worlds/',
		phases: {
			fass: {
				label: 'Фэз',
				tone: 'crimson',
				summary: 'Активен червь Фэз: собирайте его останки и ловите редкую рыбу заражения.',
			},
			vome: {
				label: 'Воум',
				tone: 'cool',
				summary: 'Активен червь Воум: спокойный сбор останков Воум, охота и заказы Энтрати.',
			},
		},
	},
	{
		id: 'duviri',
		name: 'Дувири и Цепь',
		planet: 'Бездна',
		hub: 'Дормизон',
		syndicate: 'Спирали · Цепь',
		cadence: '2 ч на каждую из 5 спиралей',
		wikiUrl: '/worlds/planet-rotations/',
		phases: {
			joy: {
				label: 'Радость',
				tone: 'gold',
				summary: 'Спираль Радости: особые указы и открытые острова Дувири.',
			},
			anger: {
				label: 'Гнев',
				tone: 'crimson',
				summary: 'Спираль Гнева: огненное настроение Доминуса Тракса и бои с Оровирмом.',
			},
			envy: {
				label: 'Зависть',
				tone: 'void',
				summary: 'Спираль Зависти: изумрудные бури в Дувири, фарм Пафоса и ресурсов.',
			},
			sorrow: {
				label: 'Печаль',
				tone: 'cool',
				summary: 'Спираль Печали: дождливая фаза Дувири и особые побочные активности.',
			},
			fear: {
				label: 'Страх',
				tone: 'void',
				summary: 'Спираль Страха: мрачная фаза Бездны и охота на Оровирма.',
			},
		},
	},
	{
		id: 'zariman',
		name: 'Зариман 10-0',
		planet: 'Бездна',
		hub: 'Кризалит',
		syndicate: 'Неукротимые · Перья Бездны',
		cadence: '2 ч 30 мин на фракцию',
		wikiUrl: '/worlds/star-chart-and-open-worlds/',
		phases: {
			grineer: {
				label: 'Гринир',
				tone: 'crimson',
				summary: 'Зариман контролируют Гринир: Каскад Бездны, Армагеддон и перья Ангелов.',
			},
			corpus: {
				label: 'Корпус',
				tone: 'cool',
				summary: 'Зариман контролирует Корпус: комфортный фарм Каскада и Потопа Бездны.',
			},
		},
	},
];

function cycleFor(
	id: WorldId,
	cycles: WorldCycles | undefined,
	now: number
): (WorldCycle<string> & { choices?: DuviriChoice[] }) | undefined {
	if (!cycles) return undefined;
	// Since 38.5 Grineer Forest follows the Plains, even if an API also returns the old 4h anchor.
	if (id === 'cetus' || id === 'earth') {
		const raw = cycles.cetus;
		if (!raw) return undefined;
		return projectCycle(
			{ state: raw.isDay ? 'day' : 'night', activation: raw.activation, expiry: raw.expiry },
			CYCLE_SEQUENCES.cetus,
			now
		);
	}
	if (id === 'duviri') {
		const projected = projectCycle(cycles.duviri, CYCLE_SEQUENCES.duviri, now);
		return projected ? { ...projected, choices: cycles.duviri?.choices } : undefined;
	}
	return projectCycle(cycles[id], CYCLE_SEQUENCES[id], now);
}

function upcomingPhases(id: WorldId, current: WorldCycle<string> | undefined, count = 3) {
	if (!current) return [];
	const seq = CYCLE_SEQUENCES[id === 'earth' ? 'cetus' : id] as readonly {
		readonly state: string;
		readonly duration: number;
	}[];
	let idx = seq.findIndex((item) => item.state === current.state);
	if (idx < 0) return [];
	const out: { state: string; at: number }[] = [];
	let at = current.expiry;
	for (let i = 0; i < count; i++) {
		idx = (idx + 1) % seq.length;
		out.push({ state: seq[idx].state, at });
		at += seq[idx].duration;
	}
	return out;
}

function PhaseIcon({ id, state, size = 16 }: { id: WorldId; state: string; size?: number }) {
	if (state === 'day' || state === 'warm' || state === 'joy') return <Sun size={size} />;
	if (state === 'night' || state === 'sorrow') return <Moon size={size} />;
	if (state === 'cold') return <Snowflake size={size} />;
	if (state === 'fass' || state === 'anger' || state === 'grineer') return <Flame size={size} />;
	if (id === 'duviri' || state === 'fear' || state === 'envy') return <Sparkles size={size} />;
	return <Shield size={size} />;
}

const spiralColors: Record<string, string> = {
	joy: '#ffd84a',
	anger: '#fc664b',
	envy: '#3dffbc',
	sorrow: '#616dff',
	fear: '#d786ff',
};
const hubs: Partial<Record<WorldId, string>> = {
	cetus: 'Cetus',
	earth: 'E Prime',
	vallis: 'Fortuna',
	cambion: 'Necralisk',
	duviri: 'The Duviri Experience',
	zariman: 'Chrysalith',
};
function phaseProgress(c: WorldCycle<string> | undefined, now: number) {
	return c && c.expiry > c.activation
		? Math.min(100, Math.max(0, (100 * (now - c.activation)) / (c.expiry - c.activation))) + '%'
		: '0%';
}

export default function StarChart() {
	const [feed, setFeed] = useState<Feed>({ issues: [], market: { closed: {}, books: {} } });
	const [fallbackCycles, setFallbackCycles] = useState<WorldCycles>();
	const [now, setNow] = useState(() => Date.now());
	const [selected, setSelected] = useState<WorldId>('cetus');
	const [focus, setFocus] = useState<BodyId | null>(null);
	const [node, setNode] = useState('');
	const [expanded, setExpanded] = useState(false);
	const stage = useRef<HTMLElement>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState(false);
	const [refreshKey, setRefreshKey] = useState(0);

	useEffect(() => {
		setNow(Date.now());
		const timer = window.setInterval(() => {
			if (!document.hidden) setNow(Date.now());
		}, 1000);
		const onVis = () => setNow(Date.now());
		document.addEventListener('visibilitychange', onVis);
		return () => {
			window.clearInterval(timer);
			document.removeEventListener('visibilitychange', onVis);
		};
	}, []);

	useEffect(() => {
		const ctrl = new AbortController();
		let timer: number;
		async function load() {
			let nextDelay = 60_000;
			try {
				const res = await fetch(withBase('/api/tenno'), {
					signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(15_000)]),
				});
				if (!res.ok) throw Error('HTTP ' + res.status);
				const data: Feed = await res.json();
				if (ctrl.signal.aborted) return;
				setFeed(data);
				setError(false);
				const world = data.world?.data;
				if (
					!(world?.cycles?.cetus ?? world?.cetus) ||
					!world?.cycles?.vallis ||
					!world.cycles.duviri ||
					!world.cycles.cambion ||
					!world.cycles.zariman
				) {
					fetch('https://api.warframestat.us/pc', {
						signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(10_000)]),
					})
						.then((r) => (r.ok ? r.json() : null))
						.then((raw) => {
							if (raw && !ctrl.signal.aborted) setFallbackCycles(parseWorldCycles(raw));
						})
						.catch(() => {});
				}
				if (!data.world) nextDelay = 5_000;
			} catch {
				if (!ctrl.signal.aborted) setError(true);
				nextDelay = 20_000;
			} finally {
				if (!ctrl.signal.aborted) {
					setLoading(false);
					timer = window.setTimeout(load, nextDelay);
				}
			}
		}
		void load();
		return () => {
			ctrl.abort();
			window.clearTimeout(timer);
		};
	}, [refreshKey]);

	const world = feed.world?.data;
	const cycles = useMemo<WorldCycles | undefined>(() => {
		const base = world?.cycles;
		const fallback = fallbackCycles;
		if (!base && !fallback) {
			return world?.cetus ? { cetus: world.cetus } : undefined;
		}
		return {
			cetus: base?.cetus ?? world?.cetus ?? fallback?.cetus,
			earth: base?.earth ?? fallback?.earth,
			vallis: base?.vallis ?? fallback?.vallis,
			cambion: base?.cambion ?? fallback?.cambion,
			duviri: base?.duviri ?? fallback?.duviri,
			zariman: base?.zariman ?? fallback?.zariman,
		};
	}, [world, fallbackCycles]);

	const active = live(feed.direct?.fissures ?? world?.fissures ?? [], now).map(displayFissure);
	const byBody = new Map<BodyId, Fissure[]>();
	for (const fissure of active) {
		const id = fissure.node.match(/\(([^()]+)\)$/)?.[1] as BodyId;
		if (!bodies.has(id)) continue;
		if (!byBody.has(id)) byBody.set(id, []);
		byBody.get(id)!.push(fissure);
	}
	const destination = focus ? bodies.get(focus) : undefined;
	const locations = focus ? missions(focus, byBody.get(focus) ?? []) : [];
	const currentNode = locations.find((item) => item.name === node);
	const clocks = WORLDS.map((info) => {
		const cycle = cycleFor(info.id, cycles, now);
		return { info, cycle, phase: cycle ? info.phases[cycle.state] : undefined };
	});
	const current = destination?.world ? clocks.find((item) => item.info.id === selected) : undefined;
	const trader = world?.trader;
	const traderLive = !!trader && trader.start <= now && now < trader.end;

	function choose(body: Destination, id = body.world) {
		setFocus(body.id);
		if (id) setSelected(id);
		setNode('');
	}
	function chooseNode(name: string, body = focus) {
		setNode(name);
		if (body === 'Earth') setSelected(name === 'Cetus' || name === 'Plains of Eidolon' ? 'cetus' : 'earth');
	}
	function step(delta: number) {
		const position = destinations.findIndex((d) => d.id === focus);
		choose(destinations[(position + delta + destinations.length) % destinations.length]);
	}
	useEffect(() => {
		const full = () => setExpanded(document.fullscreenElement === stage.current);
		document.addEventListener('fullscreenchange', full);
		return () => document.removeEventListener('fullscreenchange', full);
	}, []);
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (document.querySelector('dialog[open]') || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey)
				return;
			if (e.key === 'Escape') {
				if (focus) setFocus(null);
				else if (!document.fullscreenElement) setExpanded(false);
			}
			if (!focus || !stage.current?.contains(e.target as Node) || e.target instanceof HTMLSelectElement)
				return;
			if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
				e.preventDefault();
				step(e.key === 'ArrowLeft' ? -1 : 1);
			}
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, [focus]);
	useEffect(() => {
		if (!focus) return;
		stage.current?.querySelector<HTMLButtonElement>('.scBack')?.focus({ preventScroll: true });
	}, [focus]);
	async function maximize() {
		if (document.fullscreenElement) await document.exitFullscreen();
		else if (expanded) setExpanded(false);
		else if (stage.current?.requestFullscreen && document.fullscreenEnabled) {
			try {
				await stage.current.requestFullscreen();
			} catch {
				setExpanded(true);
			}
		} else setExpanded(true);
	}

	const preferred = current?.info.id ? hubs[current.info.id] : undefined;
	const picked =
		currentNode ??
		locations.find((item) => item.name === preferred) ??
		locations.find((item) => item.fissures.length) ??
		locations[0];

	return (
		<>
			<a href="#content" className="skip">
				Перейти к содержанию
			</a>
			<SiteHeader active="star-chart" rootBase />
			<main
				id="content"
				className={'scViewport' + (expanded ? ' is-expanded' : '') + (focus ? ' has-focus' : '')}
				ref={stage}
			>
				<div
					className="scSky"
					aria-hidden="true"
					style={{ '--sky': 'url("' + withBase('/textures/origin/veil.webp') + '")' } as CSSProperties}
				/>
				<div className="scHead">
					{destination ? (
						<button className="scBack" type="button" onClick={() => setFocus(null)}>
							<ArrowLeft />
							Обзор системы
						</button>
					) : (
						<h1>Звёздная карта</h1>
					)}
					<div className="scQuick">
						<a href={withBase('/#farm')} title="Активные разломы Бездны">
							<Orbit />
							<span>Разломы</span>
							<b>{world || feed.direct ? active.length : '—'}</b>
						</a>
						<a href={withBase('/#baro')} title="Баро Ки’Тиир">
							<Store />
							<span>Баро</span>
							<b>{trader ? (traderLive ? 'на реле' : date(trader.start)) : '—'}</b>
						</a>
						<DestinationSearch
							active={byBody}
							onPick={(body, location) => {
								choose(body);
								if (location) chooseNode(location, body.id);
							}}
						/>
						<button
							type="button"
							onClick={maximize}
							aria-label={expanded ? 'Выйти из полного экрана' : 'На весь экран'}
							title={expanded ? 'Выйти из полного экрана' : 'На весь экран'}
						>
							{expanded ? <Minimize /> : <Maximize />}
						</button>
					</div>
				</div>
				<section className="scSpace" aria-label="Звёздная карта Системы Источника">
					<StarChartMap3D
						view={{
							focus,
							deimos:
								clocks.find((item) => item.info.id === 'cambion')?.cycle?.state === 'vome'
									? '#48dcff'
									: '#ff5516',
							duviri:
								spiralColors[clocks.find((item) => item.info.id === 'duviri')?.cycle?.state ?? ''] ??
								'#b889ff',
						}}
						counts={new Map(Array.from(byBody, ([key, items]) => [key, items.length]))}
						onSelect={choose}
					/>
					{destination && (
						<>
							<div
								className="scNodeOrbit"
								key={destination.id}
								role="group"
								aria-label={'Узлы миссий · ' + destination.name}
							>
								{[0, 1].map((side) => {
									const column = locations.filter((_, i) => i % 2 === side);
									return (
										<div className={'scRail ' + (side ? 'right' : 'left')} key={side}>
											{column.map((place, i) => {
												const t = (i + 1) / (column.length + 1);
												return (
													<button
														type="button"
														key={place.name}
														className={'scStation' + (place.fissures.length ? ' fissure' : '')}
														style={
															{
																'--bend': (Math.sin(Math.PI * t) * 11).toFixed(2) + '%',
																'--row': t * 100 + '%',
															} as CSSProperties
														}
														title={place.mode}
														onClick={() => chooseNode(place.name)}
														aria-pressed={picked === place}
													>
														<span>{nameOf[place.name] ?? place.name}</span>
														<i aria-hidden="true" />
													</button>
												);
											})}
										</div>
									);
								})}
							</div>
							<aside
								className="scInspector"
								key={'details-' + focus}
								aria-label={'Сведения · ' + destination.name}
							>
								<div className="scTitle">
									<h1>{destination.name}</h1>
									<div>
										<button type="button" aria-label="Предыдущая планета" onClick={() => step(-1)}>
											<ChevronLeft />
										</button>
										<button type="button" aria-label="Следующая планета" onClick={() => step(1)}>
											<ChevronRight />
										</button>
									</div>
								</div>
								{picked && (
									<div className="scMission">
										<MapPin size={18} />
										<div aria-live="polite">
											<strong>{nameOf[picked.name] ?? picked.name}</strong>
											<span>{picked.mode}</span>
										</div>
										<label className="scPick">
											<Waypoints size={16} /> {locations.length} <ChevronDown size={14} />
											<select
												aria-label="Выбрать узел"
												value={picked.name}
												onChange={(e) => chooseNode(e.target.value)}
											>
												{locations.map((place) => (
													<option key={place.name} value={place.name}>
														{nameOf[place.name] ?? place.name} · {place.mode}
													</option>
												))}
											</select>
										</label>
									</div>
								)}
								{current && (
									<div className={'scDetails tone-' + current.phase?.tone}>
										{destination.id === 'Earth' && (
											<div className="scTabs">
												{clocks.slice(0, 2).map(({ info }) => (
													<button
														type="button"
														key={info.id}
														aria-pressed={selected === info.id}
														onClick={() => choose(destination, info.id)}
													>
														{info.hub}
													</button>
												))}
											</div>
										)}
										<h2>{current.info.name}</h2>
										<p>{current.info.syndicate}</p>
										{current.cycle && current.phase ? (
											<>
												<div className="scPhase">
													<PhaseIcon id={current.info.id} state={current.cycle.state} size={22} />
													{current.phase.label}
													<time title="До смены фазы">{countdown(current.cycle.expiry, now)}</time>
												</div>
												<div className="scTrack">
													<i style={{ width: phaseProgress(current.cycle, now) }} />
												</div>
												<p className="scSummary">{current.phase.summary}</p>
												<div className="scNext">
													{upcomingPhases(current.info.id, current.cycle).map((step) => (
														<span key={step.at}>
															{current.info.phases[step.state]?.label}
															<time>{clock(step.at)}</time>
														</span>
													))}
												</div>
												<p>{current.info.cadence}</p>
												{current.info.id === 'duviri' &&
													current.cycle.choices?.map((group) => (
														<p key={group.category}>
															<b>
																{group.category === 'normal'
																	? 'Обычная Цепь'
																	: group.category === 'hard'
																		? 'Стальной Путь'
																		: group.category}
															</b>{' '}
															· {group.choices.join(' · ')}
														</p>
													))}
											</>
										) : (
											<p>{loading ? 'Загрузка цикла…' : 'Нет данных о текущей фазе'}</p>
										)}
									</div>
								)}
								<section className="scRifts">
									<h2>Разломы Бездны</h2>
									{locations
										.filter((loc) => loc.fissures.length)
										.map((loc) =>
											loc.fissures.map((f) => (
												<button
													key={f.id}
													type="button"
													onClick={() => chooseNode(loc.name)}
													aria-pressed={picked === loc}
												>
													<Orbit size={17} />
													<span>
														{loc.name} · {f.tier}
														<small>
															{f.mission}
															{f.mode === 'steel-path'
																? ' · Стальной путь'
																: f.mode === 'storm'
																	? ' · Шторм'
																	: ''}
														</small>
													</span>
													<time>{countdown(f.expiresAt, now)}</time>
												</button>
											))
										)}
									{!byBody.has(destination.id) && (
										<p>
											{loading
												? 'Загрузка…'
												: !feed.direct && !world
													? 'Нет данных о разломах'
													: 'Активных разломов здесь нет'}
										</p>
									)}
								</section>
								{!current && (
									<div className="scCatalog">
										{locations.map((place) => (
											<button
												type="button"
												key={place.name}
												onClick={() => chooseNode(place.name)}
												aria-pressed={picked === place}
											>
												{nameOf[place.name] ?? place.name}
												<span>{place.mode}</span>
											</button>
										))}
									</div>
								)}
								<div className="scGuides">
									<a href={withBase(current?.info.wikiUrl ?? '/worlds/star-chart-and-open-worlds/')}>
										Гайд по миру <ArrowRight size={15} />
									</a>
									<a href={withBase('/worlds/planet-rotations/')}>Все ротации</a>
								</div>
							</aside>
						</>
					)}
				</section>

				<div className="scFoot">
					<button
						className="scRefresh"
						type="button"
						disabled={loading}
						onClick={() => {
							setLoading(true);
							setRefreshKey((k) => k + 1);
						}}
						title="Обновить данные"
						aria-label="Обновить данные"
					>
						<RotateCw size={14} />
						{loading
							? 'Синхронизация…'
							: error
								? 'Повторить обновление'
								: world
									? 'Данные на ' + clock(world.stamp)
									: 'Обновить'}
					</button>
					{!focus ? (
						<span className="scLegend">
							<i />
							Разлом Бездны
						</span>
					) : (
						<span className="scLegend">
							<Crosshair size={15} />
							Выберите узел
						</span>
					)}
					<span className="scHint">
						{focus ? 'Вращайте модель' : 'Тяните для обзора'} · Колесо для масштаба
					</span>
				</div>
				<section className="scClocks" aria-label="Циклы миров">
					{clocks.map(({ info, cycle, phase }) => (
						<button
							type="button"
							key={info.id}
							className={'scClock tone-' + phase?.tone}
							title={info.name + (cycle ? ' · Смена в ' + clock(cycle.expiry) : '')}
							aria-pressed={!!current && selected === info.id}
							onClick={() => choose(bodies.get(worldBody[info.id])!, info.id)}
						>
							<div className="scClockIcon">
								<PhaseIcon id={info.id} state={cycle?.state ?? ''} size={22} />
							</div>
							<div>
								<b>{info.hub}</b>
								<small>{phase?.label ?? '—'}</small>
							</div>
							<time>{cycle ? countdown(cycle.expiry, now) : '—'}</time>
							<div className="scTrack">
								<i style={{ width: phaseProgress(cycle, now) }} />
							</div>
						</button>
					))}
				</section>
			</main>
			<footer className="shell bottom">
				<div>
					<b>TENNO OS</b> · Фан-проект. Warframe © Digital Extremes.
				</div>
				<div>
					<Outside url="https://warframestat.us/">WFCD</Outside>
					<Outside url="https://warframe.market/">Warframe.market</Outside>
					<Outside url="https://wiki.warframe.com/">Warframe Wiki</Outside>
					<a href={withBase('/textures/origin/credits.txt')}>Текстуры и данные</a>
				</div>
			</footer>
		</>
	);
}
