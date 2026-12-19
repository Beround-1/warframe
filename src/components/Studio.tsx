import { useEffect, useRef, useState, type RefObject } from 'react';
import {
	ArrowLeft,
	Camera,
	ChevronLeft,
	ChevronRight,
	Image,
	Palette,
	Link2,
	Bookmark,
	Trash2,
	Columns2,
	RotateCcw,
	Shuffle,
	Rotate3D,
	Download,
	Undo2,
	Redo2,
	Check,
} from 'lucide-react';
import {
	mountArsenalStage,
	FASHION_PRESETS,
	type ArsenalStageHandle,
	type ArsenalCameraView,
} from './ArsenalStage3D';
import {
	backgrounds,
	lights,
	effects,
	finishes,
	channels,
	newLook,
	readLook,
	packLook,
	unpackLook,
	type Look,
} from '../utils/studio';
import { withBase } from '../utils/url';
import { Emblem } from './terminal/Atoms';

const colors = Object.keys(channels) as (keyof typeof channels)[];
const scenes = {
	hall: withBase('/atelier.webp'),
	space: withBase('/textures/origin/veil.webp'),
	black: '#080d16',
	white: '#eceae5',
	clear: '',
};
const vexColors = new Map(
	Object.entries({
		red: '#d52435',
		blue: '#1466de',
		green: '#31b880',
		violet: '#8436ec',
		gold: '#e0a643',
		black: '#151820',
		white: '#ffffff',
		pink: '#f24092',
	})
);
const galleryKey = 'tenno-fashion-v1';
type Saved = { look: Look; thumb: string; title: string };
type Frame = { slug: string; name: string; ru: string };
type Handle = RefObject<ArsenalStageHandle | null>;
const formats = { '16:9': [16, 9], '1:1': [1, 1], '4:5': [4, 5], '9:16': [9, 16] };
const tabs = [
	['Образ', Palette],
	['Камера', Camera],
	['Галерея', Image],
] as const;

function Stage({ look, api, spin }: { look: Look; api: Handle; spin: boolean }) {
	const host = useRef<HTMLDivElement>(null);
	const slug = useRef(look.frame);
	const [status, setStatus] = useState('Загрузка…');
	useEffect(() => {
		const stage = mountArsenalStage({
			host: host.current!,
			baseUrl: import.meta.env.BASE_URL,
			initialFrame: slug.current,
			studio: true,
			onFrameLoaded: () => setStatus(''),
			onFallback: () => setStatus('Для студии нужен WebGL 2'),
			onError: () => setStatus('Ошибка загрузки модели'),
		});
		api.current = stage;
		return () => {
			api.current = null;
			stage?.dispose();
		};
	}, [api]);
	useEffect(() => {
		const stage = api.current;
		if (!stage) return;
		if (slug.current !== look.frame) {
			setStatus('Загрузка…');
			slug.current = look.frame;
			stage.setFrame(look.frame);
		}
		stage.setColors(look.colors);
		stage.style(look);
		stage.setAttachment('syandana', look.syandana);
		stage.setAttachment('blade', look.blade);
	}, [look, api]);
	useEffect(() => api.current?.setAutoSpin(spin), [spin, api]);
	const bg = scenes[look.bg];
	return (
		<div
			className="stage"
			style={{ background: bg ? (bg.startsWith('#') ? bg : 'url("' + bg + '") center/cover') : undefined }}
		>
			<div className="model" ref={host} />
			{status && <span className="loading">{status}</span>}
		</div>
	);
}

async function renderPhoto(stage: ArsenalStageHandle, bg: Look['bg'], w: number, h: number) {
	const image = scenes[bg];
	const canvas = stage.capture(w, h);
	const ctx = canvas.getContext('2d')!;
	ctx.globalCompositeOperation = 'destination-over';
	if (image.startsWith('#')) {
		ctx.fillStyle = image;
		ctx.fillRect(0, 0, w, h);
	} else if (image) {
		const plate = document.createElement('img');
		plate.src = image;
		await plate.decode();
		const s = Math.max(w / plate.width, h / plate.height);
		ctx.drawImage(
			plate,
			(w - plate.width * s) / 2,
			(h - plate.height * s) / 2,
			plate.width * s,
			plate.height * s
		);
	}
	return canvas;
}

function getSaved(ids: string[]) {
	try {
		const list: Saved[] = JSON.parse(localStorage.getItem(galleryKey) ?? '[]');
		return list
			.filter(
				(s) => s?.thumb?.startsWith('data:image/webp') && typeof s.title === 'string' && readLook(s.look, ids)
			)
			.slice(0, 24);
	} catch {
		return [];
	}
}

