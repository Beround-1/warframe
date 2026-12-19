import { useState } from 'react';
import { Choice, Composer, Line, type Action } from './Relay';
import {
	crests,
	colors,
	goals,
	platforms,
	languages,
	themes,
	week,
	type State,
	type Post,
} from '../utils/relay';
import { frames, restoreKit, computeStats } from '../utils/workbench';
import { activity } from '../utils/tennoCloud';
import { packLook } from '../utils/studio';
import { roster } from '../utils/profile';
type Common = { s: State; act: Action };
const roles: Record<string, string> = { owner: 'Глава', officer: 'Офицер', member: 'Участник' };
export function Guilds({
	s,
	act,
	clan,
	channel,
	goal,
	platform,
	lang,
}: Common & { clan: boolean; channel: (id: number) => void; goal: string; platform: string; lang: string }) {
	const kind = clan ? 'clan' : 'squad';
	const list = s.teams.filter((t) => t.kind === kind);
	const mine = list.find((t) => t.members.some((m) => m.name === s.me));
	const [editing, edit] = useState(false);
	const [data, set] = useState({
		title: '',
		description: '',
		goal: goal || goals[0],
		platform: platform || platforms[0],
		lang: lang || languages[0],
		color: 0,
		crest: 0,
	});
	const [target, invite] = useState('');
	const [task, type] = useState('');
	const [preview, show] = useState(Number(new URLSearchParams(location.search).get('dojo')));
	const submit = async () => {
		if (await act(mine ? 'edit' : 'create', { ...data, id: mine?.id, kind })) {
			edit(false);
			show(0);
		}
	};
	const teams = list.filter((t) =>
		clan
			? !preview || preview === t.id
			: t === mine ||
				t.invited ||
				((!goal || goal === t.goal) && (!platform || platform === t.platform) && (!lang || lang === t.lang))
	);
	return (
		<>
			<div className="row">
				<h2>{clan ? 'Додзё кланов' : 'Поиск отряда'}</h2>
				{clan && !!preview && <button onClick={() => show(0)}>Все кланы</button>}
				{s.joined && (!mine || mine.owner === s.me) && (
					<button
						className="bright"
						onClick={() => {
							if (mine) {
								const { title, description, goal, platform, lang, color, crest } = mine;
								set({ title, description, goal, platform, lang, color, crest });
							}
							edit(!editing);
						}}
					>
						{editing ? 'Отмена' : mine ? 'Настроить' : clan ? 'Создать клан' : 'Создать отряд'}
					</button>
				)}
			</div>
			{!clan && <p>До 4 участников · 4 часа. Обсуди в канале группы, как встретиться в игре.</p>}
			{editing && (
				<section className="box">
					<div className="row">
						<input
							value={data.title}
							maxLength={40}
							placeholder="Название"
							onChange={(e) => set({ ...data, title: e.target.value })}
						/>
						<input
							value={data.description}
							maxLength={240}
							placeholder="Описание"
							onChange={(e) => set({ ...data, description: e.target.value })}
						/>
						{clan ? (
							<>
								{crests.map((c, i) => (
									<button key={c} aria-pressed={i === data.crest} onClick={() => set({ ...data, crest: i })}>
										{c}
									</button>
								))}
								{colors.map((c, i) => (
									<button
										key={c}
										aria-label={'Цвет ' + i}
										style={{ color: c }}
										aria-pressed={i === data.color}
										onClick={() => set({ ...data, color: i })}
									>
										●
									</button>
								))}
							</>
						) : (
							<>
								<Choice
									label="Цель отряда"
									values={goals}
									value={data.goal}
									onChange={(goal) => set({ ...data, goal })}
								/>
								<Choice
									label="Платформа отряда"
									values={platforms}
									value={data.platform}
									onChange={(platform) => set({ ...data, platform })}
								/>
								<Choice
									label="Язык отряда"
									values={languages}
									value={data.lang}
									onChange={(lang) => set({ ...data, lang })}
								/>
							</>
						)}
						<button className="bright" onClick={submit}>
							Сохранить
						</button>
					</div>
				</section>
			)}
			{!teams.length && (
				<p>
					{clan ? 'Нет доступных кланов.' : 'Пока нет подходящих отрядов. Измени фильтры или создай свой.'}
				</p>
			)}
			<div className={preview && clan ? '' : 'cards'}>
				{teams.map((t) => {
					const id = t.id,
						owner = t.owner === s.me,
						admin = owner || t.members.some((m) => m.name === s.me && m.role === 'officer');
					const full = t.members.length >= (clan ? 100 : 4);
					return (
						<section className="box" key={id}>
							{clan ? (
								<div className="crest" style={{ color: colors[t.color] }}>
									<strong>{crests[t.crest]}</strong>
									<h2>{t.title}</h2>
									<a href={'?tab=2&dojo=' + id}>Страница Додзё ↗</a>
								</div>
							) : (
								<>
									<small>
										{t.goal} · {t.platform} · {t.lang}
									</small>
									<h2>{t.title}</h2>
									<time>
										До {new Date(t.expires).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })}
									</time>
								</>
							)}
							<p>{t.description}</p>
							<b>
								{t.members.length} / {clan ? 100 : 4}
							</b>
							{clan && (
								<p>
									Заданий выполнено · {t.completed}　
									{t.completed >= 10
										? '✦ Ветераны'
										: t.completed >= 3
											? '◇ Братство'
											: t.completed
												? '✧ Первый рубеж'
												: 'До первого достижения — 1 задание'}
								</p>
							)}
							{t.members.map((m) => (
								<div className="row" key={m.name}>
									{m.name} <time>{roles[m.role]}</time>
									{admin && m.name !== s.me && m.role !== 'owner' && (owner || m.role === 'member') && (
										<>
											{clan && owner && (
												<button onClick={() => act('promote', { id, target: m.name })}>
													{m.role === 'member' ? 'В офицеры' : 'Понизить'}
												</button>
											)}
											<button
												onClick={() => {
													if (confirm('Исключить ' + m.name + '?')) act('kick', { id, target: m.name });
												}}
											>
												Исключить
											</button>
										</>
									)}
								</div>
							))}
							{t === mine ? (
								<>
									{admin && !full && (
										<div className="row">
											<input
												list="pilots"
												value={target}
												placeholder="Логин Тэнно"
												onChange={(e) => invite(e.target.value)}
											/>
											<datalist id="pilots">
												{s.people.map((p) => (
													<option value={p.name} key={p.name} />
												))}
											</datalist>
											<button
												onClick={async () => {
													if (await act('invite', { id, target: target.trim() })) {
														invite('');
														alert('Приглашение отправлено');
													}
												}}
											>
												Пригласить
											</button>
										</div>
									)}
									{clan && (
										<>
											<h3>Задания клана</h3>
											{admin && (
												<div className="row">
													<input
														placeholder="Новое задание"
														maxLength={100}
														value={task}
														onChange={(e) => type(e.target.value)}
													/>
													<button
														onClick={async () => {
															if (await act('task', { id, title: task })) type('');
														}}
													>
														Добавить
													</button>
												</div>
											)}
											{t.tasks.map((x) => (
												<p key={x.id}>
													{x.done ? '✓ ' : ''}
													{x.title}{' '}
													{admin && !x.done && (
														<button onClick={() => act('complete', { id, task: x.id })}>Завершить</button>
													)}
												</p>
											))}
										</>
									)}
									<div className="row">
										<button
											className="bright"
											onClick={() => {
												channel(id);
												window.scrollTo(0, 0);
											}}
										>
											Канал группы
										</button>
										<button
											onClick={() => {
												if (
													confirm(
														owner ? 'Распустить группу? Задания и чат будут удалены.' : 'Покинуть группу?'
													)
												)
													act('leave', { id });
											}}
										>
											{owner ? 'Распустить' : 'Покинуть'}
										</button>
									</div>
								</>
							) : (
								s.joined &&
								(!clan || !!t.invited) && (
									<div className="row">
										<button disabled={!!mine || full} onClick={() => act('join', { id })}>
											{full ? 'Нет мест' : t.invited ? 'Принять приглашение' : 'Вступить'}
										</button>
										{!!t.invited && <button onClick={() => act('decline', { id })}>Отклонить</button>}
									</div>
								)
							)}
						</section>
					);
				})}
			</div>
		</>
	);
}
function savedKits() {
	return frames.flatMap((f) => {
		try {
			const kit = restoreKit(f, JSON.parse(localStorage.getItem('tenno-kit-v1-' + f.id) || 'null'));
			return kit ? [{ title: f.name, frame: f.id, content: kit }] : [];
		} catch {
			return [];
		}
	});
}
const stats = [
	'health',
	'shield',
	'armor',
	'energy',
	'strength',
	'duration',
	'range',
	'efficiency',
	'ehp',
] as const;
function Compare({ posts }: { posts: Post[] }) {
	return (
		<section className="box">
			<h3>Сравнение сборок</h3>
			<div className="table">
				<table>
					<thead>
						<tr>
							<th>Параметр</th>
							{posts.map((p) => (
								<th key={p.id}>{p.title}</th>
							))}
						</tr>
					</thead>
					<tbody>
						{stats.map((k, i) => (
							<tr key={k}>
								<td>
									{
										[
											'Здоровье',
											'Щиты',
											'Броня',
											'Энергия',
											'Сила %',
											'Длительность %',
											'Радиус %',
											'Эффективность %',
											'Эфф. здоровье',
										][i]
									}
								</td>
								{posts.map((p) => (
									<td key={p.id}>
										{
											computeStats(
												frames.find((f) => f.id === p.frame)!,
												p.kit!
											)[k]
										}
									</td>
								))}
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</section>
	);
}
function install(p: Post) {
	const key = 'tenno-kit-v1-' + p.frame;
	try {
		const f = frames.find((f) => f.id === p.frame);
		if (!f || !restoreKit(f, p.kit)) throw Error();
		if (localStorage.getItem(key) && !confirm('Заменить локальную сборку ' + f.name + '?')) return;
		localStorage.setItem(key, JSON.stringify(p.kit));
		location.assign('/#builds/frames/' + f.id);
	} catch {
		alert('Сборка недоступна или недостаточно места.');
	}
}

export function Community({
	s,
	act,
	kit,
	sort,
	filter,
	order,
	choose,
	page,
	offset,
	select,
}: Common & {
	kit: boolean;
	sort: string;
	filter: string;
	order: (s: string) => void;
	choose: (s: string) => void;
	page: (i: number) => void;
	offset: number;
	select: (s: string) => void;
}) {
	const [items] = useState(() =>
		kit
			? savedKits()
			: activity().looks.map((l) => ({ title: l.title, frame: l.look.frame, content: l.look }))
	);
	const [index, pick] = useState(0),
		[title, type] = useState(''),
		[contest, vote] = useState(false),
		[compare, mark] = useState<Post[]>([]);
	const options = kit ? frames.map((f) => [f.id, f.name]) : roster.map((f) => [f.slug, f.name]);
	const weekEnd = new Date((s.season + 1) * week - 3 * 86400000);
	const [copied, copy] = useState(0);
	return (
		<>
			{!kit && (
				<section className="banner">
					<small>КОНКУРС НЕДЕЛИ · ДО {weekEnd.toLocaleDateString('ru')} 00:00 UTC</small>
					<h2>{themes[s.season % themes.length]}</h2>
					<p>Один образ на участника. Побеждает работа с наибольшим числом лайков.</p>
					{s.winner && (
						<p>
							Победитель прошлой недели · {s.winner.author} / {s.winner.title} · ♥ {s.winner.likes}
						</p>
					)}
					<button aria-pressed={sort === 'contest'} onClick={() => order('contest')}>
						Работы конкурса
					</button>
				</section>
			)}
			<div className="row">
				<h2>{kit ? 'Библиотека билдов' : 'Fashion Frame'}</h2>
				<a href={kit ? '/#builds' : '/studio/'}>{kit ? 'Мастерская' : 'Фотостудия'} ↗</a>
			</div>
			{s.joined && (
				<details className="box">
					<summary>{kit ? 'Поделиться сборкой' : 'Поделиться образом'}</summary>
					{!items.length ? (
						<p>Сначала сохрани {kit ? 'сборку в мастерской' : 'образ в фотостудии'} на этом устройстве.</p>
					) : (
						<>
							<p>
								Публикация будет доступна всем вместе с логином и{' '}
								{kit ? 'параметрами сборки.' : 'настройками образа.'}
							</p>
							<div className="row">
								<select aria-label="Мои работы" value={index} onChange={(e) => pick(+e.target.value)}>
									{items.map((x, i) => (
										<option key={i} value={i}>
											{i + 1} · {x.title}
										</option>
									))}
								</select>
								<input
									placeholder="Название работы"
									maxLength={60}
									value={title}
									onChange={(e) => type(e.target.value)}
								/>
								{!kit && (
									<label>
										<input type="checkbox" checked={contest} onChange={(e) => vote(e.target.checked)} /> На
										конкурс
									</label>
								)}
								<button
									className="bright"
									onClick={async () => {
										if (
											await act('post', {
												...items[index],
												title: title || items[index].title,
												kind: kit ? 'kit' : 'look',
												contest,
											})
										) {
											type('');
											choose('');
											order(contest ? 'contest' : 'new');
										}
									}}
								>
									Опубликовать
								</button>
							</div>
						</>
					)}
				</details>
			)}
			<div className="row">
				<select aria-label="Варфрейм" value={filter} onChange={(e) => choose(e.target.value)}>
					<option value="">Все варфреймы</option>
					{options.map(([id, n]) => (
						<option key={id} value={id}>
							{n}
						</option>
					))}
				</select>
				{['new', 'top', 'saved'].map((x, i) => (
					<button key={x} aria-pressed={sort === x} onClick={() => order(x)}>
						{['Новые', 'Лучшие', 'Избранное'][i]}
					</button>
				))}
			</div>
			{kit && !!compare.length && (
				<>
					<button onClick={() => mark([])}>Очистить сравнение</button>
					<Compare posts={compare} />
				</>
			)}
			{!s.posts.length && <p>В этой подборке пока нет публикаций.</p>}
			<div className="cards">
				{s.posts.map((p) => {
					const id = p.id,
						look = p.look,
						k = p.kit,
						chosen = compare.some((x) => x.id === id);
					if (kit !== !!k) return null;
					return (
						<article className="box" key={id}>
							<small>
								{options.find((x) => x[0] === p.frame)?.[1]} {p.contest === s.season ? '· На конкурсе' : ''}
							</small>
							<h2>{p.title}</h2>
							<button className="bare" onClick={() => select(p.author)}>
								@{p.author}
							</button>
							{look && (
								<>
									<div className="swatches">
										{Object.values(look.colors)
											.slice(0, 5)
											.map((c, i) => (
												<span key={i} style={{ background: String(c) }} />
											))}
									</div>
									<div className="row">
										<a href={'/studio/' + packLook(look)}>Открыть в 3D ↗</a>
										<button
											onClick={async () => {
												const v = Object.values(look.colors).slice(0, 5).join(' ');
												try {
													await navigator.clipboard.writeText(v);
													copy(id);
												} catch {
													prompt('Палитра', v);
												}
											}}
										>
											{copied === id ? 'Скопировано' : 'Копировать палитру'}
										</button>
									</div>
								</>
							)}
							{k && (
								<>
									<p>
										{[k.auraMod, ...k.parts, k.exilus]
											.flatMap((m) => (m ? [m.name + ' ' + m.rank] : []))
											.join(' · ') || 'Без модов'}
									</p>
									<div className="row">
										<button onClick={() => install(p)}>Импортировать</button>
										<button
											disabled={!chosen && compare.length >= 3}
											aria-pressed={chosen}
											onClick={() => mark(chosen ? compare.filter((x) => x.id !== id) : [...compare, p])}
										>
											Сравнить
										</button>
									</div>
								</>
							)}
							<div className="row">
								<button
									disabled={!s.joined || s.me === p.author || (!!p.contest && p.contest !== s.season)}
									aria-pressed={!!p.liked}
									onClick={() => act('like', { id })}
								>
									♥ {p.likes}
								</button>
								{s.joined && (
									<button aria-pressed={!!p.saved} onClick={() => act('save', { id })}>
										{p.saved ? 'В избранном' : 'В избранное'}
									</button>
								)}
								{p.author === s.me && (
									<button
										onClick={() => {
											if (confirm('Удалить работу и комментарии?')) act('delete', { id });
										}}
									>
										Удалить
									</button>
								)}
							</div>
							<details>
								<summary>Обсуждение · {p.comments.length}</summary>
								{p.comments.map((m) => (
									<Line key={m.id} act={act} m={m} mine={m.author === s.me || s.me === p.author} />
								))}
								{s.joined && <Composer label="Комментарий" submit={(text) => act('comment', { id, text })} />}
							</details>
						</article>
					);
				})}
			</div>
			<div className="row">
				{offset > 0 && <button onClick={() => page(offset - 12)}>Назад</button>}
				{s.more && <button onClick={() => page(offset + 12)}>Далее</button>}
			</div>
		</>
	);
}
