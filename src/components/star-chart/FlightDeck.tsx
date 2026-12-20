import { useEffect, useRef, useState } from 'react';
import { ChevronUp, ChevronDown, Copy, X, Check, Plus, Navigation, MapPin } from 'lucide-react';
import { stops, station, maxStops, suggestions, type Flight, type Stop } from './flight';
import { minutes, countdown, route } from '../terminal/model';
import { profitable, type valuations } from './layers';
import type { Fissure } from '../../utils/fissures';
import { withBase } from '../../utils/url';
export function FlightDeck({
	data,
	failure,
	save,
	close,
	visit,
	overview,
	now,
	active,
	prices,
	shared,
	dropShared,
	startFarm,
}: {
	data: Flight;
	failure: boolean;
	save: (d: Flight) => boolean;
	close: () => void;
	visit: (s: Stop) => void;
	overview: () => void;
	now: number;
	active: Fissure[];
	prices?: ReturnType<typeof valuations>;
	shared: string[];
	dropShared: () => void;
	startFarm: boolean;
}) {
	const ref = useRef<HTMLDialogElement>(null);
	const [budget, time] = useState(30),
		[q, search] = useState(''),
		[tab, open] = useState(startFarm ? 2 : 0),
		[message, say] = useState('');
	useEffect(() => {
		const el = ref.current!;
		el.showModal();
		return () => el.close();
	}, []);
	const { plan, done, visited } = data;
	const next = plan.find((k) => !done.includes(k));
	const options = stops.filter((s) =>
		[s.world, s.node, s.label, s.body, s.mode]
			.join(' ')
			.toLowerCase()
			.replaceAll('ё', 'е')
			.includes(q.trim().toLowerCase().replaceAll('ё', 'е'))
	);
	const picks = prices ? suggestions(profitable(active, prices, now, minutes), now, minutes, budget) : [];
	function change(p: string[]) {
		if (p.length > maxStops) {
			say('В маршруте уже 12 узлов.');
			return;
		}
		if (save({ ...data, plan: p })) say('');
	}
	function toggle(id: string) {
		const complete = !done.includes(id);
		save({
			...data,
			done: complete ? [...done, id] : done.filter((x) => x !== id),
			visited: complete ? [...visited, id] : visited,
		});
	}
	function shift(i: number, d: number) {
		const list = plan.slice();
		list.splice(i, 1);
		list.splice(i + d, 0, plan[i]);
		change(list);
	}
	function replace(ids: string[]) {
		if (plan.length && !confirm('Заменить текущий маршрут? Прогресс по системе сохранится.')) return;
		if (save({ ...data, plan: ids, done: [] })) {
			open(0);
			say('Маршрут сохранён на устройстве.');
			dropShared();
		}
	}
	async function share() {
		const link = new URL(location.pathname, location.origin);
		link.searchParams.set('layer', 'flight');
		plan.forEach((k) => link.searchParams.append('stop', k));
		try {
			await navigator.clipboard.writeText(link.href);
			say('Ссылка на список узлов скопирована.');
		} catch {
			prompt('Ссылка на маршрут', link.href);
		}
	}
	return (
		<dialog
			className="flightDeck"
			ref={ref}
			onCancel={close}
			onClick={(e) => {
				if (e.target === ref.current) close();
			}}
		>
			<div>
				<header>
					<div>
						<small>НАВИГАЦИЯ　 /　 TENNO OS</small>
						<h2>План вылета</h2>
					</div>
					<button aria-label="Закрыть план" onClick={close}>
						<X />
					</button>
				</header>
				<p>
					Отмечено в системе · {visited.length} из {stops.length} узлов
				</p>
				<progress max={stops.length} value={visited.length} />
				{!!shared.length && (
					<section>
						<b>Входящий маршрут · {shared.length}</b>
						<p>{shared.map((k) => station.get(k)!.label).join(' → ')}</p>
						<button onClick={() => replace(shared)}>Принять маршрут</button>
						<button onClick={dropShared}>Отклонить</button>
					</section>
				)}
				<nav>
					{['Маршрут · ' + done.length + '/' + plan.length, 'Узлы', 'VEX · фарм'].map((t, i) => (
						<button
							key={i}
							aria-pressed={tab === i}
							onClick={() => {
								open(i);
								say('');
							}}
						>
							{t}
						</button>
					))}
				</nav>
				{failure && <p role="alert">Не удалось сохранить изменения на устройстве.</p>}
				{message && <p role="status">{message}</p>}
				{tab === 0 && (
					<>
						{!plan.length ? (
							<section>
								<h3>Куда летим?</h3>
								<p>
									Собери цепочку до 12 миссий или подбери разломы по времени. Золотая линия на карте
									показывает порядок посещения.
								</p>
								<button className="launch" onClick={() => open(1)}>
									Выбрать узлы
								</button>
							</section>
						) : (
							<>
								<div className="flyActions">
									<button
										className="launch"
										onClick={() => (next ? visit(station.get(next)!) : save({ ...data, done: [] }))}
									>
										<Navigation />
										{next ? 'К следующему узлу' : 'Начать заново'}
									</button>
									<button onClick={overview}>На карте</button>
									<button title="Скопировать ссылку" aria-label="Скопировать ссылку" onClick={share}>
										<Copy />
									</button>
								</div>
								{plan.map((k, i) => {
									const s = station.get(k)!;
									const event = active.find((f) => f.node === s.node + ' (' + s.body + ')');
									return (
										<div className="flightRow" key={k}>
											<button
												aria-label={'Пройдено · ' + s.label}
												aria-pressed={done.includes(k)}
												onClick={() => toggle(k)}
											>
												{done.includes(k) ? <Check /> : i + 1}
											</button>
											<button className="flyName" onClick={() => visit(s)}>
												{s.label}
												<small>
													{s.world} · {s.mode}
												</small>
												{event && (
													<small>
														{event.tier} · {countdown(event.expiresAt, now)}
													</small>
												)}
											</button>
											<button disabled={!i} aria-label="Поднять" onClick={() => shift(i, -1)}>
												<ChevronUp />
											</button>
											<button
												disabled={i === plan.length - 1}
												aria-label="Опустить"
												onClick={() => shift(i, 1)}
											>
												<ChevronDown />
											</button>
											<button
												aria-label={'Убрать ' + s.label}
												onClick={() => change(plan.filter((x) => x !== k))}
											>
												<X />
											</button>
										</div>
									);
								})}
								<p>Список вылетов не проверяет игровые условия доступа. Прогресс отмечается вручную.</p>
								<button onClick={() => open(1)}>Добавить узлы</button>{' '}
								<button onClick={() => replace([])}>Очистить план</button>
							</>
						)}
					</>
				)}
				{tab === 1 && (
					<>
						<input
							value={q}
							onChange={(e) => search(e.target.value)}
							aria-label="Фильтр узлов"
							placeholder="Планета, узел или тип миссии"
						/>
						<p>
							Найдено · {options.length}　/　В плане · {plan.length} из 12
						</p>
						{options.map((s) => (
							<div key={s.id} className="flightRow">
								<button className="flyName" onClick={() => visit(s)}>
									{s.label}
									<small>
										{s.world} · {s.mode}
									</small>
								</button>
								<button
									title="Пройдено в системе"
									aria-label={'Освоено · ' + s.label}
									aria-pressed={visited.includes(s.id)}
									onClick={() =>
										save({
											...data,
											visited: visited.includes(s.id)
												? visited.filter((k) => k !== s.id)
												: [...visited, s.id],
											done: visited.includes(s.id) ? done.filter((k) => k !== s.id) : done,
										})
									}
								>
									<Check />
								</button>
								<button
									aria-label={'В план · ' + s.label}
									aria-pressed={plan.includes(s.id)}
									onClick={() =>
										change(plan.includes(s.id) ? plan.filter((k) => k !== s.id) : [...plan, s.id])
									}
								>
									{plan.includes(s.id) ? <X /> : <Plus />}
								</button>
							</div>
						))}
					</>
				)}
				{tab === 2 && (
					<>
						<div className="flyActions">
							{[15, 30, 45, 60].map((n) => (
								<button aria-pressed={budget === n} key={n} onClick={() => time(n)}>
									{n} мин
								</button>
							))}
						</div>
						<p>
							По одному заходу на узел в порядке доходности с учётом закрытия разломов. Соло, нетронутые
							реликвии, без времени на добычу и торговлю. Цены ·{' '}
							{!prices
								? 'ожидание свежих данных'
								: prices.reference
									? 'резерв WFInfo'
									: 'закрытые ордера за сутки'}
							.
						</p>
						{picks.length ? (
							<>
								<h3>
									≈ {Math.round(picks.reduce((s, p) => s + p.ev, 0))} пл. за{' '}
									{picks.reduce((s, p) => s + p.duration, 0)} мин
								</h3>
								<p>Оценка наград. Проверь запас реликвий. В план попадут только узлы.</p>
								<button className="launch" onClick={() => replace(picks.map((x) => x.stop.id))}>
									Принять план VEX
								</button>
								{picks.map(({ stop, duration, ev, entry }) => (
									<div key={stop.id} className="flightRow">
										<button aria-label={'Показать ' + stop.label} onClick={() => visit(stop)}>
											<MapPin />
										</button>
										<a className="flyName" href={withBase('/' + route(entry.f, entry.relic))}>
											{stop.label} · {entry.relic.id} ↗
											<small>
												{stop.world} · {duration} мин · осталось {countdown(entry.f.expiresAt, now)}
											</small>
										</a>
										<b>≈ {Math.round(ev)} пл.</b>
									</div>
								))}
							</>
						) : (
							<p>Нет подходящих разломов со свежими данными и полной оценкой наград.</p>
						)}
					</>
				)}
			</div>
		</dialog>
	);
}
