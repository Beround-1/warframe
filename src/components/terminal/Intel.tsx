import { useState, useEffect } from 'react';
import { intel, schedule, type Intel } from '../../utils/operations';
import { parseWorldCycles, CYCLE_SEQUENCES, projectCycle, type WorldCycles, HOUR } from '../../utils/tenno';
import { type Model, countdown, route, date, modes } from './model';
import { Radio, Orbit } from 'lucide-react';
const names = {
	earth: 'Земля',
	vallis: 'Долина Сфер',
	cambion: 'Камбион',
	duviri: 'Дувири',
	zariman: 'Зариман',
};
const states: Record<string, string> = {
	day: 'День',
	night: 'Ночь',
	cold: 'Холод',
	warm: 'Тепло',
	fass: 'Фэз',
	vome: 'Воум',
	joy: 'Радость',
	anger: 'Гнев',
	fear: 'Страх',
	sorrow: 'Печаль',
	envy: 'Зависть',
	corpus: 'Корпус',
	grineer: 'Гринир',
};
export function Cycles({ m, cycles }: { m: Model; cycles?: WorldCycles }) {
	const list = Object.entries(names).map(([key, name]) => {
		const id = key as keyof typeof names;
		const c = projectCycle(m.world?.cycles?.[id] ?? cycles?.[id], CYCLE_SEQUENCES[id], m.now);
		return { name, state: c?.state, end: c?.expiry };
	});
	list.unshift({ name: 'Цетус', state: m.cetus?.isDay ? 'day' : 'night', end: m.cetus?.expiry });
	return (
		<div className="opCycles">
			{list.map((c) => (
				<div key={c.name}>
					{c.name}
					<strong>{c.end && c.state ? states[c.state] : '—'}</strong>
					<time>{c.end ? countdown(c.end, m.now) : '—'}</time>
				</div>
			))}
		</div>
	);
}
export function useIntel() {
	const [data, set] = useState<Intel>(),
		[error, fail] = useState(false),
		[cycles, update] = useState<WorldCycles>();
	const [forecast, predict] = useState<ReturnType<typeof schedule>>([]);
	useEffect(() => {
		const ctrl = new AbortController();
		async function refresh() {
			try {
				const res = await fetch('https://api.warframestat.us/pc', {
					signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(12000)]),
				});
				if (!res.ok) throw Error();
				const raw = await res.json();
				if (ctrl.signal.aborted) return;
				set(intel(raw, Date.now()));
				update(parseWorldCycles(raw));
				fail(false);
			} catch {
				if (!ctrl.signal.aborted) fail(true);
			}
		}
		void refresh();
		const timer = setInterval(refresh, 180000);
		return () => {
			clearInterval(timer);
			ctrl.abort();
		};
	}, []);
	useEffect(() => {
		const ctrl = new AbortController();
		async function load() {
			try {
				const [r, { default: db }] = await Promise.all([
					fetch('https://browse.wf/arbys.txt', {
						signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(16000)]),
					}),
					import('../../../server/nodes.json'),
				]);
				if (r.ok) predict(schedule(await r.text(), db.nodes, Date.now()));
			} catch {
				/* The hourly forecast is optional. */
			}
		}
		void load();
		const timer = setInterval(load, 12 * HOUR);
		return () => {
			clearInterval(timer);
			ctrl.abort();
		};
	}, []);
	return { data, error, cycles, forecast };
}
export function Dispatch({ m, feed }: { m: Model; feed: ReturnType<typeof useIntel> }) {
	const { data, error, forecast } = feed;
	const [tab, choose] = useState('Вылазка');
	const groups = ['Вылазка', 'Арбитраж', 'Вторжения', 'Ночная Волна', 'События'];
	let events = data?.groups[tab]?.filter((x) => !x.end || x.end > m.now) ?? [];
	if (tab === 'Арбитраж' && !events.length)
		events = forecast.filter((x) => x.end > m.now && x.end - HOUR <= m.now);
	return (
		<>
			<section>
				<h2>
					<Radio /> Сводка системы
				</h2>
				<div className="opTabs">
					{groups.map((g) => (
						<button key={g} aria-pressed={g === tab} onClick={() => choose(g)}>
							{g}
						</button>
					))}
				</div>
				{events.map((x, i) => (
					<div className="opRow" key={i}>
						<div>
							<b>{x.title}</b>
							<small>{x.detail}</small>
						</div>
						{x.end && <time>{countdown(x.end, m.now)}</time>}
					</div>
				))}
				{!events.length && (
					<p>
						{!data && !error
							? 'Синхронизация…'
							: tab === 'Арбитраж' || !data
								? 'Нет подтверждённых данных'
								: 'Нет активных записей в сводке'}
					</p>
				)}
				<small>
					{error ? 'Нет связи с WFCD. ' : ''}
					{data &&
						(m.now - data.stamp > 900000 ? 'Снимок устарел · ' : '') +
							'WFCD · ' +
							date(data.stamp, true)}{' '}
					{tab === 'Арбитраж' && (
						<a href="https://browse.wf/arbys" target="_blank" rel="noreferrer">
							Расписание ↗
						</a>
					)}
				</small>
			</section>
			<section>
				<h2>
					<Orbit /> Разломы Бездны · {m.routes.length}
				</h2>
				{(m.stale || m.error) && <p>Данные устарели. Проверь миссии в игре.</p>}
				<div className="opScroll">
					{[...m.routes]
						.sort((a, b) => a.f.expiresAt - b.f.expiresAt)
						.map(({ f }) => (
							<a className="opRow" key={f.id} href={route(f)}>
								<div>
									<b>
										{f.tier} · {f.node}
									</b>
									<small>
										{f.mission} · {modes[f.mode]}
									</small>
								</div>
								<time>{countdown(f.expiresAt, m.now)}</time>
							</a>
						))}
				</div>
				{!m.routes.length && <p>{m.loading ? 'Синхронизация…' : 'Нет доступных разломов'}</p>}
			</section>
		</>
	);
}
