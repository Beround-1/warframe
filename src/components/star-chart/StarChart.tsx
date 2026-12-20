import { FlightDeck } from './FlightDeck';
import { flightKey, readFlight, cleanFlight, station, stops, orderWorlds, type Flight } from './flight';
import { NodeGuide } from './NodeGuide';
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
import { clock, countdown, date, minutes, route } from '../terminal/model';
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
import {
	layers,
	resources,
	regional,
	enemies,
	factionNames,
	dropsByWorld,
	valuations,
	profitable,
	type Layer,
} from './layers';
import { RELIC_TIERS, displayFissure, type Fissure } from '../../utils/fissures';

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
	useEffect(() => {
		const query = new URLSearchParams(location.search);
		setFlight(readFlight());
		const shared = cleanFlight({ plan: query.getAll('stop') }).plan;
		if (shared.length) {
			setShared(shared);
			setDeck('plan');
		}
		if (query.get('deck') === 'farm') setDeck('farm');
		if (query.get('deck') === 'plan') setDeck('plan');
		const region = query.get('resource'),
			destination = query.get('planet') as BodyId,
			layer = query.get('layer');
		const relicId = query.get('relic');
		if (region && Object.hasOwn(resources, region)) {
			setResource(region);
			setLayer('materials');
		} else if (relicId && /^[a-z]+ [a-z]\d+$/i.test(relicId)) {
			setLayer('relic');
			setRelic(relicId);
		} else if (layer && Object.hasOwn(layers, layer)) setLayer(layer as Layer);
		const body = bodies.get(destination);
		if (body) {
			choose(body);
			const name = query.get('node');
			if (name && missions(body.id, []).some((m) => m.name === name)) chooseNode(name, body.id);
		}
	}, []);
	const [flight, setFlight] = useState<Flight>(() => cleanFlight());
	const [deck, setDeck] = useState<'plan' | 'farm' | null>(null);
	const [shared, setShared] = useState<string[]>([]);
	const [flightError, warnFlight] = useState(false);
	function saveFlight(value: Flight) {
		const next = cleanFlight(value);
		try {
			localStorage.setItem(flightKey, JSON.stringify(next));
			setFlight(next);
			warnFlight(false);
			return true;
		} catch {
			warnFlight(true);
			return false;
		}
	}
	useEffect(() => {
		function sync(e: StorageEvent) {
			if (!e.key || e.key === flightKey) setFlight(readFlight());
		}
		window.addEventListener('storage', sync);
		return () => window.removeEventListener('storage', sync);
	}, []);
	const [feed, setFeed] = useState<Feed>({ issues: [], market: { closed: {}, books: {} } });
	const [fallbackCycles, setFallbackCycles] = useState<WorldCycles>();
	const [now, setNow] = useState(() => Date.now());
	const [selected, setSelected] = useState<WorldId>('cetus');
	const [focus, setFocus] = useState<BodyId | null>(null);
	const [layer, setLayer] = useState<Layer>('system');
	const [resource, setResource] = useState('Нейроды');
	const [tier, setTier] = useState('');
	const [relic, setRelic] = useState('');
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

	const snapshot =
		feed.direct && feed.direct.stamp > (world?.stamp ?? 0) && feed.direct.stamp <= now + 60000
			? feed.direct
			: world;
	const active = live(snapshot?.fissures ?? [], now).map(displayFissure);
	const fresh = !!snapshot && now - snapshot.stamp <= 360000;
	const bucket = Math.floor(now / 60000);
	const prices = useMemo(
		() => (layer === 'profit' || !!deck ? valuations(feed, bucket * 60000) : undefined),
		[layer, feed, bucket, deck]
	);
	const drops = useMemo(() => dropsByWorld(feed.catalog?.data.relics ?? []), [feed.catalog]);
	const relicIds = useMemo(
		() =>
			Array.from(new Set([...drops.values()].flat().map((d) => d.id))).sort((a, b) =>
				a.localeCompare(b, 'en', { numeric: true })
			),
		[drops]
	);
	const byBody = new Map<BodyId, Fissure[]>();
	for (const fissure of active) {
		const id = fissure.node.match(/\(([^()]+)\)$/)?.[1] as BodyId;
		if (!bodies.has(id)) continue;
		if (!byBody.has(id)) byBody.set(id, []);
		byBody.get(id)!.push(fissure);
	}
	const path = orderWorlds(flight.plan);
	const markers = new Map<BodyId, string>();
	const filterDrops = (id: BodyId) => (drops.get(id) ?? []).filter((d) => !relic || d.id === relic);
	const eventsFor = (id: BodyId) =>
		(byBody.get(id) ?? []).filter((f) => layer !== 'fissure' || !tier || f.tier === tier);
	const bids = (id: BodyId) =>
		layer === 'profit' && prices && fresh ? profitable(eventsFor(id), prices, now, minutes) : [];
	for (const body of destinations) {
		const id = body.id;
		if (layer === 'flight') {
			const indices = flight.plan.flatMap((key, i) =>
				station.get(key)?.body === id ? [flight.done.includes(key) ? '✓' : String(i + 1)] : []
			);
			if (indices.length) markers.set(id, indices.join('·'));
		}
		if (layer === 'progress') {
			const total = stops.filter((s) => s.body === id).length;
			if (total)
				markers.set(id, flight.visited.filter((k) => station.get(k)?.body === id).length + '/' + total);
		}
		if (layer === 'materials' && resources[resource]?.includes(id)) markers.set(id, '◆');
		if (layer === 'standing' && body.world && body.world !== 'duviri')
			markers.set(id, WORLDS.find((w) => w.id === body.world)!.hub);
		if (layer === 'fissure' && eventsFor(id).length) markers.set(id, String(eventsFor(id).length));
		if (layer === 'relic') {
			const hit = filterDrops(id)[0];
			if (hit) markers.set(id, hit.chance.toLocaleString('ru-RU') + '%');
		}
		if (layer === 'profit') {
			const top = bids(id)[0];
			if (top) markers.set(id, '≈ ' + Math.round(top.rate));
		}
	}
	const destination = focus ? bodies.get(focus) : undefined;
	const locations = focus ? missions(focus, eventsFor(focus)) : [];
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
		const routeStop =
			layer === 'flight' &&
			flight.plan
				.map((id) => station.get(id)!)
				.find((s) => s.body === body.id && !flight.done.includes(s.id));
		if (routeStop) {
			chooseNode(routeStop.node, body.id);
			return;
		}
		if (id) setSelected(id);
		const target =
			layer === 'profit' ? bids(body.id)[0]?.f : layer === 'fissure' ? eventsFor(body.id)[0] : undefined;
		setNode(
			layer === 'relic'
				? (filterDrops(body.id)[0]?.node ?? '')
				: (target?.node.replace(/ \([^)]+\)$/, '') ?? '')
		);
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

	const stopKey = focus + '/' + picked?.name;
	const nextStop = flight.plan.find((k) => !flight.done.includes(k));
	const loot = focus ? regional(focus) : [];
	const rewards = focus
		? (layer === 'relic' ? filterDrops(focus) : (drops.get(focus) ?? [])).filter(
				(d) => d.node === picked?.name
			)
		: [];
	const enemy = picked?.fissures[0]?.enemy || enemies[picked?.name + ' (' + focus + ')'];
	const best = focus ? bids(focus)[0] : undefined;
	const hints: Record<Layer, string> = {
		system: '',
		flight: flight.plan.length ? 'Порядок вылетов' : 'Добавь узлы в план',
		progress: 'Отмечено ' + flight.visited.length + ' из ' + stops.length,
		fissure: 'Число активных разломов',
		materials: 'Ресурсы региона, не гарантия за миссию',
		relic: 'Лучший шанс за ротацию',
		standing: 'Поселения и синдикаты',
		profit: !fresh
			? 'Нет свежей сводки'
			: '≈ пл./ч · Соло, нетронутые из запаса · ' + (prices?.reference ? 'WFInfo' : '24 ч'),
	};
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
				<div className="scLayers">
					<button className="flightBtn" onClick={() => setDeck('plan')}>
						<Waypoints size={16} /> План{' '}
						{flight.plan.length ? flight.done.length + '/' + flight.plan.length : ''}
					</button>
					<div className="scModes" role="group" aria-label="Слои карты">
						{(Object.keys(layers) as Layer[]).map((key) => (
							<button
								key={key}
								aria-pressed={layer === key}
								onClick={() => {
									setLayer(key);
									setFocus(null);
								}}
							>
								{layers[key]}
							</button>
						))}
					</div>
					<select
						className="scCompact"
						aria-label="Слой карты"
						value={layer}
						onChange={(e) => {
							setLayer(e.target.value as Layer);
							setFocus(null);
						}}
					>
						{Object.entries(layers).map(([k, v]) => (
							<option key={k} value={k}>
								{v}
							</option>
						))}
					</select>
					{layer === 'materials' && (
						<select
							aria-label="Ресурс"
							value={resource}
							onChange={(e) => {
								setResource(e.target.value);
								setFocus(null);
							}}
						>
							{Object.keys(resources).map((r) => (
								<option key={r}>{r}</option>
							))}
						</select>
					)}
					{layer === 'relic' && (
						<select
							aria-label="Реликвия"
							value={relic}
							onChange={(e) => {
								setRelic(e.target.value);
								setFocus(null);
							}}
						>
							<option value="">Все реликвии</option>
							{relicIds.map((r) => (
								<option key={r}>{r}</option>
							))}
						</select>
					)}
					{layer === 'fissure' && (
						<select
							aria-label="Эра разлома"
							value={tier}
							onChange={(e) => {
								setTier(e.target.value);
								setFocus(null);
							}}
						>
							<option value="">Все эры</option>
							{RELIC_TIERS.map((r) => (
								<option key={r}>{r}</option>
							))}
						</select>
					)}
					{layer === 'flight' && nextStop && (
						<button
							className="flightBtn"
							onClick={() => {
								const s = station.get(nextStop)!;
								choose(bodies.get(s.body)!);
								chooseNode(s.node, s.body);
							}}
						>
							К узлу →
						</button>
					)}
					{layer !== 'system' && (
						<span role="status">
							{hints[layer]}{' '}
							{layer !== 'progress' &&
								layer !== 'flight' &&
								' · ' + markers.size + ' из ' + destinations.length}
						</span>
					)}
				</div>
				{flightError && <span role="alert">Не удалось сохранить план на устройстве.</span>}
				{deck && (
					<FlightDeck
						data={flight}
						save={saveFlight}
						failure={flightError}
						close={() => setDeck(null)}
						shared={shared}
						dropShared={() => {
							setShared([]);
							if (shared.length) history.replaceState(null, '', location.pathname + '?layer=flight');
						}}
						startFarm={deck === 'farm'}
						now={now}
						prices={fresh ? prices : undefined}
						active={fresh ? active : []}
						overview={() => {
							setLayer('flight');
							setFocus(null);
							setDeck(null);
						}}
						visit={(s) => {
							choose(bodies.get(s.body)!);
							chooseNode(s.node, s.body);
							setLayer('flight');
							setDeck(null);
						}}
					/>
				)}
				<section className="scSpace" aria-label="Звёздная карта Системы Источника">
					<StarChartMap3D
						view={{
							path: layer === 'flight' ? path : [],
							focus,
							deimos:
								clocks.find((item) => item.info.id === 'cambion')?.cycle?.state === 'vome'
									? '#48dcff'
									: '#ff5516',
							duviri:
								spiralColors[clocks.find((item) => item.info.id === 'duviri')?.cycle?.state ?? ''] ??
								'#b889ff',
						}}
						markers={markers}
						filtered={layer !== 'system'}
						counts={new Map(Array.from(byBody, ([key]) => [key, eventsFor(key).length]))}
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
														<span>
															{flight.visited.includes(focus + '/' + place.name) ? '✓ ' : ''}
															{nameOf[place.name] ?? place.name}
															{layer === 'relic' &&
															focus &&
															filterDrops(focus).some((d) => d.node === place.name)
																? ' ◆'
																: ''}
														</span>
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
											<span>
												{picked.mode}
												{enemy ? ' · ' + (factionNames[enemy] ?? enemy) : ''}
											</span>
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
								<div className="scIntel">
									{station.has(stopKey) && (
										<div>
											<button
												aria-pressed={flight.plan.includes(stopKey)}
												onClick={() => {
													if (flight.plan.length >= 12 && !flight.plan.includes(stopKey)) {
														setDeck('plan');
														return;
													}
													saveFlight({
														...flight,
														plan: flight.plan.includes(stopKey)
															? flight.plan.filter((x) => x !== stopKey)
															: [...flight.plan, stopKey],
													});
												}}
											>
												{flight.plan.includes(stopKey) ? 'Убрать из плана' : '+ В план'}
											</button>
											<button
												aria-pressed={(flight.plan.includes(stopKey) ? flight.done : flight.visited).includes(
													stopKey
												)}
												onClick={() => {
													const remove = flight.plan.includes(stopKey)
														? flight.done.includes(stopKey)
														: flight.visited.includes(stopKey);
													saveFlight({
														...flight,
														done: remove
															? flight.done.filter((x) => x !== stopKey)
															: [...flight.done, stopKey],
														visited:
															remove && !flight.plan.includes(stopKey)
																? flight.visited.filter((x) => x !== stopKey)
																: [...flight.visited, stopKey],
													});
												}}
											>
												{(flight.plan.includes(stopKey) ? flight.done : flight.visited).includes(stopKey)
													? '✓ Пройдено'
													: 'Отметить прохождение'}
											</button>
										</div>
									)}
									{best && (
										<a href={withBase('/' + route(best.f, best.relic))}>
											{best.f.node} · {best.relic.id} · ≈ {Math.round(best.rate)} пл./ч ↗
										</a>
									)}
									{layer === 'standing' && current && current.info.id !== 'duviri' && (
										<strong>
											{current.info.hub} · {current.info.syndicate}
										</strong>
									)}
									{loot.length > 0 && (
										<div>
											{loot.map((r) => (
												<button
													key={r}
													aria-pressed={layer === 'materials' && r === resource}
													onClick={() => {
														setResource(r);
														setLayer('materials');
														setFocus(null);
													}}
												>
													{r}
												</button>
											))}
										</div>
									)}
									{rewards.length > 0 && (
										<details key={picked?.name} open={layer === 'relic'}>
											<summary>Реликвии · {rewards.length}</summary>
											{rewards.map((d, i) => (
												<button
													key={i}
													onClick={() => {
														setRelic(d.id);
														setLayer('relic');
														setFocus(null);
													}}
												>
													{d.id} · {d.rotation || 'награда'} · {d.chance}%
												</button>
											))}
										</details>
									)}
									{picked && (
										<NodeGuide
											node={picked.name + ' (' + destination.id + ')'}
											mode={picked.mode}
											enemy={enemy}
										/>
									)}
									{picked?.fissures.map((f) => (
										<a key={f.id} href={withBase('/' + route(f))}>
											{f.tier} · Подобрать реликвию ↗
										</a>
									))}
								</div>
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
									{!eventsFor(destination.id).length && (
										<p>
											{loading
												? 'Загрузка…'
												: !feed.direct && !world
													? 'Нет данных о разломах'
													: 'Подходящих разломов здесь нет'}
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
								: snapshot
									? 'Данные на ' + clock(snapshot?.stamp ?? now)
									: 'Обновить'}
					</button>
					{!focus ? (
						<span className="scLegend">
							<i />
							{layer === 'system' ? 'Разлом Бездны' : 'Слой · ' + layers[layer]}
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
					<Outside url="https://wiki.warframe.com/w/Resources">Ресурсы</Outside>
					<a href={withBase('/textures/origin/credits.txt')}>Текстуры и данные</a>
				</div>
			</footer>
		</>
	);
}
