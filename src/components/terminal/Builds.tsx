import { useMemo, useState, useEffect } from 'react';
import { Layers3, ChartNoAxesCombined, BookOpen, Newspaper, Search } from 'lucide-react';
import { loadouts, testedVersion } from '../../data/loadouts';
import usage from '../../data/usage2025.json';
import { withBase } from '../../utils/url';
import { Head, Outside, RowLink, Plat } from './Atoms';
import { num, type Model, itemUrl, date } from './model';
import { damage } from '../../data/farmBuilds';
import { Workshop } from './Workshop';
import { PilotGallery } from './PilotGallery';
import { Popularity } from './Popularity';
const classes = ['Все', 'Старт', 'Добыча', 'Скорость', 'Поддержка'];
const title = (s: string) => s[0].toUpperCase() + s.slice(1);
export function Builds({ m }: { m: Model }) {
	const [type, change] = useState('Все');
	const [mission, setMission] = useState('Все');
	const [missionFaction, setMissionFaction] = useState('Все');
	const [q, search] = useState('');
	const [rank, setRank] = useState(0);
	const [faction, select] = useState('Grineer');
	useEffect(() => {
		if (m.id && matchMedia('(max-width:935px)').matches)
			document.querySelector('.buildGuide')?.scrollIntoView({ block: 'start' });
	}, [m.id]);
	const entries = useMemo(
		() =>
			usage
				.flatMap((x) => (x.values[rank] == null ? [] : [{ name: x.name, pct: x.values[rank]! }]))
				.sort((x, y) => y.pct - x.pct),
		[rank]
	);
	const found = entries.filter((x) => x.name.toLowerCase().includes(q.toLowerCase().trim()));
	const allMissions = useMemo(() => ['Все', ...new Set(loadouts.flatMap((x) => x.missions))], []);
	const allFactions = useMemo(() => ['Все', ...new Set(loadouts.flatMap((x) => x.factions))], []);
	const filtered = loadouts.filter(
		(x) =>
			(type === 'Все' || x.type === type) &&
			(mission === 'Все' || x.missions.includes(mission)) &&
			(missionFaction === 'Все' || x.factions.includes(missionFaction))
	);
	const current = filtered.find((x) => x.id === m.id) ?? filtered[0] ?? loadouts[0];
	const notes = m.feed.notes?.data ?? [];
	const updated = notes[0]?.version !== testedVersion && notes.length > 0;
	const extra = notes.filter((x) => x.topics.includes(current.name));
	const [foe, effect] = damage[faction];
	const workshop = m.id === 'frames';
	const pilots = m.id === 'pilots';
	const rated = m.id === 'community';
	const nav = (
		<nav className="subnav" aria-label="Сборки">
			<a href="#builds" aria-current={!workshop && !pilots && !rated ? 'page' : undefined}>
				Гайды и патчи
			</a>
			<a href="#builds/community" aria-current={rated ? 'page' : undefined}>
				Рейтинг сборок
			</a>
			<a href="#builds/frames" aria-current={workshop ? 'page' : undefined}>
				Все фреймы и конструктор
			</a>
			<a href="#builds/pilots" aria-current={pilots ? 'page' : undefined}>
				3D-пилоты
			</a>
		</nav>
	);
	if (pilots || rated)
		return (
			<>
				<div className="pageTitle">
					<div>
						<small>{pilots ? 'ТЕХНИКА · TENNO OS' : 'СООБЩЕСТВО · NOXSFRAME'}</small>
						<h1>{pilots ? '3D-пилоты' : 'Рейтинг сборок'}</h1>
					</div>
				</div>
				{nav}
				{pilots ? <PilotGallery id={m.key} /> : <Popularity m={m} />}
			</>
		);
	if (workshop)
		return (
			<>
				<div className="pageTitle">
					<div>
						<small>СПРАВОЧНИК WFCD</small>
						<h1>Фреймы и моды</h1>
					</div>
				</div>
				{nav}
				<Workshop m={m} />
			</>
		);
	return (
		<>
			<div className="pageTitle">
				<div>
					<small>АРСЕНАЛ · ОБЫЧНАЯ КАРТА</small>
					<h1>Сборки и патчи</h1>
				</div>
				<Outside url="https://overframe.gg/builds/warframes/">Сборки сообщества на Overframe</Outside>
			</div>
			{nav}
			<div className="columns buildsPage">
				<div className="stack">
					<section className="panel">
						<Head icon={<Layers3 />} label="Задача" count={filtered.length} />
						<div className="chips">
							{classes.map((k) => (
								<button
									key={k}
									aria-pressed={k === type}
									onClick={() => {
										change(k);
										location.hash =
											'builds/' + (loadouts.find((x) => k === 'Все' || x.type === k) ?? loadouts[0]).id;
									}}
								>
									{k}
								</button>
							))}
						</div>
						<div className="reportTools">
							<label className="field">
								<span>Миссия</span>
								<select value={mission} onChange={(e) => setMission(e.target.value)}>
									{allMissions.map((k) => (
										<option key={k} value={k}>
											{k}
										</option>
									))}
								</select>
							</label>
							<label className="field">
								<span>Фракция</span>
								<select value={missionFaction} onChange={(e) => setMissionFaction(e.target.value)}>
									{allFactions.map((k) => (
										<option key={k} value={k}>
											{k === 'Все' ? 'Все' : (damage[k]?.[0] ?? k)}
										</option>
									))}
								</select>
							</label>
						</div>
						<div className="buildGrid">
							{filtered.map((b) => (
								<a
									href={'#builds/' + b.id}
									key={b.id}
									aria-current={b.id === current.id ? 'page' : undefined}
								>
									<b>{b.name}</b>
									<small>
										{b.task} · {b.source.kind === 'editorial' ? 'Редакционная' : b.source.label}
									</small>
								</a>
							))}
							{!filtered.length && <p className="empty">Нет сборок под выбранные миссию и фракцию.</p>}
						</div>
					</section>
					{filtered.length > 0 && (
						<section className="panel buildGuide" key={current.id}>
							<div className="kicker">
								{current.source.kind === 'editorial' ? 'РЕДАКЦИОННАЯ СБОРКА' : current.source.label} · PC{' '}
								{current.source.version} · УРОВНИ {current.level}
							</div>
							<h2>
								{current.name} · {current.task}
							</h2>
							<p>{current.body}</p>
							<p className="help">
								{current.source.label} · {current.source.date} · {current.source.metric}.{' '}
								{current.missions.join(', ')}. {current.conditions}
							</p>
							<a className="textLink" href={'#builds/frames/' + current.id}>
								Настроить ауру, Эксилус, ранги и характеристики
							</a>
							<div className="modsGrid">
								{[current.aura, ...(current.exilus ? [current.exilus] : []), ...current.mods].map(
									(name) => {
										const slug = m.lookup(name),
											stat = slug ? m.prices[slug] : undefined;
										return slug ? (
											<a key={name} href={itemUrl(slug)} title={m.catalog?.items[slug]?.ru}>
												<span>{name}</span>
												{stat && !stat.stale ? (
													<small>
														{num(stat.price)} <Plat />
													</small>
												) : (
													<small>Рынок</small>
												)}
											</a>
										) : (
											<span key={name}>{name}</span>
										);
									}
								)}
							</div>
							<p className="help">
								Редакционный вариант. Фрейм 30-го ранга с реактором. Ранги модов подбирай по вместимости
								и полярностям. На рынке показаны базовые ранги.
							</p>
							<label className="field">
								<span>Противник</span>
								<select value={faction} onChange={(e) => select(e.target.value)}>
									{Object.entries(damage)
										.filter(([id]) => id !== 'Orokin')
										.map(([id, [s]]) => (
											<option key={id} value={id}>
												{s}
											</option>
										))}
								</select>
							</label>
							<div className="offerHint">
								<b>
									{foe} · {effect}
								</b>
								<p>
									Обычная карта, уровни {current.level} · PC {testedVersion}. Для боссов, Стального пути
									и особых подфракций сверяй уязвимости узла.
								</p>
								<Outside url="https://wiki.warframe.com/w/Damage_Types">Таблица уязвимостей</Outside>
							</div>
							{updated && (
								<p className="warning">Вышла версия {notes[0].version}. Сборка ещё не пересмотрена.</p>
							)}
							{extra.map((n) => (
								<RowLink key={n.version} href={n.url}>
									Упоминание в патче {n.version}
								</RowLink>
							))}
							<RowLink href={'#builds/pilots/' + current.id}>3D-пилот для этой задачи</RowLink>
							{current.type === 'Старт' ? (
								<RowLink href={withBase('/warframes/' + current.id + '/#farm-build')}>
									Досье и 3D-пилот
								</RowLink>
							) : (
								<RowLink href={'https://wiki.warframe.com/w/' + title(current.id)}>
									Способности и механики
								</RowLink>
							)}
							<RowLink href="https://www.warframe.com/en/patch-notes/pc/45-0-3">
								Базовая версия · {testedVersion}
							</RowLink>
						</section>
					)}
				</div>
				<div className="stack">
					<section className="panel">
						<Head icon={<ChartNoAxesCombined />} label="Выбор игроков · 2025" />
						<p className="help">
							Доля игрового времени на фреймах 30-го ранга и выше. Обычные и Прайм-версии считаются
							отдельно. Показатель относится к фрейму в целом.
						</p>
						<div className="reportTools">
							<label className="search">
								<Search size={17} />
								<input
									type="search"
									value={q}
									onChange={(e) => search(e.target.value)}
									placeholder="Например, Volt"
									aria-label="Найти фрейм"
								/>
							</label>
							<select
								className="directorySelect"
								value={rank}
								onChange={(e) => setRank(Number(e.target.value))}
								aria-label="Ранг мастерства"
							>
								<option value={0}>Все ранги</option>
								{Array.from({ length: 37 }, (_, i) => (
									<option key={i} value={i + 1}>
										{i > 30 ? 'LR ' + (i - 30) : 'MR ' + i}
									</option>
								))}
							</select>
						</div>
						<div className="scrollList frameList">
							{found.map((x) => {
								const key = x.name.toLowerCase().split(' ')[0];
								const exists = loadouts.some((b) => b.id === key);
								return (
									<a
										key={x.name}
										className="frameRank"
										onClick={() => {
											change('Все');
											setMission('Все');
											setMissionFaction('Все');
										}}
										href={
											exists
												? '#builds/' + key
												: '#builds/frames/' + x.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')
										}
									>
										<small>{entries.indexOf(x) + 1}</small>
										<b>{x.name}</b>
										<span className="meter">
											<i style={{ width: (100 * x.pct) / entries[0].pct + '%' }} />
										</span>
										<b>{num(x.pct, 2)}%</b>
									</a>
								);
							})}
							{!found.length && <p className="empty">Нет данных по выборке.</p>}
						</div>
						<div className="actions">
							<Outside url="https://www.warframe.com/en/community/stats">
								Статистика Digital Extremes
							</Outside>
						</div>
					</section>
					<section className="panel">
						<Head icon={<Newspaper />} label="Изменения игры" />
						<p className="help">
							Темы определяются по тексту официальной заметки. Упоминание фрейма может касаться
							исправления или оформления.
						</p>
						{notes.map((x) => (
							<RowLink key={x.version} href={x.url}>
								<span className="vertical">
									<b>
										{x.version} · {date(x.at)}
									</b>
									<small>{x.topics.join(' · ') || 'Открыть описание'}</small>
								</span>
							</RowLink>
						))}
						<div className="actions">
							<Outside url="https://www.warframe.com/en/patch-notes/pc/">
								<BookOpen size={16} /> Все патчи
							</Outside>
						</div>
					</section>
				</div>
			</div>
		</>
	);
}
