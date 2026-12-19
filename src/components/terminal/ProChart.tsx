import { useEffect, useState, useRef } from 'react';
import { HOUR, DAY, type Series, type Point } from '../../utils/tenno';
import { moving } from '../../utils/pro';
export const fmt = (n?: number) =>
	n == null || !Number.isFinite(n) ? '—' : n.toLocaleString('ru', { maximumFractionDigits: 2 });
export const signed = (v?: number) => (v == null ? '—' : (v > 0 ? '+' : '') + fmt(v));
const price = (p: Point) => p.bar?.[3] ?? p.price;
const up = '#61e0c0',
	down = '#ff8896',
	blue = '#83ccff',
	gold = '#f5cd83';
const rgb = ['#dfabff', '#ffad72'];
export function ProChart({
	series,
	others,
	now,
}: {
	series?: Series;
	others: { name: string; series?: Series }[];
	now: number;
}) {
	const [days, period] = useState(30),
		[line, mode] = useState(false),
		[ma, average] = useState(true);
	const [range, change] = useState({ size: 0, end: 0 }),
		[cursor, point] = useState<number>();
	const [width, resize] = useState(780);
	const host = useRef<HTMLDivElement>(null),
		drag = useRef<{ x: number; end: number } | null>(null);
	useEffect(() => {
		const observer = new ResizeObserver((e) => resize(Math.max(210, e[0].contentRect.width)));
		observer.observe(host.current!);
		return () => observer.disconnect();
	}, []);
	const step = days === 1 ? HOUR : DAY,
		key = days === 1 ? 'hourly' : 'daily';
	const endTime = Math.floor(now / step) * step;
	const full = (series?.[key] || []).filter((p) => p.t < endTime);
	const data = full.filter((p) => p.t >= endTime - days * DAY);
	const size = Math.min(data.length, range.size || data.length),
		end = Math.min(data.length - size, range.end);
	const start = data.length - end - size,
		rows = data.slice(start, start + size);
	const label = (t: number) =>
		new Date(t).toLocaleString(
			'ru',
			days === 1
				? { hour: '2-digit', minute: '2-digit' }
				: { day: 'numeric', month: 'short', timeZone: 'UTC' }
		);
	const avg = (i: number, n: number) => moving(full, full.length - data.length + start + i, n, step);
	const compare = others.length > 0;
	const lines = [
		rows,
		...others.map((o) => {
			const map = new Map(o.series?.[key]?.map((p) => [p.t, p]));
			return rows.map((p) => map.get(p.t));
		}),
	];
	const base = rows.findIndex((_, j) => lines.every((l) => !!l[j]));
	const traces = lines.map((ps) =>
		ps.map((p) => (p && ps[base] ? (price(p) / price(ps[base]) - 1) * 100 : undefined))
	);
	const vals = compare
		? traces.flat().filter((v): v is number => v != null)
		: rows.flatMap((p, i) => [
				...(line ? [price(p)] : p.bar || [p.price]),
				...(ma ? [avg(i, 7) ?? p.price, avg(i, 20) ?? p.price] : []),
			]);
	const hi = Math.max(...vals, 0),
		lo = vals.length ? Math.min(...vals) : 0;
	const pad = Math.max(0.1, (hi - lo) * 0.1);
	const maxVol = Math.max(1, ...rows.map((p) => p.volume)),
		w = width - 65;
	const x = (i: number) => ((i + 0.5) * w) / size + 5,
		y = (v: number) => 12 + ((hi + pad - v) * 216) / (hi - lo + pad * 2);
	const i = Math.min(size - 1, cursor ?? size - 1),
		p = rows[i];
	function path(list: (number | undefined)[]) {
		return list
			.map((v, i) =>
				v == null
					? ''
					: (i === 0 || list[i - 1] == null || rows[i].t - rows[i - 1].t > step ? 'M' : 'L') +
						x(i) +
						' ' +
						y(v)
			)
			.join(' ');
	}
	function zoom(f: number) {
		const n = Math.min(data.length, Math.max(5, Math.round(size * f)));
		change({
			size: n,
			end: Math.min(data.length - n, Math.max(0, end + Math.round((size - n) * (1 - (i + 0.5) / size)))),
		});
		point(undefined);
	}
	const barWidth = Math.max(1, Math.min(18, (w / size) * 0.65));
	return (
		<>
			<div className="proRow toolsPro">
				{[1, 7, 30, 90, 365].map((d) => (
					<button
						key={d}
						aria-pressed={days === d}
						onClick={() => {
							period(d);
							change({ size: 0, end: 0 });
							point(undefined);
						}}
					>
						{d === 1 ? '24 ч' : d === 365 ? 'Год' : d + ' д'}
					</button>
				))}
				{!compare && (
					<>
						<button onClick={() => mode(!line)}>{line ? 'К свечам' : 'К линии'}</button>
						<button aria-pressed={ma} onClick={() => average(!ma)}>
							MA 7 / 20
						</button>
					</>
				)}
				<button aria-label="Увеличить" onClick={() => zoom(0.7)}>
					＋
				</button>
				<button aria-label="Уменьшить" onClick={() => zoom(1.5)}>
					−
				</button>
				<button onClick={() => change({ size: 0, end: 0 })}>Сброс</button>
			</div>
			<div ref={host} className="proChart">
				{p ? (
					<>
						<div className="proLegend">
							{label(p.t)}
							{'　'}
							{compare ? (
								<>
									{traces.map((l, n) => (
										<b key={n} style={{ color: n ? rgb[n - 1] : blue }}>
											{n ? others[n - 1].name : 'Основной'} {l[i] == null ? 'нет базы' : signed(l[i]) + '%'}　
										</b>
									))}
								</>
							) : (
								<>
									{p.bar
										? 'O ' +
											fmt(p.bar[0]) +
											'　H ' +
											fmt(p.bar[1]) +
											'　L ' +
											fmt(p.bar[2]) +
											'　C ' +
											fmt(p.bar[3])
										: 'Средняя ' + fmt(p.price)}
									{'　'}Объём {fmt(p.volume)}
									{ma && (
										<>
											<b style={{ color: gold }}>　MA7 {fmt(avg(i, 7))}</b>
											<b style={{ color: blue }}>　MA20 {fmt(avg(i, 20))}</b>
										</>
									)}
								</>
							)}
						</div>
						<svg
							width="100%"
							height="322"
							viewBox={'0 0 ' + width + ' 322'}
							role="img"
							aria-label="Закрытые ордера и объёмы"
							style={{ touchAction: 'pan-y', cursor: drag.current ? 'grabbing' : 'crosshair' }}
							onWheel={(e) => {
								if (e.ctrlKey || e.shiftKey) zoom(e.deltaY < 0 ? 0.75 : 1.35);
							}}
							onPointerDown={(e) => {
								e.currentTarget.setPointerCapture(e.pointerId);
								drag.current = { x: e.clientX, end };
							}}
							onPointerMove={(e) => {
								const pos = e.clientX - e.currentTarget.getBoundingClientRect().left;
								point(Math.max(0, Math.min(size - 1, Math.floor(((pos - 5) * size) / w))));
								if (drag.current)
									change({
										size,
										end: Math.min(
											data.length - size,
											Math.max(0, drag.current.end + Math.round(((e.clientX - drag.current.x) * size) / w))
										),
									});
							}}
							onLostPointerCapture={() => {
								drag.current = null;
							}}
							onPointerLeave={() => point(undefined)}
						>
							{[0, 1, 2, 3, 4].map((j) => {
								const v = lo - pad + ((hi - lo + pad * 2) * j) / 4;
								return (
									<g key={j}>
										<path d={'M0 ' + y(v) + 'h' + (w + 7)} stroke="#24394e" />
										<text x={w + 11} y={y(v) + 4}>
											{fmt(v)}
											{compare ? '%' : ''}
										</text>
									</g>
								);
							})}
							{rows.map((r, j) => {
								const c = r.bar ? (r.bar[3] >= r.bar[0] ? up : down) : blue;
								const v = (r.volume / maxVol) * 49;
								return (
									<g key={r.t}>
										{!compare &&
											!line &&
											(r.bar ? (
												<>
													<path stroke={c} d={'M' + x(j) + ' ' + y(r.bar[1]) + 'V' + y(r.bar[2])} />
													<rect
														x={x(j) - barWidth / 2}
														width={barWidth}
														y={Math.min(y(r.bar[0]), y(r.bar[3]))}
														height={Math.max(1.7, Math.abs(y(r.bar[3]) - y(r.bar[0])))}
														fill={c}
													/>
												</>
											) : (
												<circle cx={x(j)} cy={y(r.price)} r={3} fill={blue} />
											))}
										<rect
											x={x(j) - barWidth / 2}
											y={291 - v}
											height={v}
											width={barWidth}
											fill={c}
											opacity=".55"
										/>
										{j % Math.ceil(size / Math.max(1, Math.floor(w / 76))) === 0 && (
											<text x={Math.max(22, x(j))} y="313" textAnchor="middle">
												{label(r.t)}
											</text>
										)}
									</g>
								);
							})}
							{compare ? (
								traces.map((l, n) => (
									<path key={n} stroke={n ? rgb[n - 1] : blue} fill="none" strokeWidth={2} d={path(l)} />
								))
							) : (
								<>
									{line && <path d={path(rows.map(price))} stroke={up} strokeWidth={2} fill="none" />}
									{ma &&
										[7, 20].map((n) => (
											<path
												key={n}
												d={path(rows.map((_, j) => avg(j, n)))}
												fill="none"
												stroke={n === 7 ? gold : blue}
												strokeWidth={1.6}
											/>
										))}
								</>
							)}
							<path stroke="#b0cde8" strokeDasharray="3 5" d={'M' + x(i) + ' 8V294'} />
						</svg>
						<small>
							{size} из {days === 1 ? 24 : days} {days === 1 ? 'часов' : 'дней'} · {label(rows[0].t)} —{' '}
							{label(rows.at(-1)!.t)}.{' '}
							{compare
								? 'Изменение от первой общей точки. Объём основного предмета.'
								: 'Точки без свечи — средневзвешенная цена.'}{' '}
							{rows.some((r, j) => j && r.t - rows[j - 1].t > step) && 'Есть пропуски. '}Масштаб ± ·
							перетаскивай график.
						</small>
					</>
				) : (
					<p>Нет закрытых ордеров за выбранный период. Попробуй другой интервал.</p>
				)}
			</div>
		</>
	);
}