export default function Studio({ roster }: { roster: Frame[] }) {
	const ids = roster.map((f) => f.slug);
	const [look, set] = useState(() => {
		const shared = unpackLook(location.hash, ids);
		if (shared) return shared;
		const query = new URLSearchParams(location.search);
		const id = query.get('frame') || '';
		const result = newLook(ids.includes(id) ? id : 'excalibur', FASHION_PRESETS[1]);
		const color = vexColors.get(query.get('color') ?? '');
		if (color) result.colors.primary = color;
		return result;
	});
	const [saved, save] = useState(() => getSaved(ids));
	const [tab, show] = useState(0);
	const [locked, compare] = useState<Look | null>(null);
	const [spin, rotate] = useState(false);
	const [ratio, aspect] = useState<keyof typeof formats>('16:9');
	const [size, resize] = useState(3840);
	const [busy, wait] = useState(false);
	const [message, say] = useState('');
	const [past, undo] = useState<Look[]>([]),
		[future, redo] = useState<Look[]>([]);
	const stage = useRef<ArsenalStageHandle | null>(null),
		reference = useRef<ArsenalStageHandle | null>(null);
	const timer = useRef(0);
	const initialized = useRef(false);
	const frame = roster.find((f) => f.slug === look.frame)!;
	const index = ids.indexOf(look.frame);
	const [a, b] = formats[ratio],
		factor = size / Math.max(a, b);
	const width = Math.round(a * factor),
		height = Math.round(b * factor);
	const photo = tab === 1;
	useEffect(() => {
		const apply = (params: URLSearchParams) => {
			const camera = params.get('camera');
			if (camera === 'head' || camera === 'back' || camera === 'full') {
				chooseTab(1);
				view(camera);
			}
		};
		if (!initialized.current) {
			initialized.current = true;
			apply(new URLSearchParams(location.search));
		}
		const handle = (event: Event) => {
			const params = new URLSearchParams((event as CustomEvent<string>).detail);
			const id = params.get('frame') ?? '';
			const color = vexColors.get(params.get('color') ?? '');
			if (color || ids.includes(id)) {
				undo((p) => [...p.slice(-39), look]);
				redo([]);
				set((previous) => ({
					...previous,
					frame: ids.includes(id) ? id : previous.frame,
					colors: color ? { ...previous.colors, primary: color, tintStrength: 1 } : previous.colors,
				}));
				show(0);
			}
			apply(params);
		};
		window.addEventListener('vex:studio', handle);
		return () => window.removeEventListener('vex:studio', handle);
	}, [look]);
	function notify(text: string) {
		say(text);
		clearTimeout(timer.current);
		timer.current = window.setTimeout(() => say(''), 3400);
	}
	function edit(patch: Partial<Look>) {
		undo([...past.slice(-39), look]);
		redo([]);
		set({ ...look, ...patch });
	}
	function view(id: ArsenalCameraView) {
		stage.current?.setCameraView(id);
		reference.current?.setCameraView(id);
	}
	function chooseTab(i: number) {
		show(i);
		if (i === 1) {
			compare(null);
			rotate(false);
		}
	}
	function persist(list: Saved[]) {
		try {
			localStorage.setItem(galleryKey, JSON.stringify(list));
			save(list);
			return true;
		} catch {
			notify('Не удалось сохранить. Проверьте свободное место в браузере.');
			return false;
		}
	}
	async function capture(download: boolean) {
		if (!stage.current || busy) return;
		if (!download && saved.length >= 24) {
			notify('Галерея заполнена. Освободите одно место из 24.');
			return;
		}
		wait(true);
		try {
			const canvas = await renderPhoto(
				stage.current,
				look.bg,
				download ? width : 300,
				download ? height : 300
			);
			if (download) {
				const blob = await new Promise<Blob>((resolve, reject) =>
					canvas.toBlob((b) => (b ? resolve(b) : reject()), 'image/png')
				);
				const url = URL.createObjectURL(blob);
				const link = document.createElement('a');
				link.href = url;
				link.download = 'Tenno-' + frame.slug + '-' + width + 'x' + height + '.png';
				link.click();
				setTimeout(() => URL.revokeObjectURL(url), 30000);
				notify('PNG готов · ' + width + ' × ' + height);
			} else {
				const item = { look, thumb: canvas.toDataURL('image/webp', 0.82), title: frame.name };
				if (persist([item, ...saved])) notify('Образ сохранён в галерею');
			}
		} catch {
			notify('Снимок не готов. Дождитесь загрузки или уменьшите разрешение.');
		} finally {
			wait(false);
		}
	}
	async function share() {
		const url = location.href.split('#')[0] + packLook(look);
		try {
			await navigator.clipboard.writeText(url);
			notify('Ссылка на образ скопирована');
		} catch {
			window.prompt('Ссылка на образ', url);
		}
	}
	function shuffle() {
		const hue = Math.floor(Math.random() * 360);
		const ctx = document.createElement('canvas').getContext('2d')!;
		const color = (offset: number, l: number) => {
			ctx.fillStyle = 'hsl(' + (hue + offset) + ' 68% ' + l + '%)';
			return ctx.fillStyle;
		};
		edit({
			colors: {
				primary: color(0, 62),
				secondary: color(30, 16),
				tertiary: color(15, 38),
				accents: color(165, 66),
				emissive: color(195, 69),
				tintStrength: 1,
			},
		});
	}
	function select<K extends 'finish' | 'fx' | 'light' | 'bg'>(
		key: K,
		label: string,
		items: Record<string, string>
	) {
		return (
			<label className="setting">
				{label}
				<select aria-label={label} value={look[key]} onChange={(e) => edit({ [key]: e.target.value })}>
					{Object.entries(items).map(([k, v]) => (
						<option key={k} value={k}>
							{v}
						</option>
					))}
				</select>
			</label>
		);
	}
	function check(key: 'blade' | 'syandana' | 'pedestal', label: string) {
		return (
			<label className="toggle">
				<input type="checkbox" checked={look[key]} onChange={(e) => edit({ [key]: e.target.checked })} />
				{label}
			</label>
		);
	}
	return (
		<main className="atelier">
			<header>
				<a className="logo" href={withBase('/#orbiter')}>
					<Emblem /> TENNO OS
				</a>
				<a className="back" href={withBase('/arsenal/?frame=' + look.frame) + packLook(look)}>
					<ArrowLeft />
					Арсенал
				</a>
				<h1>Fashion Frame</h1>
				<button title="Скопировать ссылку на образ" onClick={share}>
					<Link2 />
					<span>Ссылка</span>
				</button>
				<button disabled={busy} className="save" onClick={() => capture(false)}>
					<Bookmark />
					Сохранить
				</button>
			</header>
			<section className="work">
				<div className="toolbar">
					<div className="picker">
						<button
							aria-label="Предыдущий фрейм"
							onClick={() => edit({ frame: ids[(index + ids.length - 1) % ids.length] })}
						>
							<ChevronLeft />
						</button>
						<select
							aria-label="Варфрейм"
							value={look.frame}
							onChange={(e) => edit({ frame: e.target.value })}
						>
							{roster.map((f) => (
								<option key={f.slug} value={f.slug}>
									{f.name} · {f.ru}
								</option>
							))}
						</select>
						<button
							aria-label="Следующий фрейм"
							onClick={() => edit({ frame: ids[(index + 1) % ids.length] })}
						>
							<ChevronRight />
						</button>
					</div>
					<button
						aria-pressed={!!locked}
						onClick={() => {
							if (photo) show(0);
							compare(locked ? null : look);
							view('full');
							rotate(false);
						}}
					>
						<Columns2 />
						{locked ? 'Завершить' : 'Сравнить'}
					</button>
				</div>
				<div className={'composition' + (locked ? ' split' : '') + (photo ? ' photo' : '')}>
					{locked && (
						<div className="alternate">
							<Stage look={locked} api={reference} spin={spin} />
							<span>A · {roster.find((f) => f.slug === locked.frame)?.name}</span>
						</div>
					)}
					<div
						className="live"
						style={
							photo ? { width: 'min(100cqw, ' + (100 * a) / b + 'cqh)', aspectRatio: a + '/' + b } : undefined
						}
					>
						<Stage look={look} api={stage} spin={spin} />
						{locked && <span>B · {frame.name}</span>}
					</div>
				</div>
				<div className="viewbar">
					<button onClick={() => view('full')}>В полный рост</button>
					<button onClick={() => view('head')}>Портрет</button>
					<button onClick={() => view('back')}>Со спины</button>
					<button
						aria-label="Автовращение"
						title="Автовращение"
						aria-pressed={spin}
						onClick={() => rotate(!spin)}
					>
						<Rotate3D />
					</button>
					<button
						aria-label="Сброс камеры"
						title="Сброс камеры"
						onClick={() => {
							rotate(false);
							view('full');
						}}
					>
						<RotateCcw />
					</button>
				</div>
			</section>
			<aside>
				<nav>
					{tabs.map(([label, Icon], i) => (
						<button key={i} aria-pressed={tab === i} onClick={() => chooseTab(i)}>
							<Icon />
							{label}
						</button>
					))}
				</nav>
				<div className="panel" key={tab}>
					{tab === 0 ? (
						<>
							<div className="row">
								<h2>Палитра</h2>
								<button
									title="Отменить"
									disabled={!past.length}
									onClick={() => {
										redo([look, ...future]);
										set(past.at(-1)!);
										undo(past.slice(0, -1));
									}}
								>
									<Undo2 />
								</button>
								<button
									title="Повторить"
									disabled={!future.length}
									onClick={() => {
										undo([...past, look]);
										set(future[0]);
										redo(future.slice(1));
									}}
								>
									<Redo2 />
								</button>
								<button title="Случайная палитра" onClick={shuffle}>
									<Shuffle />
								</button>
							</div>
							<div className="presets">
								{FASHION_PRESETS.map((p) => (
									<button
										key={p.id}
										aria-pressed={
											colors.every((k) => p[k] === look.colors[k]) &&
											p.tintStrength === look.colors.tintStrength
										}
										onClick={() => edit({ colors: newLook(frame.slug, p).colors })}
									>
										<span>
											{colors.map((k) => (
												<i key={k} style={{ background: p[k] }} />
											))}
										</span>
										{p.label}
									</button>
								))}
							</div>
							<div className="swatches">
								{colors.map((k) => (
									<label key={k}>
										<input
											aria-label={channels[k]}
											type="color"
											value={look.colors[k]}
											onChange={(e) =>
												edit({ colors: { ...look.colors, [k]: e.target.value, tintStrength: 1 } })
											}
										/>
										{channels[k]}
										<code>{look.colors[k]}</code>
									</label>
								))}
							</div>
							<label className="range">
								Окрашивание{' '}
								<input
									type="range"
									min="0"
									max="1"
									step=".01"
									value={look.colors.tintStrength}
									onChange={(e) => edit({ colors: { ...look.colors, tintStrength: Number(e.target.value) } })}
								/>
								{Math.round(look.colors.tintStrength * 100)}%
							</label>
							<p className="maskInfo">На участках без маски цвет рассчитывается по яркости текстуры.</p>
							<h2>Отделка</h2>
							{select('finish', 'Материал', finishes)}
							{select('fx', 'Эфемера', effects)}
							<div className="checks">
								{check('syandana', 'Сандана')}
								{check('blade', 'Скана')}
							</div>
							<button className="action" onClick={() => chooseTab(1)}>
								<Camera />В фотостудию
							</button>
						</>
					) : photo ? (
						<>
							<h2>Фотостудия</h2>
							{select('bg', 'Фон', backgrounds)}
							{select('light', 'Свет', lights)}
							<label className="range">
								Экспозиция
								<input
									type="range"
									min=".4"
									max="2.5"
									step=".01"
									value={look.exposure}
									onChange={(e) => edit({ exposure: Number(e.target.value) })}
								/>
								{look.exposure.toFixed(2)}
							</label>
							{check('pedestal', 'Платформа')}
							<h2>Формат кадра</h2>
							<div className="ratios">
								{(Object.keys(formats) as (keyof typeof formats)[]).map((k) => (
									<button key={k} aria-pressed={k === ratio} onClick={() => aspect(k)}>
										{k}
									</button>
								))}
							</div>
							<label className="setting">
								Разрешение
								<select value={size} onChange={(e) => resize(+e.target.value)}>
									{[1920, 2560, 3840].map((n) => (
										<option key={n} value={n}>
											{Math.round((n * a) / Math.max(a, b))} × {Math.round((n * b) / Math.max(a, b))}
										</option>
									))}
								</select>
							</label>
							<p>
								Вращайте модель мышью. Колесо меняет масштаб, правая кнопка сдвигает кадр. На телефоне
								используйте два пальца.
							</p>
							<button className="action" disabled={busy} onClick={() => capture(true)}>
								<Download />
								{busy ? 'Рендер…' : 'Скачать PNG'}
							</button>
						</>
					) : (
						<>
							<h2>Мои образы · {saved.length}/24</h2>
							<p>
								Галерея хранится в этом браузере. Откройте образ, чтобы изменить его или скопировать ссылку.
							</p>
							<div className="gallery">
								{saved.map((item, i) => (
									<article key={i}>
										<button
											onClick={() => {
												edit(item.look);
												show(0);
											}}
										>
											<img src={item.thumb} alt="" />
											{item.title}
										</button>
										<button
											title="Удалить образ"
											onClick={() => {
												if (confirm('Удалить образ ' + item.title + ' из галереи?'))
													persist(saved.filter((_, n) => n !== i));
											}}
										>
											<Trash2 />
										</button>
									</article>
								))}
							</div>
						</>
					)}
				</div>
			</aside>
			{message && (
				<div className="notice" role="status">
					<Check />
					{message}
				</div>
			)}
		</main>
	);
}
