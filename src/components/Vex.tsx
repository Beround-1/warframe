import { useEffect, useRef, useState } from 'react';
import { ArrowUp, ArrowUpRight, Volume2, VolumeX, Trash2, X, Square } from 'lucide-react';
import { withBase } from '../utils/url';
import type { Frame, Result } from '../utils/vex';
import '../styles/vex.css';

type Line = Result & { user?: boolean; source?: string };
const key = 'tenno-vex-session';
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const examples = [
	'Фарм на 30 минут',
	'Где нейродатчики?',
	'Цена Volt Prime Set',
	'Открой Сатурн',
	'Открой штаб',
	'Покрась Вольта в синий',
];
const model = 'qwen3.5:4b';
const endpoint = 'http://127.0.0.1:11434/api/';
const links: Record<string, [string, string]> = {
	map: ['/star-chart/', 'Карта'],
	studio: ['/studio/', 'Фотостудия'],
	market: ['/#market', 'Рынок'],
	farm: ['/#farm', 'Фарм'],
	builds: ['/#builds', 'Сборки'],
	arsenal: ['/arsenal/', 'Арсенал'],
	desk: ['/#desk', 'Мой план'],
};
function memory(): Line[] {
	try {
		const rows = JSON.parse(sessionStorage.getItem(key) ?? '[]');
		return Array.isArray(rows) ? rows.filter((r) => typeof r?.text === 'string').slice(-24) : [];
	} catch {
		return [];
	}
}
async function chat(text: string, history: Line[], signal: AbortSignal): Promise<Line> {
	const { guidance } = await import('../utils/vexGuides');
	const { notes, path } = guidance(text);
	const response = await fetch(endpoint + 'chat', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		signal: AbortSignal.any([signal, AbortSignal.timeout(75000)]),
		body: JSON.stringify({
			model,
			stream: false,
			think: false,
			keep_alive: '3m',
			options: { temperature: 0.2, num_ctx: 4096, num_predict: 320, num_gpu: 0 },
			format: {
				type: 'object',
				properties: {
					answer: { type: 'string' },
					destination: { type: 'string', enum: ['none', ...Object.keys(links)] },
				},
				required: ['answer', 'destination'],
			},
			messages: [
				{
					role: 'system',
					content:
						'Ты VEX, бортовой цефалон Tenno OS. Отвечай на русском кратко, по делу, до 5 предложений без Markdown. Тема — Warframe. Не выдумывай факты, таймеры, цены, действия, доступ к игре или ссылки. Актуальные цены и маршруты получает интерфейс по командам «Цена Volt Prime Set», «Фарм на 30 минут», «Где нейроды?». У тебя нет инструментов. Если уместно, предложи раздел сайта в destination: map — звёздная карта, builds — сборки, farm — фарм, market — рынок, studio — покраска, arsenal — арсенал, desk — план, иначе none. Никогда не утверждай, что открыл раздел. Текущая страница: ' +
						location.pathname +
						(notes
							? '\nВыдержки из местного Кодекса. Используй только относящиеся к вопросу сведения из них:\n' +
								notes
							: ''),
				},
				...history
					.slice(-6)
					.map((row) => ({ role: row.user ? 'user' : 'assistant', content: row.text.slice(0, 900) })),
				{ role: 'user', content: text },
			],
		}),
	});
	if (!response.ok) throw Error();
	const message = JSON.parse((await response.json()).message.content);
	if (typeof message.answer !== 'string' || !message.answer.trim()) throw Error();
	const action = Object.hasOwn(links, message.destination)
		? links[message.destination]
		: path
			? [path, 'Открыть статью']
			: undefined;
	return {
		text: message.answer.trim(),
		source: 'Qwen · ИИ может ошибаться',
		path: action?.[0],
		label: action?.[1],
	};
}

function Core() {
	return (
		<svg className="vexCore" viewBox="0 0 88 88" aria-hidden="true">
			<g fill="none" stroke="#ecc887">
				<path d="M44 3 81 25 81 63 44 85 7 63 7 25Z" opacity=".55" />
				<circle cx="44" cy="44" r="35" strokeDasharray="27 9.65" />
			</g>
			<g stroke="#b4ffff" strokeWidth=".9">
				<path fill="#117985" d="M44 12 68 44 44 76 20 44Z" />
				<path fill="#80f4ef" d="M44 12 44 44 20 44Z" />
				<path fill="#164d71" d="M44 12 68 44 44 44Z" />
				<path fill="#042536" d="M20 44 44 44 44 76Z" />
				<path fill="#071d31" d="M44 25 58 44 44 63 30 44Z" />
				<path fill="white" d="M44 35 50 44 44 53 38 44Z" />
			</g>
		</svg>
	);
}

