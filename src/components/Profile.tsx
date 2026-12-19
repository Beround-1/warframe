import { useEffect, useRef, useState } from 'react';
import {
	Orbit,
	Hexagon,
	Feather,
	Flame,
	Diamond,
	ArrowLeft,
	Cloud,
	ChartNoAxesCombined,
	Layers,
	Trophy,
	SlidersHorizontal,
	ChevronRight,
} from 'lucide-react';
import {
	identity,
	profileKey,
	covers,
	roster,
	titles,
	themes,
	handlePattern,
	type Card,
} from '../utils/profile';
import { activity, localPerson, request } from '../utils/tennoCloud';
import { frames } from '../utils/workbench';
import { defaults } from '../utils/studio';
import weapons from '../data/weapons.json';
import { Gallery, TennoCloud } from './TennoCloud';
const glyphs = [Orbit, Hexagon, Feather, Flame, Diamond];
const tabs = [
	['Орбитер', SlidersHorizontal, 'orbiter'],
	['Коллекция', Layers, 'collection'],
	['Достижения', Trophy, 'awards'],
	['Статистика', ChartNoAxesCombined, 'stats'],
	['Облако', Cloud, 'cloud'],
] as const;
const groups = [frames.map((f) => f.name), ...weapons];
const names = ['Варфреймы', 'Основное', 'Вторичное', 'Ближний бой'];
const conditions = [
	'Начать путь',
	'Сохранить билд',
	'Сохранить образ',
	'Завершить операцию',
	'Собрать 10 предметов',
	'Освоить 10 видов оружия',
	'Завершить 20 операций',
];
const getFrame = (slug: string) => roster.find((f) => f.slug === slug)!;
function Figure({ slug, light, theme }: Pick<Card, 'light' | 'theme'> & { slug: string }) {
	const host = useRef<HTMLDivElement>(null);
	const [ready, set] = useState(false);
	useEffect(() => {
		let alive = true,
			dispose: (() => void) | undefined;
		set(false);
		import('./ArsenalStage3D')
			.then(({ mountArsenalStage, FASHION_PRESETS }) => {
				if (!alive) return;
				const stage = mountArsenalStage({
					host: host.current!,
					initialFrame: slug,
					baseUrl: import.meta.env.BASE_URL,
					studio: true,
					onFrameLoaded: () => set(true),
					onFallback: () => set(false),
					onError: () => set(false),
				});
				stage?.setColors({ ...FASHION_PRESETS[[1, 3, 4, 2][theme]], emissive: themes[theme][1] });
				stage?.style({
					...defaults,
					light: theme === 2 ? 'amber' : theme === 3 ? 'void' : theme === 1 ? 'neon' : 'day',
					exposure: light * 1.22,
					fx: 'none',
					pedestal: false,
				});
				dispose = () => stage?.dispose();
			})
			.catch(() => set(false));
		return () => {
			alive = false;
			dispose?.();
		};
	}, [slug, light, theme]);
	return (
		<div className="figure">
			{!ready && <img src={'/portraits/' + slug + '.webp'} alt="" />}
			<div ref={host} />
			<small>
				{ready ? '3D · ' : ''}
				{getFrame(slug).name}
			</small>
		</div>
	);
}
function Hero({ card: c, handle }: { card: Card; handle?: string }) {
	const Glyph = glyphs[c.glyph];
	return (
		<section
			className="dossier"
			style={{
				backgroundImage:
					'linear-gradient(90deg,#030b18fa, #031124c4 40%,#060f2180 75%,#040a14cc),url(' +
					covers[c.cover] +
					')',
			}}
		>
			<div className="bio">
				<div className="badge">
					<img src={'/portraits/' + c.avatar + '.webp'} alt="" />
					<Glyph />
				</div>
				<div>
					<small>{handle ? '@' + handle : 'ЛИЧНЫЙ ПРОФИЛЬ'}</small>
					<h1>{c.name}</h1>
					<strong>{titles[c.title]}</strong>
					<p>{c.rank > 30 ? 'Легендарный ранг ' + (c.rank - 30) : 'Ранг мастерства ' + c.rank}</p>
				</div>
			</div>
			<Figure slug={c.frame} light={c.light} theme={c.theme} />
		</section>
	);
}
function Public({ id }: { id: string }) {
	const [data, show] = useState<{ card: Card; handle: string }>(),
		[error, say] = useState('');
	useEffect(() => {
		if (handlePattern.test(id))
			request('view/' + id)
				.then(show)
				.catch((e) => say(e.message));
		else say('Неверная ссылка.');
	}, [id]);
	if (!data) return <article>{error || 'Загрузка профиля…'}</article>;
	const c = data.card;
	return (
		<div style={{ '--cyan': themes[c.theme][1] } as React.CSSProperties}>
			<Hero card={c} handle={data.handle} />
			<div className="row">
				{c.badges
					.filter((i) => i !== c.title)
					.map((i) => (
						<strong key={i}>◇ {titles[i]}</strong>
					))}
			</div>
			<Gallery card={c} />
		</div>
	);
}
function Stats({ a }: { a: ReturnType<typeof activity> }) {
	const max = Math.max(1, ...a.days.map((x) => x.paid));
	const routes = a.report.routes;
	const top = routes.slice().sort((a, b) => b.actualRate - a.actualRate)[0];
	const archived = a.ops
		.map((r) => ({ at: r.start, paid: r.loot.reduce((s, l) => s + (l.sold || 0), 0) }))
		.sort((a, b) => b.paid - a.paid);
	return (
		<div className="columns">
			<article>
				<small>МОЙ ПЛАН · 7 ДНЕЙ</small>
				<h2>{a.days.reduce((s, d) => s + d.paid, 0)} пл. поступило</h2>
				<div className="bars">
					{a.days.map((d) => (
						<div key={d.day}>
							{d.paid}
							<b style={{ height: 2 + (110 * d.paid) / max }} />
							{d.day}
						</div>
					))}
				</div>
				<p>Продажи и прямая выручка забегов. Добыча из штаба учитывается отдельно.</p>
				{a.receipts.slice(0, 8).map((r, i) => (
					<p className="line" key={i}>
						{new Date(r.at).toLocaleDateString('ru')} · {r.name}
						<strong>+{r.paid}</strong>
					</p>
				))}
				<a href="/#desk">Мой план ↗</a>
			</article>
			<div>
				<article>
					<small>VEX · АНАЛИЗ ЗА 30 ДНЕЙ</small>
					<h3>
						{top?.actualRate > 0
							? 'Лучший темп у маршрута ' +
								top.key +
								' — ' +
								Math.round(top.actualRate) +
								' пл./ч. Сравни его с другими маршрутами после следующей сессии.'
							: 'Запиши выручку и время забега в «Мой план», чтобы я сравнил маршруты.'}
					</h3>
					{routes.slice(0, 5).map((r) => (
						<div key={r.key}>
							<p className="line">
								{r.key} · {r.actualPlat} пл.<strong>{Math.round(r.actualRate)} пл./ч</strong>
							</p>
							<meter max={Math.max(1, top.actualRate)} value={r.actualRate} />
						</div>
					))}
				</article>
				<article>
					<small>ШТАБ · ЛУЧШИЕ ОПЕРАЦИИ</small>
					{archived.slice(0, 5).map((r, i) => (
						<p className="line" key={i}>
							{new Date(r.at).toLocaleString('ru')}
							<strong>{r.paid} пл.</strong>
						</p>
					))}
					<p>{!archived.length && 'Пока нет завершённых операций.'}</p>
					<a href="/#ops">Открыть штаб ↗</a>
				</article>
			</div>
		</div>
	);
}
function Personal() {
	const [p, set] = useState(localPerson),
		[a] = useState(activity),
		[status, say] = useState('');
	const [tab, go] = useState(() =>
		Math.max(
			0,
			tabs.findIndex((t) => '#' + t[2] === location.hash)
		)
	);
	useEffect(() => {
		const navigate = (event: HashChangeEvent) =>
			go(
				Math.max(
					0,
					tabs.findIndex((t) => '#' + t[2] === new URL(event.newURL).hash)
				)
			);
		window.addEventListener('hashchange', navigate);
		return () => window.removeEventListener('hashchange', navigate);
	}, []);
	const [group, choose] = useState(0),
		[query, search] = useState(''),
		[filter, narrow] = useState(-1);
	const items = Object.entries(p.items),
		mastered = items.filter(([, v]) => v === 2),
		runs = a.ops.length + a.runs.length;
	const unlocked = [
		true,
		a.kits.length > 0,
		a.looks.length > 0,
		runs > 0,
		items.length >= 10,
		mastered.filter(([k]) => !k.startsWith('0:')).length >= 10,
		runs >= 20,
	];
	const xp = items.length * 5 + mastered.length * 10 + a.kits.length * 25 + a.looks.length * 15 + runs * 30;
	const card = {
		...identity(p),
		title: unlocked[p.title] ? p.title : 0,
		badges: titles.map((_, i) => i).filter((i) => unlocked[i]),
		kits: a.kits,
		looks: a.looks,
	};
	function store(next = p) {
		try {
			localStorage.setItem(profileKey, JSON.stringify(next));
			localStorage.setItem('tenno-pilot', getFrame(next.frame).name);
			say('Сохранено на устройстве');
			return true;
		} catch {
			say('Не удалось сохранить. Проверь свободное место.');
			return false;
		}
	}
	function update(x: Partial<typeof p>) {
		const next = { ...p, ...x };
		set(next);
		store(next);
	}
	const options = roster.map((f) => (
		<option value={f.slug} key={f.slug}>
			{f.name}
		</option>
	));
	return (
		<div style={{ '--cyan': themes[p.theme][1], '--gold': themes[p.theme][2] } as React.CSSProperties}>
			<Hero card={card} />
			<div className="progress">
				<div>
					Уровень {Math.floor(xp / 100) + 1} <span>{xp % 100} / 100 XP</span>
					<div>
						<b style={{ width: (xp % 100) + '%' }} />
					</div>
				</div>
				<button
					onClick={() => {
						go(1);
						history.replaceState(null, '', '#' + tabs[1][2]);
					}}
				>
					{items.length} <span>в коллекции</span>
				</button>
				<button
					onClick={() => {
						go(2);
						history.replaceState(null, '', '#' + tabs[2][2]);
					}}
				>
					{card.badges.length} / {titles.length} <span>титулов</span>
				</button>
				<button
					onClick={() => {
						go(3);
						history.replaceState(null, '', '#' + tabs[3][2]);
					}}
				>
					{runs} <span>операций</span>
				</button>
			</div>
			<nav>
				{tabs.map(([name, Icon, key], i) => (
					<button
						key={key}
						aria-pressed={tab === i}
						onClick={() => {
							go(i);
							history.replaceState(null, '', '#' + key);
						}}
					>
						<Icon />
						{name}
					</button>
				))}
			</nav>
			<div className="notice" role="status">
				{status}
			</div>
			{tab === 0 && (
				<div className="columns">
					<article>
						<small>01 / ТЭННО</small>
						<h2>Личная карточка</h2>
						<div className="pair">
							<label>
								Никнейм
								<input value={p.name} maxLength={32} onChange={(e) => update({ name: e.target.value })} />
							</label>
							<label>
								Ранг мастерства
								<select value={p.rank} onChange={(e) => update({ rank: +e.target.value })}>
									{Array.from({ length: 41 }, (_, i) => (
										<option key={i} value={i}>
											{i <= 30 ? 'MR ' + i : 'Легендарный ' + (i - 30)}
										</option>
									))}
								</select>
							</label>
							<label>
								Аватар
								<select value={p.avatar} onChange={(e) => update({ avatar: e.target.value })}>
									{options}
								</select>
							</label>
							<label>
								Титул
								<select value={card.title} onChange={(e) => update({ title: +e.target.value })}>
									{card.badges.map((i) => (
										<option value={i} key={i}>
											{titles[i]}
										</option>
									))}
								</select>
							</label>
						</div>
						<p>Глиф</p>
						<div className="row">
							{glyphs.map((G, i) => (
								<button
									key={i}
									aria-label={'Глиф ' + (i + 1)}
									aria-pressed={p.glyph === i}
									onClick={() => update({ glyph: i })}
								>
									<G />
								</button>
							))}
						</div>
						<p>Обложка</p>
						<div className="row covers">
							{covers.map((url, i) => (
								<button
									key={url}
									aria-label={'Обложка ' + (i + 1)}
									aria-pressed={p.cover === i}
									onClick={() => update({ cover: i })}
									style={{ backgroundImage: 'url(' + url + ')' }}
								/>
							))}
						</div>
					</article>
					<article>
						<small>02 / МОСТИК</small>
						<h2>Мой Орбитер</h2>
						<label>
							Любимый варфрейм
							<select value={p.frame} onChange={(e) => update({ frame: e.target.value })}>
								{options}
							</select>
						</label>
						<p>Палитра</p>
						<div className="pair">
							{themes.map(([name, color], i) => (
								<button key={i} aria-pressed={p.theme === i} onClick={() => update({ theme: i })}>
									<i style={{ background: color }} />
									{name}
								</button>
							))}
						</div>
						<p>Освещение</p>
						<div className="row">
							{[0.65, 1, 1.4].map((l, i) => (
								<button key={l} aria-pressed={p.light === l} onClick={() => update({ light: l })}>
									{['Сумрак', 'Мягкое', 'Яркое'][i]}
								</button>
							))}
						</div>
						<a className="primary" href="/#orbiter">
							На мостик <ChevronRight />
						</a>
					</article>
				</div>
			)}
			{tab === 1 && (
				<article>
					<small>
						ОСВОЕНО · {mastered.length} / {groups.flat().length}
					</small>
					<h2>Коллекция</h2>
					<div className="row">
						{names.map((n, i) => (
							<button
								aria-pressed={i === group}
								key={i}
								onClick={() => {
									choose(i);
									search('');
								}}
							>
								{n} · {groups[i].length}
							</button>
						))}
					</div>
					<div className="pair">
						<input
							aria-label="Поиск"
							placeholder="Найти по названию"
							value={query}
							onChange={(e) => search(e.target.value)}
						/>
						<select aria-label="Статус" value={filter} onChange={(e) => narrow(+e.target.value)}>
							{['Все', 'Нет', 'В наличии', 'Освоено'].map((s, i) => (
								<option key={s} value={i - 1}>
									{s}
								</option>
							))}
						</select>
					</div>
					<p>
						Нажми на предмет, чтобы сменить статус. Названия оружия из{' '}
						<a href="https://github.com/WFCD/warframe-items">WFCD</a>.
					</p>
					<div className="tiles">
						{groups[group].map((n, i) => {
							const k = group + ':' + n,
								v = p.items[k] || 0;
							if (
								(filter >= 0 && v !== filter) ||
								!(n + ' ' + (group ? '' : frames[i].ru)).toLowerCase().includes(query.trim().toLowerCase())
							)
								return null;
							return (
								<button
									key={k}
									aria-pressed={v !== 0}
									onClick={() => {
										const items = { ...p.items };
										if (v === 2) delete items[k];
										else items[k] = v + 1;
										update({ items });
									}}
								>
									{n}
									<small>{['Нет', 'Есть', '✓ Освоено'][v]}</small>
								</button>
							);
						})}
					</div>
				</article>
			)}
			{tab === 2 && (
				<>
					<p>XP по текущим данным · предмет +5, освоение +10, образ +15, билд +25, операция +30.</p>
					<div className="tiles">
						{titles.map((title, i) => (
							<button
								key={i}
								disabled={!unlocked[i]}
								aria-pressed={i === card.title}
								onClick={() => update({ title: i })}
							>
								<Trophy />
								{title}
								<span>{conditions[i]}</span>
							</button>
						))}
					</div>
					<h2>Билды и образы</h2>
					<div className="row">
						<a href="/#builds">Собрать билд ↗</a>
						<a href="/studio/">В фотостудию ↗</a>
					</div>
					<Gallery card={card} />
				</>
			)}
			{tab === 3 && <Stats a={a} />}
			<div hidden={tab !== 4}>
				<TennoCloud card={card} store={store} />
			</div>
		</div>
	);
}
export default function Profile() {
	const id = location.pathname.split('/')[2];
	return (
		<main className="tennoProfile">
			<header>
				<a href="/#orbiter">
					<ArrowLeft /> TENNO OS
				</a>
				<a href="/relay/">Реле</a>
<a href={id ? '/profile/' : '#cloud'}>
					<Cloud />
					{id ? 'Мой профиль' : 'Облако'}
				</a>
			</header>
			{id ? <Public id={id} /> : <Personal />}
		</main>
	);
}
