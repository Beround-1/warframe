import { useMemo, useState, useEffect } from 'react';
import { ChartNoAxesCombined, Timer, Coins } from 'lucide-react';
import { chooseBuild, loadouts } from '../../data/loadouts';
import { methodReturn } from '../../utils/analysis';
import { Head, Plat, Outside, RowLink } from './Atoms';
import { type Model, num, itemUrl, route } from './model';

export function Compare({ m }: { m: Model }) {
	const [times, setTimes] = useState<Record<string, number>>({});
	const [method, setMethod] = useState('');
	const [budget, plan] = useState(60);
	const [editing, pin] = useState('');
	useEffect(() => {
		pin('');
		if (m.key && matchMedia('(max-width:935px)').matches)
			document.querySelector('.cycle')?.scrollIntoView({ block: 'start' });
	}, [m.key]);
	const list = useMemo(
		() =>
			(m.catalog?.methods ?? [])
				.map((x) => {
					const minutes = times[x.node] || x.minutes;
					const stats = methodReturn(x, m.reference ? m.prices : m.farmPrices, minutes)!;
					return { ...x, minutes, stats };
				})
				.sort((a, b) => b.stats.rate - a.stats.rate),
		[m.catalog, m.farmPrices, m.prices, m.reference, times]
	);
	const filtered = list.filter((x) => !method || method === x.mode);
	const chosen = filtered.find((x) => x.node === (editing || m.key)) ?? filtered[0];
	const best = m.routes.find((x) => x.ready);
	const max = Math.max(1, filtered[0]?.stats.rate ?? 0, best?.rate ?? 0);
	const build = loadouts.find((b) => b.id === chooseBuild(chosen?.mode ?? ''));
	if (m.reference && !list.some((x) => x.stats.covered))
		return (
			<section className="panel">
				<Head icon={<Timer />} label="Фарм Прайм-деталей" />
				<p>
					Для сравнения с другими миссиями нужны актуальные цены модов. В сводке WFInfo есть
					Прайм-детали, поэтому пока можно сравнить реликвии.
				</p>
				<RowLink href="#farm">Выбрать разлом и реликвию</RowLink>
			</section>
		);
	if (!chosen)
		return (
			<p className="empty">
				Нет таблиц миссий для сравнения. <a href="#farm">Вернуться к разломам</a>
			</p>
		);
	const nTrips = Math.floor(budget / chosen.minutes);
	const groups = [...new Set(list.map((x) => x.mode))];
	return (
		<div className="columns comparePage">
			<section className="panel">
				<Head icon={<ChartNoAxesCombined />} label="Ожидаемая платина в час" />
				<div className="chips">
					{['', ...groups].map((k) => (
						<button key={k} aria-pressed={method === k} onClick={() => setMethod(k)}>
							{k || 'Все'}
						</button>
					))}
				</div>
				<p className="help">
					{m.daily
						? 'Основа расчёта — дневные цены продавцов. Это сумма выставления предметов. '
						: m.reference
							? 'Для разломов используется WFInfo, для остальных узлов — доступные рыночные данные. '
							: ''}
					У разлома учитываем выбранные настройки группы и добычи. У других миссий считаем только
					передаваемые моды, мистификаторы, детали и чертежи из наград ротаций. Это нижняя оценка без
					продажи реликвий и добычи с врагов. Исключаем выбросы и цены с объёмом меньше пяти единиц или
					одной точкой.
				</p>
				{best && (
					<a className="earnRow leadEarn" href={route(best.f, best.best?.r)}>
						<div>
							<b>
								{best.best?.r.id} · {best.f.mission}
							</b>
							<small>
								Разлом · {best.duration + m.options.acquire} мин ·{' '}
								{m.options.acquire ? 'с добычей' : 'из запаса'}
							</small>
						</div>
						<strong>
							{num(best.rate)} <Plat />
						</strong>
						<span className="meter">
							<i style={{ width: (best.rate / max) * 100 + '%' }} />
						</span>
					</a>
				)}
				<div className="scrollList earnList">
					{filtered.map((x) => (
						<a
							key={x.node}
							className="earnRow"
							href={'#farm/compare/' + encodeURIComponent(x.node)}
							aria-current={x.node === chosen.node ? 'page' : undefined}
						>
							<div>
								<b>{x.node}</b>
								<small>
									{x.mode} · {x.minutes} мин · Цены {x.stats.covered}/{x.stats.total}
								</small>
							</div>
							<strong>
								{x.stats.covered ? '≥ ' + num(x.stats.rate) : '—'} <Plat />
							</strong>
							<span className="meter">
								<i style={{ width: (x.stats.rate / max) * 100 + '%' }} />
							</span>
						</a>
					))}
				</div>
			</section>
			<div className="stack">
				<section className="panel cycle">
					<Head icon={<Timer />} label="План забега" />
					<h3>{chosen.node}</h3>
					<p>
						{chosen.mode} · {chosen.objective} · {chosen.rotation.split('').join(' → ')}
					</p>
					<div className="reportTools">
						<label className="field">
							<span>Минут за цикл</span>
							<input
								type="number"
								key={chosen.node}
								min="1"
								max="180"
								value={times[chosen.node] || ''}
								placeholder={String(chosen.minutes)}
								onChange={(e) => {
									const n = Number(e.target.value);
									pin(chosen.node);
									if (n >= 0 && n <= 180 && Number.isInteger(n))
										setTimes({ ...times, [chosen.node]: n });
								}}
							/>
						</label>
						<label className="field">
							<span>Время на игру</span>
							<select value={budget} onChange={(e) => plan(Number(e.target.value))}>
								{[30, 60, 90, 120, 180].map((t) => (
									<option key={t} value={t}>
										{t} мин
									</option>
								))}
							</select>
						</label>
					</div>
					<div className="duoStats">
						<div>
							<small>За цикл</small>
							<strong>
								{chosen.stats.covered ? '≥ ' + num(chosen.stats.ev, 2) : '—'} <Plat />
							</strong>
						</div>
						<div>
							<small>Полных циклов · {nTrips}</small>
							<strong>
								{chosen.stats.covered ? '≥ ' + num(nTrips * chosen.stats.ev) : '—'} <Plat />
							</strong>
						</div>
					</div>
					<p className="help">
						Время {times[chosen.node] ? 'задано вручную' : 'примерное, его можно изменить'}. Открытый
						узел и успешное завершение всех этапов обязательны. Продажа потребует отдельного времени.
						Сравнение по текущим ценам не гарантирует доход.
					</p>
					{build && <RowLink href={'#builds/' + build.id}>Сборка · {build.name}</RowLink>}
				</section>
				<section className="panel">
					<Head icon={<Coins />} label="Вклад наград" count={chosen.stats.total} />
					<p className="help">
						За каждый этап умножаем цену на шанс выпадения и число повторов ротации. Неизвестные цены
						пропускаем.
					</p>
					<div className="scrollList">
						{chosen.stats.drops.map((w, i) => (
							<RowLink key={i} href={itemUrl(w.key)}>
								<span className="vertical">
									<b>{m.catalog?.items[w.key].ru}</b>
									<small>
										{w.rotation} ×{w.count} · {num(w.chance, 2)}% ·{' '}
										{w.price ? num(w.price) + ' пл.' : 'нет цены'}
									</small>
								</span>
								<b>
									{w.price ? num(w.value, 2) : '—'} <Plat />
								</b>
							</RowLink>
						))}
					</div>
					<div className="between actions">
						<Outside url="https://www.warframe.com/droptables">Награды</Outside>
						<Outside url="https://wiki.warframe.com/w/Mission_Rewards">Порядок ротаций</Outside>
					</div>
				</section>
			</div>
		</div>
	);
}