export default function Vex({ frames }: { frames: Frame[] }) {
	const [open, toggle] = useState(() => new URLSearchParams(location.search).get('vex') === '1'),
		[text, type] = useState(''),
		[rows, setRows] = useState(memory);
	const [ready, connect] = useState(false),
		[busy, status] = useState(''),
		[voice, speak] = useState(false);
	const [notice, note] = useState(''),
		[suggest, hints] = useState(true);
	const input = useRef<HTMLInputElement>(null),
		log = useRef<HTMLDivElement>(null),
		abort = useRef<AbortController | null>(null),
		trigger = useRef<HTMLButtonElement>(null);
	const timer = useRef(0);
	useEffect(() => {
		const url = new URL(location.href);
		if (url.searchParams.has('vex')) {
			url.searchParams.delete('vex');
			history.replaceState(history.state, '', url);
		}
		window.speechSynthesis?.getVoices();
		return () => {
			clearTimeout(timer.current);
			abort.current?.abort();
		};
	}, []);
	function toast(msg: string) {
		clearTimeout(timer.current);
		note(msg);
		timer.current = window.setTimeout(() => note(''), 3200);
	}
	function close() {
		abort.current?.abort();
		toggle(false);
		trigger.current?.focus({ preventScroll: true });
	}
	useEffect(() => {
		const keydown = (e: KeyboardEvent) => {
			if (e.altKey && e.code === 'KeyV') {
				e.preventDefault();
				if (open) close();
				else toggle(true);
			}

			if (open && e.key === 'Escape') {
				e.stopPropagation();
				e.preventDefault();
				close();
			}
		};
		window.addEventListener('keydown', keydown, true);
		if (open) {
			note('');
			input.current?.focus({ preventScroll: true });
			if (local)
				fetch(endpoint + 'tags', { signal: AbortSignal.timeout(2500) })
					.then((r) => r.json())
					.then((d) => connect(d.models.some((m: { name: string }) => m.name === model)))
					.catch(() => connect(false));
		}
		return () => window.removeEventListener('keydown', keydown, true);
	}, [open]);
	useEffect(() => {
		if (log.current) log.current.scrollTop = log.current.scrollHeight;
	}, [rows, open, busy]);
	function store(lines: Line[]) {
		const recent = lines.slice(-24);
		setRows(recent);
		try {
			sessionStorage.setItem(key, JSON.stringify(recent));
		} catch {}
	}
	function navigate(path: string, label: string) {
		if (
			!/^\/(?:#(?:ops|orbiter|today|baro|market|desk|farm|builds)|(?:studio|star-chart|glyphs|arsenal|warframes|wiki|intro|events|worlds|trader)\/)/.test(
				path
			)
		)
			return;
		const url = new URL(withBase(path), location.origin);
		if (url.origin !== location.origin) return;
		close();
		if (url.pathname === location.pathname && location.pathname.endsWith('/studio/')) {
			window.dispatchEvent(new CustomEvent('vex:studio', { detail: url.search }));
			toast(label);
			return;
		}
		if (url.href === location.href) {
			toast(label);
			return;
		}
		location.assign(url.href);
	}
	useEffect(() => {
		function receive(e: Event) {
			const text = (e as CustomEvent<string>).detail;
			if (typeof text !== 'string') return;
			if (!abort.current) store([...rows, { text, source: 'VEX · Штаб', path: '/#ops', label: 'Штаб' }]);
			if (voice) say(text);
		}
		window.addEventListener('vex:signal', receive);
		return () => window.removeEventListener('vex:signal', receive);
	}, [rows, voice]);
	function say(line: string) {
		const synth = window.speechSynthesis;
		const ru = synth?.getVoices().find((v) => v.localService && v.lang.startsWith('ru'));
		if (!ru) {
			toast('Нет локального русского голоса');
			return false;
		}
		const utterance = new SpeechSynthesisUtterance(line);
		utterance.voice = ru;
		utterance.lang = ru.lang;
		utterance.pitch = 0.8;
		synth.cancel();
		synth.speak(utterance);
		return true;
	}
	async function submit(raw: string) {
		const query = raw.trim().slice(0, 600);
		if (!query || abort.current) return;
		const control = new AbortController();
		abort.current = control;
		const next = [...rows, { user: true, text: query }];
		store(next);
		type('');
		hints(false);
		status('Проверяю команду…');
		let result: Line;
		let ai = false;
		try {
			const { command, intel } = await import('../utils/vex');
			const direct = command(query, frames);
			const action = direct ?? (await import('../utils/vexGuides')).codexFact(query);
			if (action === 'feed') {
				status('Сверяю данные…');
				const r = await fetch(withBase('/api/tenno'), {
					signal: AbortSignal.any([control.signal, AbortSignal.timeout(12000)]),
				});
				if (!r.ok) throw Error();
				const { minutes } = await import('./terminal/model');
				let person;
				try {
					person = JSON.parse(localStorage.getItem('tenno-desk-v1') ?? 'null');
				} catch {}
				result = {
					...intel(query, await r.json(), Date.now(), minutes, person),
					source:
						'Tenno OS · ' + new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
				};
			} else if (action) result = action;
			else if (local) {
				ai = true;
				status('Qwen обдумывает ответ…');
				result = await chat(query, rows, control.signal);
				connect(true);
			} else
				result = { text: 'Свободный диалог доступен в локальной версии. Попробуй команду из подсказок.' };
		} catch {
			if (control.signal.aborted) {
				status('');
				abort.current = null;
				return;
			}
			if (ai) connect(false);
			result = {
				text: ai
					? 'Локальная модель не ответила. Команды карты, фарма и студии по-прежнему доступны.'
					: 'Нет связи с Tenno OS. Попробуй ещё раз.',
			};
		}
		abort.current = null;
		status('');
		if (control.signal.aborted) return;
		store([...next, result]);
		if (voice) say(result.text);
		if (result.go && result.path) navigate(result.path, result.label || result.text);
		else input.current?.focus({ preventScroll: true });
	}
	return (
		<div className={'vexRoot' + (busy ? ' thinking' : '')} onKeyDown={(e) => e.stopPropagation()}>
			<button
				className="vexLaunch"
				ref={trigger}
				aria-expanded={open}
				aria-label="Цефалон VEX"
				title="Цефалон VEX · Alt + V"
				onClick={() => (open ? close() : toggle(true))}
			>
				<Core />
				<b>VEX</b>
			</button>
			{notice && (
				<div className="vexToast" role="status">
					{notice}
				</div>
			)}
			{open && (
				<section className="vexPanel" role="dialog" aria-label="Цефалон VEX">
					<div className="vexHead">
						<Core />
						<div>
							<strong>VEX</strong>
							<small>{ready ? 'Qwen 3.5 4B · локально' : 'Бортовые команды'}</small>
						</div>
						<button
							title="Озвучивание"
							aria-label="Озвучивание"
							aria-pressed={voice}
							onClick={() => {
								if (voice) {
									window.speechSynthesis?.cancel();
									speak(false);
								} else speak(say('Оператор, я на связи.'));
							}}
						>
							{voice ? <Volume2 /> : <VolumeX />}
						</button>
						<button
							title="Очистить диалог"
							aria-label="Очистить диалог"
							disabled={!!busy}
							onClick={() => {
								store([]);
								hints(true);
								window.speechSynthesis?.cancel();
							}}
						>
							<Trash2 />
						</button>
						<button aria-label="Закрыть VEX" onClick={close}>
							<X />
						</button>
					</div>
					<div className="vexLog" role="log" ref={log}>
						{!rows.length && (
							<div className="vexIntro">
								<Core />
								<strong>На связи, Оператор.</strong>
								<p>Куда держим курс? Могу найти нужный ресурс, сверить цену или собрать маршрут.</p>
							</div>
						)}
						{rows.map((row, i) => (
							<div className={row.user ? 'vexUser' : 'vexReply'} key={i}>
								{!row.user && <small>{row.source ?? 'VEX'}</small>}
								{row.text}
								{row.path && (
									<button className="vexLink" onClick={() => navigate(row.path!, row.label!)}>
										{row.label}
										<ArrowUpRight />
									</button>
								)}
							</div>
						))}
						{busy && <small role="status">{busy}</small>}
					</div>
					{suggest && (
						<div className="vexHints">
							{examples.map((e) => (
								<button key={e} onClick={() => submit(e)}>
									{e}
								</button>
							))}
						</div>
					)}
					<form
						onSubmit={(e) => {
							e.preventDefault();
							submit(text);
						}}
					>
						<button
							type="button"
							title="Примеры команд"
							aria-label="Примеры команд"
							aria-pressed={suggest}
							onClick={() => hints(!suggest)}
						>
							?
						</button>
						<input
							ref={input}
							aria-label="Сообщение VEX"
							placeholder="Спроси VEX…"
							autoComplete="off"
							maxLength={600}
							value={text}
							onChange={(e) => type(e.target.value)}
						/>
						{busy ? (
							<button type="button" aria-label="Остановить" onClick={() => abort.current?.abort()}>
								<Square />
							</button>
						) : (
							<button disabled={!text.trim()} aria-label="Отправить" type="submit">
								<ArrowUp />
							</button>
						)}
					</form>
				</section>
			)}
		</div>
	);
}
