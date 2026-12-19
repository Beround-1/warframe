import { useState, useRef, useEffect, type SyntheticEvent } from 'react';
import { Orbit, Users, Castle, Aperture, Layers, Contact, Bell, Send, ArrowLeft } from 'lucide-react';
import { relayState, tabs, api, goals, platforms, languages, type State, type Message } from '../utils/relay';
import { localPerson } from '../utils/tennoCloud';

import { Guilds, Community } from './RelayGroups';
export type Action = (action: string, args?: Record<string, unknown>) => Promise<boolean>;
const params = new URLSearchParams(typeof window === 'undefined' ? '' : location.search);
const icons = [Orbit, Users, Castle, Aperture, Layers, Contact, Bell];
const date = (n: number) =>
	new Date(n).toLocaleString('ru', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export function Composer({
	submit,
	label = 'Отправить',
}: {
	submit: (text: string) => Promise<boolean>;
	label?: string;
}) {
	const [text, type] = useState('');
	async function send(e: SyntheticEvent) {
		e.preventDefault();
		if (text.trim() && (await submit(text))) type('');
	}
	return (
		<form onSubmit={send} className="composer">
			<input
				maxLength={300}
				required
				aria-label={label}
				placeholder={label + '…'}
				value={text}
				onChange={(e) => type(e.target.value)}
			/>
			<button className="bright" title={label}>
				<Send />
			</button>
		</form>
	);
}
export function Chat({ s, act, dm = '', team = 0 }: { s: State; act: Action; dm?: string; team?: number }) {
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
	}, [s.chat.at(-1)?.id]);
	return (
		<section className="chat box">
			<small>{dm ? 'Личная связь · ' + dm : team ? 'Канал группы' : 'Общий канал'}</small>
			<div ref={ref} className="log">
				{s.chat.map((m) => (
					<Line key={m.id} m={m} mine={m.author === s.me} act={act} />
				))}
				{!s.chat.length && <p>Здесь пока тихо. Напиши первым.</p>}
			</div>
			<Composer submit={(text) => act('message', { text, target: dm, id: team })} />
		</section>
	);
}
export function Line({ m, mine, act }: { m: Message; mine: boolean; act: Action }) {
	return (
		<p>
			<b>{m.author}</b> <time>{date(m.at)}</time>{' '}
			{mine && (
				<button className="bare" aria-label="Удалить сообщение" onClick={() => act('erase', { id: m.id })}>
					×
				</button>
			)}
			<br />
			{m.text}
		</p>
	);
}
function Hall({ s, frame, select }: { s: State; frame: string; select: (name: string) => void }) {
	const [failed, fail] = useState(false),
		ref = useRef<HTMLCanvasElement>(null);
	const [page, turn] = useState(0);
	const others = s.people.filter((p) => p.online);
	const start = page * 3 < others.length ? page * 3 : 0;
	const lineup = [{ name: s.me || 'Гость', frame }, ...others.slice(start, start + 3)];
	const key = JSON.stringify(lineup.map((x) => [x.name, x.frame]));
	useEffect(() => {
		let alive = true,
			dispose: (() => void) | undefined;
		import('./relayHall')
			.then(({ hall }) => {
				if (alive && ref.current) dispose = hall(ref.current, lineup, select, () => fail(true));
			})
			.catch(() => fail(true));
		return () => {
			alive = false;
			dispose?.();
		};
	}, [key]);
	return (
		<div className="hangar">
			<canvas ref={ref} aria-label="3D-зал Реле" />
			<div className="hallTitle">
				<small>СТАНЦИЯ 07　 /　 ЗЕМЛЯ</small>
				<h1>Реле Тэнно</h1>
			</div>
			<div className="lineup">
				{lineup.map((p, i) => (
					<button key={i} onClick={() => select(p.name)}>
						<img alt="" src={'/portraits/' + p.frame + '.webp'} />
						{i ? p.name : 'Ты'}
					</button>
				))}
				{others.length > 3 && (
					<button onClick={() => turn(start + 3 >= others.length ? 0 : page + 1)}>Далее →</button>
				)}
			</div>
			<span>{failed ? 'Упрощённый режим' : 'Перетащи для обзора · Двойной клик для сброса'}</span>
		</div>
	);
}
export function Choice({
	values,
	value,
	onChange,
	all,
	label,
}: {
	values: string[];
	value: string;
	onChange: (s: string) => void;
	all?: string;
	label: string;
}) {
	return (
		<select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
			{all && <option value="">{all}</option>}
			{values.map((x) => (
				<option key={x}>{x}</option>
			))}
		</select>
	);
}
export default function Relay() {
	const [s, set] = useState<State>(),
		[err, say] = useState(''),
		[tab, go] = useState(
			tabs.findIndex((_, i) => String(i) === params.get('tab')) < 0 ? 0 : Number(params.get('tab'))
		);
	const [dm, talk] = useState(''),
		[team, channel] = useState(0),
		[name, find] = useState(''),
		[goal, mission] = useState(goals.includes(params.get('goal') || '') ? params.get('goal')! : '');
	const [platform, device] = useState(''),
		[lang, language] = useState(''),
		[frame] = useState(() => localPerson().frame);
	const [filter, choose] = useState(params.get('frame') || ''),
		[sort, order] = useState(params.get('sort') || 'new'),
		[offset, page] = useState(0);
	const [live, present] = useState(false),
		[busy, wait] = useState(false);
	const version = useRef(0),
		lock = useRef(false);
	const query = new URLSearchParams({
		dm: tab === 5 ? dm : '',
		team: tab === 1 || tab === 2 ? String(team) : '',
		kind: tab === 4 ? 'kit' : 'look',
		frame: filter,
		sort,
		offset: String(offset),
	}).toString();
	const latest = useRef(query);
	latest.current = query;
	const [loaded, loadedQuery] = useState('');
	const account = useRef<string | undefined>(undefined);
	async function refresh() {
		const fetching = latest.current;
		const v = ++version.current;
		try {
			const next = await relayState(new URLSearchParams(latest.current));
			if (v === version.current) {
				if (account.current !== undefined && account.current !== next.me) {
					location.reload();
					return;
				}
				if (
					account.current === undefined &&
					next.online &&
					sessionStorage.getItem('relay-active') === next.me
				)
					present(true);
				account.current = next.me;
				loadedQuery(fetching);
				set(next);
			}
		} catch {
			if (v === version.current) say('Связь прервана. Повторяю запрос…');
		}
	}
	useEffect(() => {
		refresh();
		const timer = setInterval(() => {
			if (!document.hidden) refresh();
		}, 6000);
		return () => {
			clearInterval(timer);
			version.current++;
		};
	}, [query]);
	const act: Action = async (action, args = {}) => {
		if (lock.current) return false;
		lock.current = true;
		if (action !== 'pulse') wait(true);
		say('');
		try {
			const r = await fetch(api, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ ...args, action, handle: s?.me }),
			});
			if (!r.ok) throw Error((await r.json()).error);
			if (action === 'enter') {
				present(true);
				sessionStorage.setItem('relay-active', s!.me);
			}
			if (action === 'away') {
				present(false);
				sessionStorage.removeItem('relay-active');
				localStorage.setItem('relay-off', s!.me + ':' + Date.now());
			}
			if (action !== 'pulse') await refresh();
			return true;
		} catch (e) {
			say(e instanceof Error ? e.message : 'Ошибка связи');
			return false;
		} finally {
			lock.current = false;
			wait(false);
		}
	};
	useEffect(() => {
		if (!live) return;
		const stop = (e: StorageEvent) => {
			if (e.key === 'relay-off' && e.newValue?.startsWith(s?.me + ':')) present(false);
		};
		window.addEventListener('storage', stop);
		const timer = setInterval(() => {
			if (!document.hidden) act('pulse', { frame });
		}, 30000);
		return () => {
			clearInterval(timer);
			window.removeEventListener('storage', stop);
		};
	}, [live, s?.me]);
	function open(i: number) {
		talk('');
		channel(0);
		go(i);
		choose('');
		page(0);
		order('new');
		find('');
		say('');
		history.replaceState(null, '', '?tab=' + i);
	}
	function select(person: string) {
		if (person === s?.me || person === 'Гость') return;
		open(5);
		find(person);
	}
	const people = s?.people.filter((p) => p.name.toLowerCase().includes(name.trim().toLowerCase())) || [];
	const joined = s?.joined,
		unread = s?.notes.filter((n) => !n.seen).length || 0;
	const safe = s && loaded !== query ? { ...s, chat: [], posts: [] } : s;
	const group = s?.teams.find((t) => t.id === team && t.members.some((m) => m.name === s.me));
	const peer = s?.people.find((p) => p.name === dm && p.friend);
	return (
		<main className="relay">
			<header>
				<a href="/#orbiter">
					<ArrowLeft /> TENNO OS
				</a>
				<strong>
					RELAY <i>07</i>
				</strong>
				<a href="/profile/">{s?.me ? '@' + s.me : 'Профиль'}</a>
			</header>
			<nav>
				{tabs.map((x, i) => {
					const Icon = icons[i];
					return (
						<button key={x} aria-pressed={tab === i} onClick={() => open(i)}>
							<Icon />
							{x}
							{i === 6 && !!unread && <b>{unread}</b>}
						</button>
					);
				})}
			</nav>
			{err && (
				<div role="alert">
					{err}
					<button onClick={() => say('')}>×</button>
				</div>
			)}
			{!s ? (
				<p>Подключение к станции…</p>
			) : (
				<>
					<div className="status">
						<small>●　{Number(s.online) + s.people.filter((p) => p.online).length} в зале</small>
						{!s.me ? (
							<a href="/profile/#cloud">Войти или создать профиль ↗</a>
						) : live ? (
							<button onClick={() => act('away')}>Скрыть присутствие</button>
						) : (
							<>
								<span>
									{joined
										? 'Статус не обновляется в этой вкладке'
										: 'Вход откроет другим твой логин и выбранный варфрейм'}
								</span>
								<button className="bright" onClick={() => act('enter', { frame })}>
									Войти в Реле
								</button>
							</>
						)}
					</div>
					<fieldset disabled={busy}>
						{tab === 0 && (
							<div className="split">
								<Hall s={safe!} frame={frame} select={select} />
								{joined ? (
									<Chat act={act} s={safe!} />
								) : (
									<section className="box welcome">
										<small>СВЯЗЬ С ТЭННО</small>
										<h2>Собери свой отряд</h2>
										<p>Найди напарников, познакомься с кланами или загляни на конкурс образов.</p>
										<button className="bright" onClick={() => open(1)}>
											Открыть отряды →
										</button>
										<button onClick={() => open(3)}>Fashion Frame</button>
										<p>Общий чат доступен после входа в Реле.</p>
									</section>
								)}
							</div>
						)}
						{tab === 0 && (
							<div className="grid">
								{[1, 2, 3, 4].map((i) => (
									<button className="portal" key={i} onClick={() => open(i)}>
										<small>0{i} /</small>
										{tabs[i]} ↗
									</button>
								))}
							</div>
						)}
						{(tab === 1 || tab === 2) && (
							<>
								{tab === 1 && (
									<div className="row">
										<Choice label="Цель" values={goals} all="Все цели" value={goal} onChange={mission} />
										<Choice
											label="Платформа"
											values={platforms}
											all="Все платформы"
											value={platform}
											onChange={device}
										/>
										<Choice
											label="Язык"
											values={languages}
											all="Все языки"
											value={lang}
											onChange={language}
										/>
									</div>
								)}
								{group && (
									<>
										<button onClick={() => channel(0)}>Закрыть канал · {group.title}</button>
										<Chat key={team} act={act} s={safe!} team={team} />
									</>
								)}
								<Guilds
									key={tab}
									s={safe!}
									act={act}
									clan={tab === 2}
									channel={channel}
									goal={goal}
									platform={platform}
									lang={lang}
								/>
							</>
						)}
						{(tab === 3 || tab === 4) && (
							<Community
								key={tab}
								s={safe!}
								act={act}
								kit={tab === 4}
								sort={sort}
								filter={filter}
								order={(x) => {
									page(0);
									order(x);
								}}
								choose={(x) => {
									page(0);
									choose(x);
								}}
								offset={offset}
								page={page}
								select={select}
							/>
						)}
						{tab === 5 && (
							<div className="split">
								<section className="box">
									<h2>Тэнно на станции</h2>
									<input placeholder="Поиск по логину" value={name} onChange={(e) => find(e.target.value)} />
									{s.blocked.map((target) => (
										<button key={target} onClick={() => act('unblock', { target })}>
											Разблокировать {target}
										</button>
									))}
									{!people.length && <p>Никого не найдено. Здесь появятся участники Реле.</p>}
									{people.slice(0, 100).map((p) => {
										const target = p.name;
										return (
											<div key={target} className="person">
												<img src={'/portraits/' + p.frame + '.webp'} alt="" />
												<div>
													<b>{target}</b> · {p.online ? 'В зале' : 'Не в сети'} {p.friend ? '· Друг' : ''}
													{joined && (
														<div className="row">
															{!!p.friend && <button onClick={() => talk(target)}>Написать</button>}
															{!p.outgoing && (
																<button onClick={() => act('friend', { target })}>
																	{p.incoming ? 'Принять заявку' : 'В друзья'}
																</button>
															)}
															{!!(p.incoming || p.outgoing) && (
																<button onClick={() => act('remove', { target })}>
																	{p.friend ? 'Удалить из друзей' : p.incoming ? 'Отклонить' : 'Отозвать'}
																</button>
															)}
															<button onClick={() => act('follow', { target })}>
																{p.following ? 'Отписаться' : 'Подписаться'}
															</button>
															<button
																onClick={() => {
																	if (confirm('Заблокировать ' + target + ' и удалить из друзей?'))
																		act('block', { target });
																}}
															>
																Блокировать
															</button>
														</div>
													)}
												</div>
											</div>
										);
									})}
								</section>
								{peer ? (
									<Chat s={safe!} key={dm} dm={dm} act={act} />
								) : (
									<section className="box">
										<small>ЛИЧНЫЙ КАНАЛ</small>
										<h2>Сообщения</h2>
										<p>Выбери друга, чтобы открыть переписку.</p>
									</section>
								)}
							</div>
						)}
						{tab === 6 && (
							<section className="box">
								<h2>Центр уведомлений</h2>
								{!!unread && (
									<button onClick={() => act('seen', { id: s.notes[0].id })}>Прочитать все</button>
								)}
								{!s.notes.length && <p>Новых событий пока нет.</p>}
								{s.notes.map((n) => (
									<button
										className="note"
										key={n.id}
										onClick={() => {
											open(n.tab);
											if (n.tab === 5) {
												find(n.author);
												talk(n.author);
											}
											if (n.tab === 3 && !n.author) order('contest');
										}}
									>
										{n.seen ? '' : '● '}
										{n.author}　{n.text} <time>{date(n.at)}</time>
									</button>
								))}
							</section>
						)}
					</fieldset>
				</>
			)}
		</main>
	);
}
