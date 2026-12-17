import { useId, type ReactNode, type Ref } from 'react';
import {
	ArrowDownRight,
	ArrowUpRight,
	ChevronRight,
	Star,
	ExternalLink,
	ArrowRight,
} from 'lucide-react';
import { num, type Model } from './model';

export function Emblem() {
	return (
		<svg width="42" height="40" viewBox="0 0 48 44" fill="currentColor" aria-hidden="true">
			<path d="M24 1 33 14 24 36 15 14zM1 8l11 5 8 21L7 21Zm46 0-11 5-8 21 13-13zM5 26l19 13 19-13-19 17z" />
			<path fill="var(--surface)" d="m24 9 3 6-3 11-3-11z" />
		</svg>
	);
}
const pigments: Record<string, string> = {
	Lith: '#bc7045',
	Meso: '#709187',
	Neo: '#7784b3',
	Axi: '#c99539',
	Requiem: '#af5064',
	Omnia: '#9664c3',
};
export function RelicIcon({ tier }: { tier: string }) {
	const id = useId();
	return (
		<svg viewBox="0 0 48 48" className="relicIcon" aria-hidden="true">
			<defs>
				<radialGradient id={id} cx=".37" cy=".23" r=".8">
					<stop stopColor="#fff4ce" />
					<stop offset=".43" stopColor={pigments[tier] ?? '#8ec7cb'} />
					<stop offset="1" stopColor="#1b2130" />
				</radialGradient>
			</defs>
			<path
				d="M24 2 38 9 45 24 37 39 24 46 10 39 3 24 10 9Z"
				fill={`url(#${id})`}
				stroke="#29303b"
				strokeWidth=".8"
			/>
			<g fill="none" stroke="#ffe7ad" strokeWidth="1.1">
				<path d="m24 4 9 13 10 7-10 7-9 13-9-13-10-7 10-7z" />
				<path
					d="M11 10q13 11 26 0M11 38q13-11 26 0M11 10q8 14 0 28M37 10q-8 14 0 28"
					stroke="#261f29"
					strokeWidth="2"
				/>
				<ellipse cx="24" cy="24" rx="8" ry="11" fill="#151d29" />
				<path d="m24 16 4 8-4 8-4-8z" fill="#99edff" />
			</g>
		</svg>
	);
}
export function Plat() {
	return (
		<svg
			className="plat"
			width="17"
			height="17"
			viewBox="0 0 18 18"
			role="img"
			aria-label="платины"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.5"
		>
			<path d="m9 1 7 4v8l-7 4-7-4V5zM2 5l7 4 7-4M9 9v8M5.5 3l7 4v7" />
		</svg>
	);
}
export function Change({ n }: { n?: number }) {
	return n == null ? (
		<span className="muted">—</span>
	) : (
		<span className={'change ' + (n < 0 ? 'loss' : n > 0 ? 'gain' : '')}>
			{n !== 0 && (n > 0 ? <ArrowUpRight /> : <ArrowDownRight />)}
			{n > 0 ? '+' : ''}
			{num(n)}%
		</span>
	);
}
export function Period({ m, long = false }: { m: Model; long?: boolean }) {
	return (
		<div className="segments" aria-label="Период">
			{(long ? ([1, 7, 30] as const) : ([1, 7] as const)).map((d) => (
				<button key={d} aria-pressed={m.options.days === d} onClick={() => m.update({ days: d })}>
					{d === 1 ? '24 ч' : d + ' д'}
				</button>
			))}
		</div>
	);
}
export function Watch({ m, slug }: { m: Model; slug: string }) {
	const on = m.favorites.includes(slug);
	return (
		<button
			className="iconBtn"
			aria-pressed={on}
			aria-label={on ? 'Убрать из избранного' : 'В избранное'}
			onClick={() => m.toggle(slug)}
		>
			<Star fill={on ? 'currentColor' : 'none'} />
		</button>
	);
}
export function Outside({ url, children }: { url: string; children: ReactNode }) {
	return (
		<a className="out" href={url} target="_blank" rel="noopener noreferrer">
			{children} <ExternalLink size={14} />
		</a>
	);
}
export function Head({
	headingRef,
	icon,
	label,
	count,
	href,
	action,
	children,
}: {
	headingRef?: Ref<HTMLHeadingElement>;
	icon: ReactNode;
	label: string;
	count?: number | string;
	href?: string;
	action?: string;
	children?: ReactNode;
}) {
	return (
		<div className="heading">
			<h2 ref={headingRef} tabIndex={headingRef ? -1 : undefined}>
				{icon}
				{label}
				{count != null && <span className="amount">{count}</span>}
			</h2>
			{href && (
				<a className="textLink" href={href}>
					{action} <ArrowRight size={16} />
				</a>
			)}
			{children}
		</div>
	);
}
export function RowLink({ href, children }: { href: string; children: ReactNode }) {
	return (
		<a href={href} className="rowLink">
			{children}
			<ChevronRight size={17} />
		</a>
	);
}
