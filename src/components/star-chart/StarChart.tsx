import { useEffect, useMemo, useState } from 'react';
import {
	ArrowRight,
	Compass,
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

type WorldId = 'cetus' | 'earth' | 'vallis' | 'cambion' | 'duviri' | 'zariman';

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
	pos: { x: number; y: number };
	orbitR: number;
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
		pos: { x: 48, y: 50 },
		orbitR: 22,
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
		hub: 'Роща / Узлы Земли',
		syndicate: 'Новая Лока · Сканирование',
		cadence: '4 ч день / 4 ч ночь',
		pos: { x: 35, y: 31 },
		orbitR: 22,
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
		pos: { x: 25, y: 66 },
		orbitR: 32,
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
		pos: { x: 74, y: 34 },
		orbitR: 39,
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
		pos: { x: 78, y: 72 },
		orbitR: 47,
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
		pos: { x: 52, y: 18 },
		orbitR: 47,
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
	if (id === 'cetus') {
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
	const seq = CYCLE_SEQUENCES[id] as readonly { readonly state: string; readonly duration: number }[];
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

export default function StarChart() {
	const [feed, setFeed] = useState<Feed>({ issues: [], market: { closed: {}, books: {} } });
	const [fallbackCycles, setFallbackCycles] = useState<WorldCycles>();
	const [now, setNow] = useState(() => Date.now());
	const [selected, setSelected] = useState<WorldId>('cetus');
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
				if (!world?.cycles?.earth || !world.cycles.vallis || !world.cycles.duviri) {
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

	const activeFissures = useMemo(
		() => live((feed.direct?.fissures ?? world?.fissures) ?? [], now).length,
		[feed.direct, world, now]
	);

	const activeDescriptor = WORLDS.find((w) => w.id === selected) ?? WORLDS[0];
	const activeCycle = cycleFor(activeDescriptor.id, cycles, now);
	const activePhase = activeCycle ? activeDescriptor.phases[activeCycle.state] : undefined;
	const activeProgress =
		activeCycle && activeCycle.expiry > activeCycle.activation
			? Math.min(
					100,
					Math.max(
						0,
						((now - activeCycle.activation) / (activeCycle.expiry - activeCycle.activation)) * 100
					)
				)
			: 0;
	const nextSteps = upcomingPhases(activeDescriptor.id, activeCycle, 3);
	const trader = world?.trader;
	const traderLive = !!trader && trader.start <= now && now < trader.end;

	return (
		<>
			<a href="#content" className="skip">
				Перейти к содержанию
			</a>
			<SiteHeader active="star-chart" rootBase />
			<main id="content" className="shell scPage">
				<div className="system">
					<div className="between">
						<span>
							<span className={error ? 'dot offline' : 'dot'} />
							{loading
								? 'Синхронизация карты…'
								: error
									? 'Ошибка обновления API'
									: 'Навигация Системы Источника'}
							{world && <span> · {clock(world.stamp)}</span>}
						</span>
						<button
							type="button"
							className="textLink"
							onClick={() => {
								setLoading(true);
								setRefreshKey((k) => k + 1);
							}}
						>
							<RotateCw size={14} /> Обновить
						</button>
					</div>
				</div>

				<div className="scHead">
					<div>
						<div className="kicker">
							<Compass size={16} /> НАВИГАЦИЯ · ЦИКЛЫ ОТКРЫТЫХ МИРОВ
						</div>
						<h1>Звёздная карта Системы Источника</h1>
						<p className="scSub">
							Живые таймеры смены суток, погоды, червей Деймоса, спиралей Дувири и ротаций Заримана в
							одном окне.
						</p>
					</div>
					<div className="scQuickStats">
						<a className="scStatPill" href={withBase('/#farm')}>
							<Orbit size={16} />
							<span>
								Разломы Бездны: <b>{activeFissures || '—'}</b>
							</span>
						</a>
						<a className="scStatPill" href={withBase('/#baro')}>
							<Store size={16} />
							<span>
								Баро Ки’Тиир:{' '}
								<b>
									{trader
										? traderLive
											? 'на реле'
											: date(trader.start)
										: '—'}
								</b>
							</span>
						</a>
						<a className="scStatPill is-accent" href={withBase('/arsenal/')}>
							<Shield size={16} />
							<span>Арсенал</span>
						</a>
					</div>
				</div>

				<section className="scStage" aria-label="Интерактивная звёздная карта и выбранный мир">
					<div className="scMap" role="region" aria-label="Карта планет Системы Источника">
						<svg className="scOrbits" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
							<defs>
								<radialGradient id="scSunGlow" cx="50%" cy="50%" r="50%">
									<stop offset="0%" stopColor="#ffbe55" stopOpacity="0.85" />
									<stop offset="45%" stopColor="#ff5364" stopOpacity="0.22" />
									<stop offset="100%" stopColor="#09111d" stopOpacity="0" />
								</radialGradient>
							</defs>
							<circle cx="50" cy="50" r="14" fill="url(#scSunGlow)" />
							<circle cx="50" cy="50" r="3.2" fill="#ffd991" />
							<circle cx="50" cy="50" r="22" className="scOrbitRing" />
							<circle cx="50" cy="50" r="32" className="scOrbitRing" />
							<circle cx="50" cy="50" r="39" className="scOrbitRing" />
							<circle cx="50" cy="50" r="47" className="scOrbitRing is-void" />
						</svg>

						<div className="scMapTitle">
							<span>ORIGIN SYSTEM</span>
							<small>Нажмите на мир для деталей</small>
						</div>

						{WORLDS.map((w) => {
							const c = cycleFor(w.id, cycles, now);
							const phase = c ? w.phases[c.state] : undefined;
							const isSelected = w.id === selected;
							return (
								<button
									key={w.id}
									type="button"
									className={
										'scNode' +
										(isSelected ? ' is-selected' : '') +
										(phase ? ' tone-' + phase.tone : '')
									}
									style={{ left: w.pos.x + '%', top: w.pos.y + '%' }}
									aria-pressed={isSelected}
									onClick={() => setSelected(w.id)}
								>
									<span className="scNodeDot">
										<PhaseIcon id={w.id} state={c?.state ?? ''} size={14} />
									</span>
									<span className="scNodeMeta">
										<b>{w.hub}</b>
										<small>
											{phase ? phase.label : '…'} · {c ? countdown(c.expiry, now) : '--:--:--'}
										</small>
									</span>
								</button>
							);
						})}
					</div>

					<aside className="scInspector panel" aria-live="polite">
						<div className="scInspHead">
							<span className="kicker">
								{activeDescriptor.planet} · {activeDescriptor.hub}
							</span>
							{activePhase && (
								<span className={'scBadge tone-' + activePhase.tone}>
									<PhaseIcon id={activeDescriptor.id} state={activeCycle!.state} size={14} />
									{activePhase.label}
								</span>
							)}
						</div>

						<h2>{activeDescriptor.name}</h2>
						<p className="scSyndicate">{activeDescriptor.syndicate}</p>

						{activeCycle && activePhase ? (
							<>
								<div className="scTimerBox">
									<div>
										<small>До следующей смены</small>
										<strong>{countdown(activeCycle.expiry, now)}</strong>
									</div>
									<div className="scTimerRight">
										<small>Переключение</small>
										<b>{clock(activeCycle.expiry)}</b>
									</div>
								</div>

								<div className="scBar" aria-label="Прогресс текущей фазы">
									<span
										className={'tone-' + activePhase.tone}
										style={{ width: activeProgress.toFixed(1) + '%' }}
									/>
								</div>

								<p className="scSummary">{activePhase.summary}</p>

								<div className="scTimeline">
									<span className="scTimelineLabel">Расписание далее ({activeDescriptor.cadence})</span>
									{nextSteps.map((step, idx) => {
										const meta = activeDescriptor.phases[step.state];
										return (
											<div key={idx} className="scNextRow">
												<span className={'scDot tone-' + (meta?.tone ?? 'cool')} />
												<b>{meta?.label ?? step.state}</b>
												<time>{clock(step.at)}</time>
											</div>
										);
									})}
								</div>

								{activeDescriptor.id === 'duviri' && activeCycle.choices?.length ? (
									<div className="scChoices">
										<span className="scTimelineLabel">Ротация Цепи на этой неделе</span>
										{activeCycle.choices.map((group) => (
											<div key={group.category} className="scChoiceGroup">
												<small>
													{group.category === 'normal'
														? 'Обычная Цепь'
														: group.category === 'hard'
															? 'Стальной Путь'
															: group.category}
												</small>
												<div>{group.choices.join(' · ')}</div>
											</div>
										))}
									</div>
								) : null}
							</>
						) : (
							<p className="empty">Синхронизация цикла времени…</p>
						)}

						<div className="scInspActions">
							<a className="primary" href={withBase(activeDescriptor.wikiUrl)}>
								Гайд по миру <ArrowRight size={17} />
							</a>
							<a className="textLink" href={withBase('/worlds/planet-rotations/')}>
								Все ротации →
							</a>
						</div>
					</aside>
				</section>

				<section className="scGridSection" aria-label="Все миры и текущие циклы">
					<div className="between scGridHead">
						<h2>Все миры Системы</h2>
						<span className="muted">Нажмите на карточку, чтобы выделить мир на карте</span>
					</div>

					<div className="scGrid">
						{WORLDS.map((w) => {
							const c = cycleFor(w.id, cycles, now);
							const phase = c ? w.phases[c.state] : undefined;
							const progress =
								c && c.expiry > c.activation
									? Math.min(100, Math.max(0, ((now - c.activation) / (c.expiry - c.activation)) * 100))
									: 0;
							const isSelected = w.id === selected;
							return (
								<button
									key={w.id}
									type="button"
									className={'panel scCard' + (isSelected ? ' is-selected' : '')}
									onClick={() => setSelected(w.id)}
								>
									<div className="between">
										<span className="kicker">
											{w.planet} · {w.hub}
										</span>
										{phase && (
											<span className={'scBadge tone-' + phase.tone}>
												<PhaseIcon id={w.id} state={c!.state} size={13} />
												{phase.label}
											</span>
										)}
									</div>
									<h3>{w.name}</h3>
									<div className="scCardTimer">
										<strong>{c ? countdown(c.expiry, now) : '--:--:--'}</strong>
										<small>{c ? 'Смена в ' + clock(c.expiry) : 'Ожидание данных'}</small>
									</div>
									<div className="scBar">
										<span
											className={phase ? 'tone-' + phase.tone : ''}
											style={{ width: progress.toFixed(1) + '%' }}
										/>
									</div>
									<p className="scCardNote">{phase?.summary ?? w.cadence}</p>
								</button>
							);
						})}
					</div>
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
				</div>
			</footer>
		</>
	);
}
