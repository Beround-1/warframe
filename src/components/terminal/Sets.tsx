import { useMemo, useState } from 'react';
import { Layers3, Scale, Search } from 'lucide-react';
import { type Model, num, date, itemUrl } from './model';
import { Head, RowLink, Plat, Outside } from './Atoms';
import { dailySource, recentBoard } from '../../utils/daily';
import { bundles } from '../../utils/workbench';
import { MarketNav } from './Research';

export function Sets({ m }: { m: Model }) {
	const [q, query] = useState(''),
		[mode, sort] = useState(0),
		[picked, pick] = useState('');
	const all = useMemo(() => bundles(m.board, m.catalog), [m.board, m.catalog]);
	const list = all
		.filter(
			(x) =>
				(x.f.ru + ' ' + x.f.name).toLowerCase().includes(q.toLowerCase().trim()) &&
				(mode === 0 || (mode === 1 && (x.diff ?? 0) > 0) || (mode === 2 && (x.diff ?? 0) < 0))
		)
		.sort((a, b) => Math.abs(b.diff ?? 0) - Math.abs(a.diff ?? 0));
	const chosen = list.find((x) => x.slug === picked) ?? list[0];
	return (
		<>
			<div className="pageTitle">
				<div>
					<small>ПРАЙМ · ЦЕНЫ ПРОДАВЦОВ</small>
					<h1>Комплект или детали</h1>
				</div>
				{m.board && <small>{date(m.board.dates.at(-1)!, true)} · Yumeo</small>}
			</div>
			<MarketNav id="sets" />
			{m.board && !recentBoard(m.board, m.now) && (
				<p className="warning">Архив старше 36 часов. Сравнение доступно только для справки.</p>
			)}
			<div className="columns">
				<section className="panel">
					<Head icon={<Scale />} label="Сравнение цен" count={list.length} />
					<label className="search">
						<Search size={18} />
						<input
							type="search"
							aria-label="Поиск по комплектам"
							placeholder="Фрейм на русском или английском"
							value={q}
							onChange={(e) => query(e.target.value)}
						/>
					</label>
					<div className="chips">
						{['Все', 'Дешевле целиком', 'Дешевле по частям'].map((s, i) => (
							<button key={s} aria-pressed={i === mode} onClick={() => sort(i)}>
								{s}
							</button>
						))}
					</div>
					<div className="boardRow labels">
						<span>Фрейм</span>
						<span>Набор</span>
						<span>Детали</span>
						<span>Разница</span>
					</div>
					<div className="boardList scrollList">
						{list.map((x) => (
							<button
								key={x.slug}
								className="boardRow"
								aria-pressed={chosen.slug === x.slug}
								onClick={() => {
									pick(x.slug);
									if (matchMedia('(max-width:935px)').matches)
										document.querySelector('.setStudy')?.scrollIntoView({ block: 'start' });
								}}
							>
								<span className="vertical">
									<b>{x.f.ru}</b>
									<small>{x.f.name}</small>
								</span>
								<b>{num(x.price)}</b>
								<b>{num(x.total)}</b>
								<span>{x.diff == null ? '—' : num(Math.abs(x.diff)) + ' пл.'}</span>
							</button>
						))}
						{!list.length && (
							<p className="empty">
								{m.board
									? 'Подходящих комплектов нет.'
									: m.boardError || m.error
										? 'Архив недоступен.'
										: 'Получаем снимки…'}
							</p>
						)}
					</div>
				</section>
				{chosen && (
					<section className="panel setStudy">
						<Head icon={<Layers3 />} label={chosen.f.ru} />
						<div className="setPortrait">
							<img
								alt=""
								width="148"
								height="148"
								src={'https://cdn.warframestat.us/img/' + chosen.f.image}
								onError={(e) => (e.currentTarget.hidden = true)}
								key={chosen.f.image}
							/>
							<div>
								<b>
									{chosen.diff === undefined
										? 'Не все цены известны'
										: chosen.diff === 0
											? 'Цена одинакова'
											: chosen.diff > 0
												? 'Дешевле целиком'
												: 'Дешевле по частям'}
								</b>
								{chosen.diff != null && (
									<strong>
										Δ {num(Math.abs(chosen.diff))} <Plat />
									</strong>
								)}
								<small>
									{chosen.price && chosen.total
										? 'Набор ' + chosen.price + ' · детали ' + chosen.total + ' пл.'
										: 'Сверь цены на рынке'}
								</small>
							</div>
						</div>
						<RowLink href={itemUrl(chosen.slug)}>
							<b>Весь комплект</b>
							<span>{num(chosen.price)} пл.</span>
						</RowLink>
						{chosen.parts.map((p) => (
							<RowLink key={p.id} href={itemUrl(p.id)}>
								<span>{m.catalog?.items[p.id]?.ru?.replace(/^.*?: /, '') ?? p.id}</span>
								<b>{num(p.price)} пл.</b>
							</RowLink>
						))}
						<p className="help">
							Сравниваем комплект с четырьмя чертежами на одном дневном снимке. Учитываем по одной
							единице. Все объявления могут быть у разных продавцов, проверь их перед обменом.
						</p>
						<RowLink href={'#builds/frames/' + chosen.f.id}>Параметры и моды</RowLink>
						<Outside url={dailySource}>Снимки Yumeo</Outside>
					</section>
				)}
			</div>
		</>
	);
}
