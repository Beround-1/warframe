import { useState } from 'react';
import { ArrowUpRight, Eye, Trophy } from 'lucide-react';
import seed from '../../data/community.json';
import { frames } from '../../utils/workbench';
import { rankCommunity, gameModes, communitySource, patchWindow } from '../../utils/popularity';
import { date, num, type Model } from './model';
import { Outside } from './Atoms';

const allFrames = new Map(frames.map((f) => [f.id, f]));
type Metric = 'points' | 'views' | 'date';

export function Popularity({ m }: { m: Model }) {
	const [mode, select] = useState('');
	const [query, search] = useState('');
	const [by, sort] = useState<Metric>('points');
	const src =
		m.feed.communityBuilds && m.feed.communityBuilds.at > seed.at ? m.feed.communityBuilds : seed;
	const match = query.trim().toLowerCase().replaceAll('ё', 'е');
	const rows = rankCommunity(src.data, mode, by).filter((r) => {
		const f = allFrames.get(r.frame);
		return [f?.ru, f?.name, r.frame].some((n) => n?.toLowerCase().replaceAll('ё', 'е').includes(match));
	});
	return (
		<>
			<section className="panel communityTools">
				<div>
					<b role="status">
						Показано {rows.length} из {src.data.length}
					</b>
					<span>Снимок от {date(src.at, true)}</span>
					<Outside url={communitySource}>Noxsframe</Outside>
				</div>
				<p>
					Баллы отражают голоса на Noxsframe. У одного фрейма может быть несколько сборок. По этой
					выборке нельзя судить о частоте их использования в игре.
				</p>
				<div className="communityFilters">
					<label>
						Фрейм
						<input
							type="search"
							placeholder="Висп или Wisp"
							value={query}
							onChange={(e) => search(e.target.value)}
						/>
					</label>
					<label>
						Режим
						<select value={mode} onChange={(e) => select(e.target.value)}>
							<option value="">Все режимы</option>
							{Object.entries(gameModes).map(([v, label]) => (
								<option key={v} value={v}>
									{label}
								</option>
							))}
						</select>
					</label>
					<label>
						Сначала
						<select value={by} onChange={(e) => sort(e.target.value as Metric)}>
							<option value="points">Больше баллов</option>
							<option value="views">Больше просмотров</option>
							<option value="date">Новые сборки</option>
						</select>
					</label>
				</div>
				<p>
					Версия указана по дате или пометке автора. Совместимость с последним хотфиксом нужно проверить
					в игре.
				</p>
			</section>
			{!rows.length ? (
				<div className="panel communityTools">
					Подходящих сборок в выборке нет.{' '}
					<button
						className="textLink"
						onClick={() => {
							search('');
							select('');
						}}
					>
						Сбросить фильтры
					</button>
				</div>
			) : (
				<ol className="buildRanking">
					{rows.map((r, i) => {
						const f = allFrames.get(r.frame);
						const name = f?.ru ?? r.frame.replaceAll('_', ' ');
						return (
							<li className="panel" key={r.path}>
								<div className="rankHeading">
									<span className="rankIndex">{String(i + 1).padStart(2, '0')}</span>
									{f && (
										<img
											loading="lazy"
											alt=""
											src={'https://cdn.warframestat.us/img/' + f.image}
											onError={(e) => (e.currentTarget.hidden = true)}
										/>
									)}
									<div>
										<h3>{name}</h3>
										<span>
											{r.date.split('-').reverse().join('.')} · версия{' '}
											{patchWindow(r, m.feed.notes?.data)}
										</span>
									</div>
								</div>
								<div className="rankValues">
									<span className={by === 'points' ? 'leading' : ''}>
										<Trophy size={16} /> Баллы <b>{num(r.points, 0)}</b>
									</span>
									<span className={by === 'views' ? 'leading' : ''}>
										<Eye size={16} /> Просмотры <b>{num(r.views, 0)}</b>
									</span>
								</div>
								<p>{r.modes.map((k) => gameModes[k] ?? k).join(' · ') || 'Режимы не указаны'}</p>
								<div className="rankLinks">
									<Outside url={'https://noxsframe.com' + r.path}>Сборка на Noxsframe</Outside>
									{f && (
										<a href={'#builds/frames/' + f.id}>
											Фрейм <ArrowUpRight size={16} />
										</a>
									)}
								</div>
							</li>
						);
					})}
				</ol>
			)}
		</>
	);
}
