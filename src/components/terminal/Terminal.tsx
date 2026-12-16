import { useState } from 'react';
import {
	ArrowRight,
	Settings2,
	Moon,
	Sun,
	CheckCheck,
	ArrowUpRight,
	Store,
	Newspaper,
	Menu,
	X,
	Clock3,
	Aperture,
	Orbit,
	ChartNoAxesCombined,
	Shield,
	BookOpen,
	RotateCw,
} from 'lucide-react';
import { withBase } from '../../utils/url';
import { Head, Emblem, Plat, Outside, RowLink } from './Atoms';
import { useTerminal, names, type Model, clock, date, route, num, countdown } from './model';
import { Farm, Fissures } from './Farm';
import { Market, MarketPreview } from './Market';
import { Baro, VisitTime } from './Baro';
import { Signals } from './Signals';

function Header({ m }: { m: Model }) {
	const [open, set] = useState(false);
	const links = [
		['#today', names.today, Aperture],
		['#farm', names.farm, Orbit],
		['#market', names.market, ChartNoAxesCombined],
		['#baro', names.baro, Store],
		[withBase('/arsenal/'), 'Арсенал', Shield],
		[withBase('/wiki/'), 'Кодекс', BookOpen],
	] as const;
	return (
		<header
			className="top"
			onKeyDown={(e) => {
				if (e.key === 'Escape') set(false);
			}}
		>
			<div className="shell mast">
				<a className="brand" href="#today" onClick={() => set(false)}>
					<Emblem />
					<span>
						TENNO <b>OS</b>
					</span>
				</a>
				<nav className={open ? 'open' : ''} id="nav" aria-label="Навигация" onClick={() => set(false)}>
					{links.map(([link, name, Icon]) => (
						<a key={link} href={link} aria-current={link === '#' + m.tab ? 'page' : undefined}>
							<Icon size={17} />
							{name}
						</a>
					))}
				</nav>
				<div className="tools">
					<button
						className="iconBtn"
						aria-label="Задачи Тэнно"
						title="Задачи Тэнно"
						data-open-tenno-tasks=""
					>
						<CheckCheck />
					</button>
					<button
						className="iconBtn"
						aria-label="Сменить тему"
						title="Сменить тему"
						data-toggle-surface-mode=""
					>
						<Moon className="moon" />
						<Sun className="sun" />
					</button>
					<button
						className="iconBtn"
						aria-label="Настроить интерфейс"
						title="Настроить интерфейс"
						data-open-hud-settings=""
					>
						<Settings2 />
					</button>
					<button
						className="iconBtn burger"
						aria-label="Меню"
						aria-controls="nav"
						aria-expanded={open}
						onClick={() => set(!open)}
					>
						{open ? <X /> : <Menu />}
					</button>
				</div>
			</div>
		</header>
	);
}
function Hero({ m, art }: { m: Model; art: string }) {
	const best = m.routes.find((r) => r.ready);
	const day = m.now
		? new Date(m.now).toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })
		: 'Система Источника';
	return (
		<section className="hero">
			<img src={art} alt="" width="2172" height="724" fetchPriority="high" />
			<div className="heroBody">
				<div className="kicker">
					<span className="slash" /> {day}
				</div>
				<h1>Сегодня в Warframe</h1>
				{best ? (
					<div className="lead">
						<b>{best.best?.r.id}</b> <i /> {best.f.mission} · {best.f.node}
						{best.f.mode === 'steel-path'
							? ' · Стальной путь'
							: best.f.mode === 'storm'
								? ' · Буря'
								: ''}
					</div>
				) : (
					<div className="lead">
						{m.loading ? 'Синхронизация с Системой…' : 'Выбери миссию и проверь награды реликвий'}
					</div>
				)}
				<div className="heroActions">
					<a className="primary" href={best ? route(best.f, best.best?.r) : '#farm'}>
						{best ? 'К маршруту' : 'К разломам'} <ArrowRight size={18} />
					</a>
					{best && (
						<div className="heroMetric">
							<strong>
								≈ {num(best.rate, 0)} <Plat />
								/ч
							</strong>
							<span>
								{m.options.acquire ? 'С добычей' : 'Из запаса'} · {best.duration + m.options.acquire} мин
							</span>
						</div>
					)}
				</div>
			</div>
			{best && (
				<span className="heroExpiry">
					<Clock3 size={14} />
					{countdown(best.f.expiresAt, m.now)}
				</span>
			)}
		</section>
	);
}
function News({ m }: { m: Model }) {
	return (
		<section className="panel news">
			<Head label="Что изменилось" icon={<Newspaper />} />
			<a
				className="headline"
				href="https://www.warframe.com/en/patch-notes/pc/45-0-3"
				rel="noopener noreferrer"
				target="_blank"
			>
				<span className="kicker">15 ДЕК · ИСПРАВЛЕНИЯ 45.0.3</span>
				<h3>
					Мэг и разломы Omnia <ArrowUpRight size={17} />
				</h3>
				<p>
					Для большинства снарядов вернули прежнее поведение в поле Мэг. В конвоях Omnia исправили сбой
					при нехватке реагента.
				</p>
			</a>
			{m.world?.news
				.filter((n) => !n.link.endsWith('/45-0-3'))
				.slice(0, 3)
				.map((n) => (
					<RowLink key={n.link} href={n.link}>
						<small>{date(n.at)}</small>
						<b>{n.title}</b>
					</RowLink>
				))}
		</section>
	);
}
function Status({ m }: { m: Model }) {
	const [expanded, set] = useState(false);
	const { feed, stale } = m;
	const { fresh, total } = m.coverage;
	const showDetails = Boolean(expanded || m.error || stale || feed.issues.length || m.archiveStale);
	const ok = !!m.world && !m.error && !stale && !feed.issues.includes('world');
	const label = m.loading
		? 'Загрузка'
		: m.error
			? 'Не удалось связаться с API'
			: stale
				? 'Сводка устарела'
				: ok
					? 'Система в сети'
					: 'Нет сводки';
	return (
		<div className="system">
			<div className="between">
				<button onClick={() => set(!expanded)} aria-expanded={showDetails}>
					<span className={ok ? 'dot' : 'dot offline'} />
					{label}
					{m.world && <span> · {clock(m.world.stamp)}</span>}
				</button>
				<span>PC + Crossplay</span>
			</div>
			{fresh < total && (
				<div className="coverage">
					<progress aria-label="Свежие цены" max={total} value={fresh} />
					<span>
						Свежие цены · {fresh} из {total}
					</span>
				</div>
			)}
			{showDetails && (
				<div className="diagnostics">
					<div className="between">
						<b>Последние данные</b>
						<button onClick={m.retry} className="textLink">
							<RotateCw size={15} />
							Обновить
						</button>
					</div>
					<p>
						World State · {m.world ? date(m.world.stamp, true) : 'нет данных'} · Каталог ·{' '}
						{feed.catalog ? date(feed.catalog.at, true) : 'нет данных'} · Баро ·{' '}
						{feed.visits ? date(feed.visits.at, true) : 'нет данных'}
					</p>
					<p>
						Обновлено за последние 4 ч · {fresh} из {total} предметов. Снимки объявлений ·{' '}
						{Object.keys(m.books).length}. Время местное, ось графика в UTC.
					</p>
					{m.error && (
						<p className="warning">Сервер временно недоступен. Повторим попытку автоматически.</p>
					)}
					{m.archiveStale && <p className="warning">Архив Баро не обновлялся больше суток.</p>}
					{feed.issues.length > 0 && (
						<p className="warning">
							Не все источники ответили · {feed.issues.join(', ')}. Используем последние сохранённые
							данные.
						</p>
					)}
				</div>
			)}
		</div>
	);
}
export default function Terminal({ art }: { art: string }) {
	const m = useTerminal();
	return (
		<>
			<a href="#content" className="skip">
				Перейти к содержанию
			</a>
			<Header m={m} />
			<main id="content" className={'shell ' + (m.id ? 'hasSelection' : '')}>
				<Status m={m} />
				{m.tab === 'today' ? (
					<>
						<Hero m={m} art={art} />
						<div className="columns today">
							<Fissures m={m} compact />
							<MarketPreview m={m} />
							<Signals m={m} />
							<News m={m} />
							<section className="panel baroPreview">
								<Head label="Баро Ки’Тиир" icon={<Store />} href="#baro" action="Все визиты" />
								<VisitTime m={m} />
								{m.visits[0] && (
									<RowLink href={'#baro/' + m.visits[0].start}>
										<b>Предложения за {date(m.visits[0].start)}</b>
										<span>{m.visits[0].offers.length} поз.</span>
									</RowLink>
								)}
								<RowLink href={withBase('/arsenal/')}>
									<b>Арсенал и 3D-ангар</b>
								</RowLink>
								<RowLink href={withBase('/warframes/volt/#farm-build')}>
									<b>Сборка Вольта и 3D-пилот Aster</b>
								</RowLink>
							</section>
						</div>
					</>
				) : m.tab === 'farm' ? (
					<Farm m={m} />
				) : m.tab === 'market' ? (
					<Market m={m} />
				) : (
					<Baro m={m} />
				)}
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
