import { useEffect, useRef, type CSSProperties } from 'react';
import { ArrowUpRight, Box, ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react';
import pilots from '../../data/pilots.json';
import { loadouts } from '../../data/loadouts';
import { withBase } from '../../utils/url';

const url = (name: string, ext: string) => withBase('/models/' + name.toLowerCase() + '.' + ext);
const link = (i: number) => '#builds/pilots/' + pilots[(i + pilots.length) % pilots.length].guide;

function Viewer({ index }: { index: number }) {
	const pilot = pilots[index];
	const panel = useRef<HTMLDivElement>(null);
	const stop = useRef<(() => void) | undefined>(undefined);
	useEffect(() => () => stop.current?.(), []);
	async function launch() {
		const root = panel.current;
		if (!root) return;
		const start = root.querySelector<HTMLButtonElement>('[data-start]')!;
		if (start.disabled) return;
		const status = root.querySelector<HTMLElement>('[data-status]')!;
		start.disabled = true;
		status.textContent = 'Загружаю модель…';
		try {
			const { mountPilot } = await import('../../utils/pilot');
			if (!root.isConnected) return;
			const dispose = await mountPilot(root);
			if (root.isConnected) stop.current = dispose;
			else dispose?.();
		} catch {
			start.disabled = false;
			status.textContent = 'Не удалось открыть 3D. Проверь подключение и поддержку WebGL 2.';
		}
	}
	return (
		<div
			ref={panel}
			className="pilotViewer"
			data-pilot={pilot.name}
			data-url={url(pilot.name, 'glb')}
			data-light={pilot.light}
		>
			<div className="pilotSpace">
				<div className="pilotSerial" aria-hidden="true">
					TENNO OS　 /　 {String(index + 1).padStart(2, '0')} — {pilots.length}
				</div>
				<div data-stage>
					<img src={url(pilot.name, 'webp')} alt={'Пилот ' + pilot.name} fetchPriority="high" />
				</div>
				<a className="pilotArrow" href={link(index - 1)} aria-label="Предыдущий пилот">
					<ChevronLeft />
				</a>
				<a className="pilotArrow" href={link(index + 1)} aria-label="Следующий пилот">
					<ChevronRight />
				</a>
			</div>
			<div className="pilotControls">
				<button data-start onClick={launch}>
					<Box size={18} /> Открыть 3D
				</button>
				<button data-play hidden>
					Пауза
				</button>
				<button data-spin hidden>
					Вращение
				</button>
				<button data-portrait hidden>
					Крупный план
				</button>
				<button data-home hidden>
					Сбросить вид
				</button>
			</div>
			<div data-status role="status">
				Постер · 3D загружается по кнопке
			</div>
		</div>
	);
}
export function PilotGallery({ id }: { id: string }) {
	const pilot = pilots.find((p) => p.guide === id) ?? pilots.find((p) => p.guide === 'titania')!;
	const index = pilots.indexOf(pilot);
	const guide = loadouts.find((g) => g.id === pilot.guide)!;
	return (
		<section className="pilotBay panel" style={{ '--pilot-light': pilot.light } as CSSProperties}>
			<Viewer key={pilot.name} index={index} />
			<div className="pilotFile">
				<div aria-live="polite">
					<small>{pilot.role}</small>
					<h2>{pilot.name}</h2>
					<p>{pilot.description}</p>
				</div>
				<div className="pilotGuide">
					<a href={'#builds/' + guide.id}>
						<b>
							{guide.name} · {guide.task}
						</b>
						<ArrowUpRight size={19} />
					</a>
					<a href={'#builds/frames/' + guide.id}>
						<SlidersHorizontal size={16} /> Открыть в конструкторе
					</a>
				</div>
				<nav aria-label="Выбор пилота" className="pilotRoster">
					{pilots.map((p, i) => (
						<a key={p.name} href={link(i)} aria-current={p === pilot ? 'page' : undefined}>
							<span>
								<img loading="lazy" src={url(p.name, 'webp')} alt="" />
							</span>
							{p.name}
						</a>
					))}
				</nav>
				<p className="pilotCredit">
					Авторские пилоты Tenno OS. Для каждой задачи подобрана сборка фрейма из игры.
				</p>
			</div>
		</section>
	);
}
