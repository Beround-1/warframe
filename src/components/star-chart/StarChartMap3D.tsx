import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Crosshair, Minus, Plus } from 'lucide-react';
import { withBase } from '../../utils/url';
import { destinations, type BodyId, type Destination, type Coordinates } from './origin';
import type { mountOrrery, AtlasView } from './orrery';

function fallbackStyle(body: Destination) {
	const poster = body.map
		? 'url("' + withBase('/textures/origin/overview/' + body.map + '.webp') + '")'
		: 'none';
	return { '--poster': poster, '--rim': body.rim } as CSSProperties;
}

export function StarChartMap3D({
	view,
	onSelect,
	counts,
	markers,
	filtered,
}: {
	view: AtlasView;
	onSelect: (body: Destination) => void;
	counts: Map<BodyId, number>;
	markers: Map<BodyId, string>;
	filtered: boolean;
}) {
	const host = useRef<HTMLDivElement>(null);
	const frame = useRef<HTMLDivElement>(null);
	const pins = useRef(new Map<BodyId, HTMLButtonElement>());
	const scene = useRef<ReturnType<typeof mountOrrery> | null>(null);
	const state = useRef(view);
	state.current = {
		...view,
		signals: new Set([...counts].filter(([id, n]) => n && (!filtered || markers.has(id))).map(([id]) => id)),
		highlights: filtered ? new Set(markers.keys()) : undefined,
	};
	const [status, setStatus] = useState<'loading' | 'ready' | 'static'>('loading');

	useEffect(() => {
		let mounted = true;
		function fallback() {
			if (!mounted) return;
			scene.current?.dispose();
			scene.current = null;
			for (const pin of pins.current.values()) {
				pin.style.removeProperty('transform');
				pin.hidden = false;
			}
			setStatus('static');
		}
		import('./orrery')
			.then(({ mountOrrery }) => {
				if (!mounted || !host.current || !frame.current) return;
				scene.current = mountOrrery(host.current, frame.current, pins.current, state, fallback);
				setStatus('ready');
			})
			.catch(fallback);
		return () => {
			mounted = false;
			scene.current?.dispose();
			scene.current = null;
		};
	}, []);
	useEffect(() => {
		scene.current?.refresh();
	}, [
		view.path?.join(),
		view.focus,
		view.deimos,
		view.duviri,
		filtered,
		[...markers.keys()].join(),
		[...counts.keys()].join(),
	]);
	const active = destinations.find((body) => body.id === view.focus);

	return (
		<>
			<div ref={host} className={'scCanvas ' + status} aria-hidden="true" />
			<div ref={frame} className="scFrame" aria-hidden="true">
				{active && status !== 'ready' && <span style={fallbackStyle(active)} className="scPlaceholder" />}
			</div>
			<div
				className={'scLabels ' + status}
				hidden={!!view.focus}
				role="group"
				aria-label="Выбор пункта назначения"
			>
				{destinations.map((body) => {
					const count = counts.get(body.id) ?? 0;
					const position = ([x, y]: Coordinates) => [x + '%', y + '%'];
					const [x, y] = position(body.wide),
						[tx, ty] = position(body.tall);
					return (
						<button
							key={body.id}
							type="button"
							className={'scPin' + (filtered ? (markers.has(body.id) ? ' matched' : ' muted') : '')}
							aria-label={body.name}
							title={count ? body.name + ' · Разломы Бездны ' + count : body.name}
							style={
								{
									...fallbackStyle(body),
									'--x': x,
									'--y': y,
									'--tx': tx,
									'--ty': ty,
									'--rim': body.rim,
									'--size': body.size,
								} as CSSProperties
							}
							ref={(node) => {
								if (node) pins.current.set(body.id, node);
								else pins.current.delete(body.id);
							}}
							onClick={() => onSelect(body)}
						>
							<span className="scHit" />
							<span className="scLabel">
								{!filtered && count > 0 && <i aria-hidden="true" />}
								{body.name}
								{markers.has(body.id) && <b>{markers.get(body.id)}</b>}
							</span>
						</button>
					);
				})}
			</div>
			{status === 'ready' ? (
				<div className="scTools">
					<button
						type="button"
						title="Отдалить"
						aria-label="Отдалить"
						onClick={() => scene.current?.magnify(0.8)}
					>
						<Minus />
					</button>
					<button
						type="button"
						title="Сбросить ракурс"
						aria-label="Сбросить ракурс"
						onClick={() => scene.current?.reset()}
					>
						<Crosshair />
					</button>
					<button
						type="button"
						title="Приблизить"
						aria-label="Приблизить"
						onClick={() => scene.current?.magnify(1.25)}
					>
						<Plus />
					</button>
				</div>
			) : (
				<span className="scRender" role="status">
					{status === 'static' ? 'Плоская карта · WebGL недоступен' : 'Загрузка орбит…'}
				</span>
			)}
		</>
	);
}
