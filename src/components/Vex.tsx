import { VexNotebook } from './VexNotebook';
import { useVexVoice, MicButton } from './VexVoice';
import {
	privateText,
	loadMemory,
	memoryKey,
	operator,
	personal,
	remember,
	assistant,
	followup,
	buildContext,
	type Memory,
} from '../utils/vexMemory';
import { validateReply } from '../utils/vexDialog';
import { useEffect, useRef, useState } from 'react';
import { ArrowUp, ArrowUpRight, Volume2, VolumeX, Trash2, X, Square } from 'lucide-react';
import { withBase } from '../utils/url';
import type { Frame, Result } from '../utils/vex';
import '../styles/vex.css';

type Line = Result & { user?: boolean; source?: string };
const key = 'tenno-vex-session';
const examples = [
	'Мой брифинг',
	'Мой фарм',
	'Мой билд',
	'Что ты помнишь?',
	'Где нейродатчики?',
	'Цена Volt Prime Set',
	'Открой Сатурн',
	'Открой штаб',
	'Найди отряд на реликвии',
	'Кто из друзей онлайн?',
	'Покрась Вольта в синий',
];
function memory(): Line[] {
	try {
		const rows = JSON.parse(sessionStorage.getItem(key) ?? '[]');
		return Array.isArray(rows) ? rows.filter((r) => typeof r?.text === 'string').slice(-24) : [];
	} catch {
		return [];
	}
}
async function chat(question: string, signal: AbortSignal, context?: string): Promise<Line> {
	const response = await fetch(withBase('/api/tenno/vex'), {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
		body: JSON.stringify({ question, context }),
	});
	if (response.status === 429) return { text: 'Лимит запросов к ИИ исчерпан. Команды и Кодекс доступны.' };
	if (!response.ok) throw Error();
	const { answer, provider } = validateReply(await response.json());
	return { text: answer, source: provider + ' · ИИ может ошибаться' };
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
	const [provider, setProvider] = useState(''),
		[consent, allow] = useState(false);
	const [prefs, pref] = useState(loadMemory),
		[book, showBook] = useState(false),
		[share, shareWith] = useState(false);
	const mic = useVexVoice((s) => submit(s, true), type);
	function saveMemory(v: Memory) {
		try {
			localStorage.setItem(memoryKey, JSON.stringify(v));
			pref(v);
			return true;
		} catch {
			return false;
		}
	}
	useEffect(() => {
		if (!open) return;
		function refresh() {
			pref(loadMemory());
		}
		refresh();
		const sync = (e: StorageEvent) => {
			if (!e.key || e.key === memoryKey) refresh();
		};
		window.addEventListener('storage', sync);
		return () => window.removeEventListener('storage', sync);
	}, [open]);
	const dialogEnabled = !!provider && consent;
	useEffect(() => {
		if (!open) {
			allow(false);
			setProvider('');
			return;
		}
		const ctrl = new AbortController();
		fetch(withBase('/api/tenno/status'), {
			signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(6000)]),
		})
			.then((r) => (r.ok ? r.json() : null))
			.then((data) => {
				if (!ctrl.signal.aborted && data?.vexProvider === 'Google Gemini') setProvider(data.vexProvider);
			})
			.catch(() => {});
		return () => ctrl.abort();
	}, [open]);
	const [busy, status] = useState(''),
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
		mic.stop();
		mic.mode(false);
		window.speechSynthesis?.cancel();
		shareWith(false);
		showBook(false);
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
		}
		return () => window.removeEventListener('keydown', keydown, true);
	}, [open]);
	useEffect(() => {
		if (log.current) log.current.scrollTop = log.current.scrollHeight;
	}, [rows, open, busy, book]);
	useEffect(() => {
		if (!open || book || busy) return;
		function key(e: KeyboardEvent) {
			if (e.altKey && e.code === 'KeyM' && !e.repeat) {
				e.preventDefault();
				mic.start();
			}
		}
		window.addEventListener('keydown', key, true);
		return () => window.removeEventListener('keydown', key, true);
	});
	function store(lines: Line[]) {
		const recent = lines.slice(-24);
		setRows(recent);
		try {
			sessionStorage.setItem(key, JSON.stringify(recent));
		} catch {}
	}
	function navigate(path: string, label: string) {
		if (
			!/^\/(?:#(?:ops|orbiter|today|baro|market|desk|farm|builds)|(?:relay|profile|studio|star-chart|glyphs|arsenal|warframes|wiki|intro|events|worlds|trader)\/)/.test(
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
			if (voice && !mic.listening) say(text);
		}
		window.addEventListener('vex:signal', receive);
		return () => window.removeEventListener('vex:signal', receive);
	}, [rows, voice, mic.listening]);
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
	async function submit(raw: string, spoken = false) {
		const original = raw.trim().slice(0, 600);
		if (!original || abort.current) return;
		mic.stop();
		const query = followup(original, rows, frames, prefs);
		const saved = remember(original, prefs, frames);
		if (
			spoken &&
			(saved || /уведом|сообщи|оповести|поставь сигнал|отслеживай|запомни|забудь|удали|добавь/i.test(query))
		) {
			type(original);
			return;
		}
		const control = new AbortController();
		abort.current = control;
		const next = [
			...rows,
			{ user: true, text: saved && privateText(original) ? 'Запрос не сохранён' : query },
		];
		store(next);
		type('');
		hints(false);
		status('Проверяю команду…');
		let result: Line;
		let ai = false;
		try {
			const { command, intel } = await import('../utils/vex');
			if (control.signal.aborted) throw Error();
			const direct = saved
				? ({
						text:
							saved.value && !saveMemory(saved.value)
								? 'Не удалось сохранить память на устройстве.'
								: saved.text,
					} as Result)
				: (assistant(original, prefs) ?? command(query, frames));
			const action = direct ?? (await import('../utils/vexGuides')).codexFact(query);
			if (spoken && !action) {
				type(original);
				result = { text: 'Проверь текст и нажми ↑ для отправки.' };
			} else if (direct && direct !== 'feed' && direct.path === '/relay/?tab=5' && !direct.go) {
				const { relayState } = await import('../utils/relay');
				const data = await relayState(new URLSearchParams(), control.signal);
				const names = data.people.filter((p) => p.online && p.friend).map((p) => p.name);
				result = {
					...direct,
					text: !data.joined
						? 'Сначала войди в Реле.'
						: names.length
							? 'Сейчас в Реле · ' + names.join(', ')
							: 'Сейчас в Реле нет друзей онлайн.',
					source: 'VEX · Реле',
				};
			} else if (action === 'feed') {
				status('Сверяю данные…');
				const r = await fetch(withBase('/api/tenno'), {
					signal: AbortSignal.any([control.signal, AbortSignal.timeout(12000)]),
				});
				if (!r.ok) throw Error();
				const { minutes } = await import('./terminal/model');
				const person = personal(prefs);
				const feed = await r.json();
				const { marketAnswer } = await import('../utils/proVex');
				const answer = await marketAnswer(
					query,
					feed,
					Date.now(),
					location.hash.match(/^#market\/pro\/([a-z0-9_]+)$/)?.[1]
				);
				result = {
					...(answer ?? intel(query, feed, Date.now(), minutes, person)),
					source:
						'Tenno OS · ' + new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
				};
			} else if (action) result = action;
			else if (dialogEnabled) {
				ai = true;
				status('VEX обдумывает ответ…');
				result = await chat(
					original,
					control.signal,
					share ? buildContext(original, prefs, rows) : undefined
				);
			} else {
				const { guidance } = await import('../utils/vexGuides');
				const { path, notes } = guidance(query);
				result =
					path && notes
						? { source: 'Кодекс · Похожий фрагмент', text: notes, path, label: 'Открыть статью' }
						: {
								text: 'Свободный диалог пока отключён. Могу найти ресурс, проверить цену или составить маршрут. Попробуй «Фарм на 30 минут».',
								path: '/#ops',
								label: 'Открыть штаб',
							};
			}
		} catch {
			if (control.signal.aborted) {
				status('');
				abort.current = null;
				return;
			}

			result = {
				text: ai
					? 'Сервис ИИ не ответил. Команды карты, фарма и студии по-прежнему доступны.'
					: 'Нет связи с Tenno OS. Попробуй ещё раз.',
			};
		}
		abort.current = null;
		status('');
		if (control.signal.aborted) return;
		store([...next, result]);
		if (voice && !result.go) say(result.text);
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
							<strong>VEX 2.0</strong>
							<small>{dialogEnabled ? 'Команды и ИИ' : 'Команды и Кодекс'}</small>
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
					<div className="vexTabs">
						<button aria-pressed={!book} onClick={() => showBook(false)}>
							Диалог
						</button>
						<button
							disabled={!!busy}
							aria-pressed={book}
							onClick={() => {
								mic.stop();
								showBook(true);
							}}
						>
							Память · {prefs.notes.length}
						</button>
					</div>
					{book ? (
						<VexNotebook memory={prefs} save={saveMemory} frames={frames} />
					) : (
						<>
							{provider && (
								<label className="vexConsent">
									<input
										type="checkbox"
										checked={consent}
										disabled={!!busy}
										onChange={(e) => {
											allow(e.target.checked);
											shareWith(false);
										}}
									/>
									<span>Спрашивать {provider}, если нет ответа в Кодексе и командах. До закрытия чата.</span>
								</label>
							)}
							{dialogEnabled && (
								<label className="vexConsent">
									<input
										type="checkbox"
										disabled={!!busy}
										checked={share}
										onChange={(e) => shareWith(e.target.checked)}
									/>
									<span>
										Передавать также позывной, ранг, фрейм, план фарма, заметки и до двух прошлых диалогов с
										Gemini.
									</span>
								</label>
							)}
							<div className="vexLog" role="log" ref={log}>
								{!rows.length && (
									<div className="vexIntro">
										<Core />
										<strong>На связи, {operator(prefs).name}.</strong>
										<p>Скажи «Мой брифинг» или «Запомни, я фармлю по 30 минут».</p>
									</div>
								)}
								{rows.map((row, i) => (
									<div className={row.user ? 'vexUser' : 'vexReply'} key={i}>
										{!row.user && (
											<small>
												{row.source ?? 'VEX'}{' '}
												<button aria-label="Озвучить ответ" onClick={() => say(row.text)}>
													<Volume2 />
												</button>
											</small>
										)}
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
							<div className="vexSpeech">
								<label>
									<input
										type="checkbox"
										checked={mic.auto}
										disabled={mic.listening}
										onChange={(e) => mic.mode(e.target.checked)}
									/>{' '}
									Выполнять знакомые команды сразу
								</label>
								<span role="status">
									{mic.hint || 'Alt + M · Браузер может передать звук службе распознавания.'}
								</span>
							</div>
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
									readOnly={mic.listening}
									aria-label="Сообщение VEX"
									placeholder="Спроси VEX…"
									autoComplete="off"
									maxLength={600}
									value={text}
									onChange={(e) => {
										mic.clear();
										type(e.target.value);
									}}
								/>
								<MicButton voice={mic} disabled={!!busy} />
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
						</>
					)}
				</section>
			)}
		</div>
	);
}
