import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import {
	ArrowRight,
	ChevronLeft,
	ChevronRight,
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
	BriefcaseBusiness,
} from 'lucide-react';
import { withBase } from '../../utils/url';
import { comparisonSummary } from '../../utils/tenno';
import { Head, Emblem, Plat, Outside, RowLink } from './Atoms';
import { useTerminal, names, type Model, clock, date, route, num, countdown } from './model';
import { Farm, Fissures } from './Farm';
import { Market, MarketPreview } from './Market';
import { Baro, VisitTime } from './Baro';
import { Signals } from './Signals';
const Builds = lazy(() => import('./Builds').then((x) => ({ default: x.Builds })));
const Desk = lazy(() => import('./Desk').then((x) => ({ default: x.Desk })));

function Header({ m }: { m: Model }) {
	const [open, set] = useState(false);
	const links = [
		['#today', names.today, Aperture],
		['#farm', names.farm, Orbit],
		['#market', names.market, ChartNoAxesCombined],
		['#baro', names.baro, Store],
		['#builds', names.builds, Newspaper],
		['#desk', names.desk, BriefcaseBusiness],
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
	const [slide, setSlide] = useState(0);
	const [paused, setPaused] = useState(false);
	const touchX = useRef<number | null>(null);
	const total = 2;
	const go = (next: number) => setSlide(((next % total) + total) % total);

	useEffect(() => {
		if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const id = window.setInterval(() => {
			if (!document.hidden) setSlide((s) => (s + 1) % total);
		}, 8000);
		return () => window.clearInterval(id);
	}, [paused, slide]);

	const best = m.routes.find((r) => r.ready && (m.person.mode === 'all' || r.f.mode === m.person.mode));
	const day = m.now
		? new Date(m.now).toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })
		: 'Система Источника';
	const cetus = m.cetus;

	return (
		<section
			className="hero"
			aria-roledescription="carousel"
			aria-label="Главный баннер"
			onMouseEnter={() => setPaused(true)}
			onMouseLeave={() => setPaused(false)}
			onFocus={() => setPaused(true)}
			onBlur={(e) => {
				if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false);
			}}
			onKeyDown={(e) => {
				if (e.key === 'ArrowLeft') {
					e.preventDefault();
					go(slide - 1);
				} else if (e.key === 'ArrowRight') {
					e.preventDefault();
					go(slide + 1);
				}
			}}
			onTouchStart={(e) => {
				touchX.current = e.touches[0]?.clientX ?? null;
			}}
			onTouchEnd={(e) => {
				const startX = touchX.current;
				touchX.current = null;
				const endX = e.changedTouches[0]?.clientX;
				if (startX == null || endX == null) return;
				const dx = endX - startX;
				if (Math.abs(dx) > 40) go(dx < 0 ? slide + 1 : slide - 1);
			}}
		>
			<img src={art} alt="" width="2172" height="724" fetchPriority="high" />
			<div className="heroTrack" style={{ transform: `translateX(-${slide * 100}%)` }}>
				<div className="heroSlide" aria-hidden={slide !== 0}>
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
								{m.loading
									? 'Синхронизация с Системой…'
									: m.person.onlyMine
										? 'Проверь запас реликвий и доступные разломы'
										: 'Выбери миссию и проверь награды реликвий'}
							</div>
						)}
						<div className="heroActions">
							<a
								className="primary"
								href={best ? route(best.f, best.best?.r) : '#farm'}
								tabIndex={slide === 0 ? undefined : -1}
							>
								{best ? 'К маршруту' : 'К разломам'} <ArrowRight size={18} />
							</a>
							{best && (
								<div className="heroMetric">
									<strong>
										≈ {num(best.rate, 0)} <Plat />
										/ч
									</strong>
									<span>
										{m.daily ? 'Заявки · ' : m.reference ? 'WFInfo · ' : ''}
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
				</div>

				<div
					className={
						'heroSlide ' + (cetus ? (cetus.isDay ? 'heroSlide--day' : 'heroSlide--night') : '')
					}
					aria-hidden={slide !== 1}
				>
					<div className="heroBody">
						<div className="kicker">
							<span className="slash" /> Равнины Эйдолона · Цетус
						</div>
						<p className="heroHeading">
							{cetus ? (cetus.isDay ? 'День на Цетусе' : 'Ночь на Цетусе') : 'Время на Цетусе'}
						</p>
						{cetus ? (
							<div className="lead">
								{cetus.isDay
									? 'Заказы Острон, рыбалка и добыча руды'
									: 'Охота на Эйдолонов и ночная рыбалка'}{' '}
								<i /> {cetus.isDay ? 'Ночь' : 'Рассвет'} в {clock(cetus.expiry)}
							</div>
						) : (
							<div className="lead">Синхронизация цикла Цетуса…</div>
						)}
						<div className="heroActions">
							<a
								className="primary"
								href={withBase('/worlds/planet-rotations/')}
								tabIndex={slide === 1 ? undefined : -1}
							>
								Циклы миров <ArrowRight size={18} />
							</a>
							{cetus && (
								<div className="heroMetric">
									<strong>{countdown(cetus.expiry, m.now)}</strong>
									<span>
										{cetus.isDay ? 'До ночи' : 'До рассвета'} · 100 мин день / 50 мин ночь
									</span>
								</div>
							)}
						</div>
					</div>
					{cetus && (
						<span className="heroExpiry">
							{cetus.isDay ? <Sun size={14} /> : <Moon size={14} />}
							{cetus.isDay ? 'День · ' : 'Ночь · '}
							{countdown(cetus.expiry, m.now)}
						</span>
					)}
				</div>
			</div>

			<div className="heroControls">
				<button
					type="button"
					className="heroCtrlBtn"
					aria-label="Предыдущий слайд"
					onClick={() => go(slide - 1)}
				>
					<ChevronLeft size={16} />
				</button>
				<div className="heroDots" role="tablist" aria-label="Слайды баннера">
					{[
						['Сегодня в Warframe', 0],
						['Время на Цетусе', 1],
					].map(([title, idx]) => (
						<button
							key={idx}
							type="button"
							role="tab"
							className={'heroDot' + (slide === idx ? ' is-active' : '')}
							aria-selected={slide === idx}
							aria-label={`Слайд ${Number(idx) + 1}: ${title}`}
							onClick={() => setSlide(Number(idx))}
						/>
					))}
				</div>
				<button
					type="button"
					className="heroCtrlBtn"
					aria-label="Следующий слайд"
					onClick={() => go(slide + 1)}
				>
					<ChevronRight size={16} />
				</button>
			</div>
		</section>
	);
}
function News({ m }: { m: Model }) {
	const latest = m.feed.notes?.data[0];
	return (
		<section className="panel news">
			<Head label="Что изменилось" icon={<Newspaper />} href="#builds" action="Сборки и патчи" />
			{latest && latest.version !== '45.0.3' ? (
				<a className="headline" href={latest.url} target="_blank" rel="noopener noreferrer">
					<span className="kicker">{date(latest.at)} · PC</span>
					<h3>
						Патч {latest.version} <ArrowUpRight size={17} />
					</h3>
					<p>
						{latest.topics.length
							? 'Упоминаются ' + latest.topics.join(', ')
							: 'Открыть изменения на сайте игры'}
					</p>
				</a>
			) : (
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
			)}
			{m.world?.news
				.filter((n) => !n.link.endsWith('/' + (latest?.version ?? '45.0.3').replaceAll('.', '-')))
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
	const [expanded, set] = useState<boolean>();
	const { feed, stale } = m;
	const { fresh, total } = m.coverage;
	const summary = comparisonSummary(feed, m.now);
	const fallback =
		m.catalog?.tracked.filter(
			(s) =>
				!m.prices[s] && m.now - (m.books[s]?.at(-1)?.t ?? 0) < 6 * 3600000 && !m.feed.market.closed[s]
		).length ?? 0;
	const showDetails =
		expanded ??
		Boolean(m.error || (m.tab === 'today' && (stale || (!m.direct && feed.issues.includes('world')))));
	const ok =
		!!(m.direct || m.world) && !m.error && !stale && (!!m.direct || !feed.issues.includes('world'));
	const label = m.loading
		? 'Загрузка'
		: m.error
			? 'Не удалось связаться с API'
			: stale
				? 'Сводка устарела'
				: ok
					? m.direct
						? 'Разломы · Digital Extremes'
						: 'Система в сети'
					: 'Нет сводки';
	return (
		<div className="system">
			<div className="between">
				<button onClick={() => set(!showDetails)} aria-expanded={showDetails}>
					<span className={ok ? 'dot' : 'dot offline'} />
					{label}
					{(feed.issues.length > 0 || m.archiveStale) && ok ? ' · часть данных недоступна' : ''}
					{(m.direct || m.world) && <span> · {clock((m.direct ?? m.world)!.stamp)}</span>}
				</button>
				<span>{feed.preview ? 'Превью · ' : ''}PC + Crossplay</span>
			</div>
			{m.priceFile && (
				<p className="localNotice">
					Позиций из файла цен · {m.offlineCount}
					{m.offlineAt ? ' · последняя запись ' + date(m.offlineAt, true) : ''}{' '}
					<button className="textLink" onClick={() => m.setPriceFile(undefined)}>
						Отключить
					</button>
				</p>
			)}
			{fresh + fallback < total && !m.reference && (
				<div className="coverage">
					<progress aria-label="Свежие цены" max={total} value={fresh + fallback} />
					<span>
						Проверено · {fresh + fallback} из {total}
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
					{m.direct && (
						<p>
							Разломы · Digital Extremes · {date(m.direct.stamp, true)}. Новости и торговец остаются из
							последней сводки World State.
						</p>
					)}
					{m.board && (
						<p>
							Дневные заявки · {date(m.board.dates.at(-1)!, true)} · {m.board.dates.length} дн.
						</p>
					)}
					{feed.preview && <p>Закрытое превью. Сводки обновляются, пока сайт открыт.</p>}
					{feed.marketRetryAt && feed.marketRetryAt > m.now && (
						<p className="warning">
							Warframe.market отклонил запрос. Следующая попытка не раньше{' '}
							{date(feed.marketRetryAt, true)}. При нехватке свежих цен используем отдельные оценки
							WFInfo.
						</p>
					)}
					<p>
						История закрытых ордеров за последние 4 ч · {fresh} из {total} предметов (в сравнении: 24 ч —{' '}
						{summary.fresh24h}, 7 дн. — {summary.fresh7d}). Только объявления · {fallback}. Снимки
						объявлений · {Object.keys(m.books).length}
						{summary.latestClosedAt ? ' (закрытые до ' + date(summary.latestClosedAt, true) + ')' : ''}
						{summary.latestBookAt ? ' (заявки до ' + date(summary.latestBookAt, true) + ')' : ''}. Объём
						заявок не считается объёмом продаж. Время местное, ось графика в UTC.
					</p>
					{m.error && (
						<p className="warning">Сервер временно недоступен. Повторим попытку автоматически.</p>
					)}
					{m.archiveStale && <p className="warning">Архив Баро не обновлялся больше суток.</p>}
					{feed.issues.some((s) => s !== 'market' || !feed.marketRetryAt) && (
						<p className="warning">
							Не все источники ответили ·{' '}
							{feed.issues.filter((s) => s !== 'market' || !feed.marketRetryAt).join(', ')}. Используем
							последние сохранённые данные.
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
				{m.problem && <p className="warning">{m.problem}</p>}
				{m.tab === 'today' ? (
					<>
						<Hero m={m} art={art} />
						<a className="goalStrip" href="#desk">
							<BriefcaseBusiness size={18} />
							<b>Мой план</b>
							<span>
								{m.person.budget} мин · {m.person.onlyMine ? 'Мои реликвии' : 'Все доступные'}
							</span>
							{m.plan[0] && (
								<strong>
									{m.plan[0].r.id} × {m.plan[0].runs} · ≈ {num(m.plan[0].expected)} <Plat />
								</strong>
							)}
							{m.targets.some((t) => t.met) && (
								<b className="reached">По цели · {m.targets.filter((t) => t.met).length}</b>
							)}
							<ArrowRight size={17} />
						</a>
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
				) : m.tab === 'desk' ? (
					<Suspense fallback={<p className="empty">Загружаем план…</p>}>
						<Desk m={m} />
					</Suspense>
				) : m.tab === 'builds' ? (
					<Suspense fallback={<p className="empty">Загружаем сборки…</p>}>
						<Builds key={['pilots', 'frames', 'community'].includes(m.id) ? m.id : 'guides'} m={m} />
					</Suspense>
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
