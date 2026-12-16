import { memo, useEffect, useRef } from 'react';
import { init, use } from 'echarts/core';
import { LineChart, BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, MarkLineComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import { HOUR, DAY, type WindowSize, type Point } from '../../utils/tenno';
import { num } from './model';
use([LineChart, BarChart, GridComponent, TooltipComponent, MarkLineComponent, SVGRenderer]);

export default memo(function PriceChart({
	rows,
	events,
	days,
	end,
	book,
	prime = false,
	farm = false,
}: {
	rows: Point[];
	events: string;
	days: WindowSize;
	end: number;
	book: boolean;
	prime?: boolean;
	farm?: boolean;
}) {
	const el = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!el.current) return;
		const chart = init(el.current, undefined, { renderer: 'svg' });
		const step = days === 1 ? HOUR : DAY;
		const n = (days * DAY) / step;
		const time = Array.from({ length: n }, (_, i) => end - (n - i) * step);
		const data = time.map((t) => rows.find((r) => Math.floor(r.t / step) * step === t));
		const markers: { t: number; label: string }[] = JSON.parse(events);
		function draw() {
			const css = getComputedStyle(document.body);
			const color = (name: string) => css.getPropertyValue('--' + name).trim();
			const accent = color('accent');
			const labels = time.map((t) =>
				new Date(t)
					.toISOString()
					.slice(days === 1 ? 11 : 5, days === 1 ? 16 : 10)
					.split('-')
					.reverse()
					.join('.')
			);
			const grid = { left: 9, right: 38, top: 14, bottom: 27 };
			const interval = Math.ceil(n / (chart.getWidth() < 360 ? 4 : 7)) - 1;
			chart.setOption(
				{
					animation: false,
					grid,
					tooltip: {
						trigger: 'axis',
						confine: true,
						renderMode: 'richText',
						backgroundColor: color('surface'),
						borderColor: color('line'),
						textStyle: { color: color('ink') },
						formatter: (entries: { dataIndex: number }[]) => {
							const i = entries[0]?.dataIndex;
							const p = data[i];
							return (
								labels[i] +
								' UTC\n' +
								(p
									? num(p.price, 2) +
										(farm
											? ' пл./ч'
											: ' пл.\n' +
												(prime ? 'Объём за день' : book ? 'Предложения' : 'Объём') +
												'  ' +
												num(p.volume))
									: 'Нет данных')
							);
						},
					},
					xAxis: {
						type: 'category',
						data: labels,
						axisTick: { show: false },
						axisLine: { show: false },
						axisLabel: { interval, hideOverlap: true, color: color('muted'), fontSize: 10 },
					},
					yAxis: [
						{
							type: 'value',
							scale: true,
							position: 'right',
							splitNumber: 4,
							axisLabel: { color: color('muted'), fontSize: 10, formatter: (x: number) => num(x, 2) },
							min: ({ min, max }: { min: number; max: number }) =>
								Math.max(0, Math.floor(min - Math.max(0.1, (max - min) * 0.28))),
							splitLine: { lineStyle: { color: color('line'), type: 'dashed' } },
						},
						{ type: 'value', show: false, max: Math.max(1, ...rows.map((p) => p.volume)) * 3.6 },
					],
					series: [
						{
							type: 'bar',
							yAxisIndex: 1,
							barMaxWidth: 22,
							itemStyle: { color: color('volume'), borderRadius: [2, 2, 0, 0] },
							data: data.map((p) => p?.volume ?? null),
						},
						{
							type: 'line',
							smooth: false,
							showSymbol: true,
							symbol: 'circle',
							symbolSize: days === 7 ? 6 : 4,
							lineStyle: { color: accent, width: 2.3 },
							itemStyle: { color: accent },
							connectNulls: false,
							areaStyle: {
								color: {
									type: 'linear',
									x: 0,
									y: 0,
									x2: 0,
									y2: 1,
									colorStops: [
										{ offset: 0, color: accent + '42' },
										{ offset: 1, color: accent + '02' },
									],
								},
							},
							data: data.map((p) => p?.price ?? null),
							markLine: {
								symbol: 'none',
								silent: true,
								lineStyle: { color: color('muted'), type: 'dotted' },
								label: { color: color('ink'), fontSize: 10, position: 'insideEndTop', formatter: '{b}' },
								data: markers
									.filter((m) => m.t >= time[0] && m.t < end)
									.map((m) => ({ name: m.label, xAxis: Math.floor((m.t - time[0]) / step) })),
							},
						},
					],
				},
				true
			);
		}
		draw();
		const resize = new ResizeObserver(() => {
			chart.resize();
			draw();
		});
		resize.observe(el.current);
		window.addEventListener('wf:settings-changed', draw);
		return () => {
			resize.disconnect();
			window.removeEventListener('wf:settings-changed', draw);
			chart.dispose();
		};
	}, [rows, events, days, end, book, farm, prime]);
	return <div className="chart" ref={el} aria-hidden="true" />;
});
