import { useEffect, useRef, useState } from 'react';
import {
	Users,
	AudioLines,
	VolumeOff,
	Pause,
	Play,
	ArrowRight,
	LayoutDashboard,
	Crosshair,
	Orbit,
	ChartNoAxesCombined,
	Layers,
	BriefcaseBusiness,
	Store,
	BookOpen,
	Shield,
	Sun,
	Moon,
	ChevronLeft,
	ChevronRight,
	Sparkles,
} from 'lucide-react';
import { Emblem } from './Atoms';
import { type Model, route, countdown, num } from './model';
import { withBase } from '../../utils/url';
import '../../styles/orbiter.css';

const destinations = [
	['#ops', 'Штаб', Crosshair],
	['#farm', 'Разломы', Orbit],
	['#market/pro', 'Рынок', ChartNoAxesCombined],
	['#builds', 'Сборки', Layers],
	['#desk', 'Мой план', BriefcaseBusiness],
	['#baro', 'Баро', Store],
	['/glyphs/', 'Глифы', Sparkles],
	['/wiki/', 'Кодекс', BookOpen],
] as const;
import { roster, themes, identity, profileKey } from '../../utils/profile';
const starters = ['Excalibur', 'Mag', 'Volt'];
const frames = [...starters, ...roster.map((x) => x.name).filter((x) => !starters.includes(x))];
function readIdentity() {
	try {
		return identity(JSON.parse(localStorage.getItem(profileKey) || '{}'));
	} catch {
		return identity();
	}
}
function engine() {
	const audio = new AudioContext();
	const output = audio.createGain();
	output.gain.value = 0;
	output.connect(audio.destination);
	for (const hz of [54, 54.4, 81, 108.2]) {
		const tone = audio.createOscillator();
		tone.frequency.value = hz;
		tone.connect(output);
		tone.start();
	}
	const visibility = () => output.gain.setTargetAtTime(document.hidden ? 0 : 0.024, audio.currentTime, 0.25);
	visibility();
	document.addEventListener('visibilitychange', visibility);
	return () => {
		document.removeEventListener('visibilitychange', visibility);
		output.gain.setTargetAtTime(0, audio.currentTime, 0.025);
		setTimeout(() => void audio.close(), 180);
	};
}
export function Orbiter({ m }: { m: Model }) {
	const stage = useRef<HTMLDivElement>(null);
	const travel = useRef(0);
	function depart(e: React.MouseEvent<HTMLAnchorElement>) {
		if (paused || !scene.current || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.button !== 0)
			return;
		e.preventDefault();
		if (travel.current) return;
		const url = e.currentTarget.href;
		scene.current.approach(!e.currentTarget.classList.contains('bridgeMap'));
		stage.current?.classList.add('departing');
		travel.current = window.setTimeout(() => location.assign(url), 440);
	}
	const [sound, setSound] = useState(false);
	const [paused, setPaused] = useState(
		() =>
			matchMedia('(prefers-reduced-motion: reduce)').matches ||
			document.documentElement.dataset.wfMotion === 'off'
	);
	const [frame, choose] = useState(() => {
		try {
			return Math.max(0, frames.indexOf(localStorage.getItem('tenno-pilot') || ''));
		} catch {
			return 0;
		}
	});
	const [fallback, setFallback] = useState(false);
	const pilot = frames[frame];
	const slug = roster.find((x) => x.name === pilot)!.slug;
	const [person] = useState(readIdentity);
	const [, accent, gold, angle] = themes[person.theme];
	const scene = useRef<ReturnType<typeof import('./bridgeScene').mountBridge> | null>(null);
	useEffect(() => {
		let alive = true;
		function restore() {
			if (!travel.current) return;
			travel.current = 0;
			scene.current?.resetView();
			stage.current?.classList.remove('departing');
		}
		window.addEventListener('pageshow', restore);
		import('./bridgeScene')
			.then(({ mountBridge }) => {
				if (!alive || !stage.current) return;
				const el = stage.current;
				scene.current = mountBridge(el, () => setFallback(true));
			})
			.catch(() => {
				if (alive) setFallback(true);
			});
		return () => {
			alive = false;
			window.removeEventListener('pageshow', restore);
			clearTimeout(travel.current);
			scene.current?.dispose();
			scene.current = null;
		};
	}, []);
	useEffect(() => {
		try {
			localStorage.setItem('tenno-pilot', pilot);
		} catch {}
		scene.current?.select(slug);
	}, [pilot, slug]);
	useEffect(() => {
		scene.current?.pause(paused);
	}, [paused]);
	useEffect(() => {
		if (sound) return engine();
	}, [sound]);
	const best = m.routes.find(
		(r) => r.ready && (m.person.mode === 'all' || r.f.mode === m.person.mode) && r.f.expiresAt > m.now
	);
	const cetus = m.cetus;
	const cycle = cetus?.isDay ? <Sun /> : <Moon />;
	return (
		<main className="bridge" style={{ '--ice': accent, '--gold': gold } as React.CSSProperties}>
			<header>
				<div className="bridgeLogo">
					<Emblem />
					TENNO <b>OS</b>
				</div>
				<a className="bridgeProfile relayLink" href={withBase('/relay/')} aria-label="Реле" title="Реле">
					<Users />
					<span>Реле</span>
				</a>
				<a
					className="bridgeProfile"
					href={withBase('/profile/')}
					aria-label="Профиль Тэнно"
					title="Профиль Тэнно"
				>
					<img alt="" src={withBase('/portraits/' + person.avatar + '.webp')} />
					<span>Профиль</span>
				</a>
				{cetus && (
					<span className="cycle">
						{cycle} Цетус · {cetus.isDay ? 'День' : 'Ночь'} <b>{countdown(cetus.expiry, m.now)}</b>
					</span>
				)}
				<button
					aria-label="Звук двигателя"
					title="Звук двигателя"
					aria-pressed={sound}
					onClick={() => setSound(!sound)}
				>
					{sound ? <AudioLines /> : <VolumeOff />}
				</button>
				<button
					aria-label={paused ? 'Включить движение' : 'Остановить движение'}
					title={paused ? 'Включить движение' : 'Остановить движение'}
					onClick={() => setPaused(!paused)}
				>
					{paused ? <Play /> : <Pause />}
				</button>
				<a
					className="classic"
					href="#today"
					onClick={() => {
						try {
							localStorage.setItem('tenno-classic', '1');
						} catch {}
					}}
				>
					<LayoutDashboard />
					Терминал
				</a>
			</header>
			<div
				className="viewport"
				ref={stage}
				data-paused={paused}
				data-pilot={slug}
				data-light={person.light}
				data-accent={person.theme ? accent : undefined}
			>
				<div
					className="panorama"
					style={{
						filter: 'hue-rotate(' + angle + 'deg) brightness(' + person.light + ')',
						backgroundImage: 'url(' + withBase('/bridge.webp') + ')',
					}}
				/>
				<canvas aria-hidden="true" />
				<section className="brief">
					<span className="location">{person.name.slice(0, 15)} · Земля</span>
					<h1>Орбитер</h1>
					<div className="mission">
						<small>
							{m.loading ? 'Синхронизация…' : best ? 'Разлом · ' + best.best?.r.id : 'Система Источника'}
						</small>
						<strong>{best ? best.f.mission + ' · ' + best.f.node : 'Сегодня в Warframe'}</strong>
						{best && (
							<span>
								≈ {num(best.rate, 0)} пл./ч <i /> {countdown(best.f.expiresAt, m.now)}
							</span>
						)}
					</div>
					<a className="fly" href={best ? route(best.f, best.best?.r) : '#farm'}>
						{best ? 'К маршруту' : 'К разломам'}
						<ArrowRight />
					</a>
				</section>
				<a onClick={depart} className="hotspot bridgeMap" href={withBase('/star-chart/')}>
					<Crosshair />
					Звёздная карта
				</a>
				<div className="pilot">
					<a onClick={depart} className="hotspot" href={withBase('/arsenal/?frame=' + slug)}>
						<Shield />
						Арсенал
					</a>
					<div>
						<button
							aria-label="Предыдущий варфрейм"
							onClick={() => choose((frame + frames.length - 1) % frames.length)}
						>
							<ChevronLeft />
						</button>
						<span aria-live="polite">{pilot}</span>
						<button aria-label="Следующий варфрейм" onClick={() => choose((frame + 1) % frames.length)}>
							<ChevronRight />
						</button>
					</div>
				</div>
				{fallback && <span className="no3d">Упрощённый вид</span>}
			</div>
			<nav aria-label="Разделы Орбитера">
				{destinations.map(([url, title, Icon]) => (
					<a href={withBase(url)} key={url}>
						<Icon />
						{title}
					</a>
				))}
			</nav>
		</main>
	);
}
