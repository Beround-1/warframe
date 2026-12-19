import { useState } from 'react';
import {
	Users,
	CircleUser,
	Aperture,
	BookOpen,
	BriefcaseBusiness,
	ChartNoAxesCombined,
	CheckCheck,
	Compass,
	Menu,
	Moon,
	Newspaper,
	Orbit,
	Settings2,
	Shield,
	Sparkles,
	Store,
	Sun,
	X,
} from 'lucide-react';
import { withBase } from '../../utils/url';
import { Emblem } from './Atoms';
import { names } from './model';

/** Shared top navigation bar for Tenno OS terminal and Star Chart pages. */
export function SiteHeader({ active, rootBase = false }: { active: string; rootBase?: boolean }) {
	const [open, set] = useState(false);
	const tabHref = (key: string) => (rootBase ? withBase('/#' + key) : '#' + key);
	const links = [
		['today', tabHref('today'), names.today, Aperture, undefined],
		['ops', tabHref('ops'), names.ops, Orbit, undefined],
		['farm', tabHref('farm'), names.farm, Orbit, undefined],
		['market', tabHref('market/pro'), names.market, ChartNoAxesCombined, 'Tenno Market Pro'],
		['baro', tabHref('baro'), names.baro, Store, undefined],
		['builds', tabHref('builds'), names.builds, Newspaper, undefined],
		['desk', tabHref('desk'), names.desk, BriefcaseBusiness, undefined],
		['star-chart', withBase('/star-chart/'), 'Карта', Compass, 'Звёздная карта и циклы миров'],
		['arsenal', withBase('/arsenal/'), 'Арсенал', Shield, undefined],
		['glyphs', withBase('/glyphs/'), 'Глифы', Sparkles, 'Бесплатные промокоды и глифы авторов'],
		['relay', withBase('/relay/'), 'Реле', Users, 'Сообщество Тэнно'],
		['profile', withBase('/profile/'), 'Профиль', CircleUser, 'Профиль Тэнно'],
		['wiki', withBase('/wiki/'), 'Кодекс', BookOpen, undefined],
	] as const;

	return (
		<header
			className="top"
			onKeyDown={(e) => {
				if (e.key === 'Escape') set(false);
			}}
		>
			<div className="shell mast">
				<a className="brand" title="В Орбитер" href={tabHref('orbiter')} onClick={() => set(false)}>
					<Emblem />
					<span>
						TENNO <b>OS</b>
					</span>
				</a>
				<nav className={open ? 'open' : ''} id="nav" aria-label="Навигация" onClick={() => set(false)}>
					{links.map(([id, link, name, Icon, title]) => (
						<a key={id} href={link} title={title} aria-current={id === active ? 'page' : undefined}>
							<Icon size={17} />
							{name}
						</a>
					))}
				</nav>
				<div className="tools">
					<button className="iconBtn" aria-label="Задачи Тэнно" title="Задачи Тэнно" data-open-tenno-tasks="">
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
