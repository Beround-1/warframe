import { useRef, useEffect, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { cleanSpeech } from '../utils/vexMemory';
type Engine = {
	lang: string;
	continuous: boolean;
	interimResults: boolean;
	start(): void;
	abort(): void;
	onresult: (e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void;
	onerror: (e: { error: string }) => void;
	onend: () => void;
};
type Factory = new () => Engine;
function factory() {
	const w = window as Window & { SpeechRecognition?: Factory; webkitSpeechRecognition?: Factory };
	return w.SpeechRecognition || w.webkitSpeechRecognition;
}
export function useVexVoice(submit: (s: string) => void, edit: (s: string) => void) {
	const [listening, set] = useState(false),
		[hint, say] = useState(''),
		[auto, mode] = useState(false);
	const current = useRef<Engine | null>(null),
		timeout = useRef(0);
	const latest = useRef(submit);
	latest.current = submit;
	function stop() {
		const r = current.current;
		current.current = null;
		clearTimeout(timeout.current);
		try {
			r?.abort();
		} catch {}
		set(false);
		say('');
	}
	useEffect(() => {
		const hide = () => {
			if (document.hidden) stop();
		};
		document.addEventListener('visibilitychange', hide);
		return () => {
			document.removeEventListener('visibilitychange', hide);
			stop();
		};
	}, []);
	function start() {
		if (current.current) {
			stop();
			return;
		}
		const C = factory();
		if (!C) {
			say('В этом браузере нет распознавания речи. Используй диктовку клавиатуры или введи команду.');
			return;
		}
		try {
			const r = new C();
			current.current = r;
			r.lang = 'ru-RU';
			r.continuous = false;
			r.interimResults = true;
			window.speechSynthesis?.cancel();
			r.onresult = (e) => {
				if (current.current !== r) return;
				const phrase = Array.from(e.results)
					.map((x) => x[0].transcript)
					.join(' ')
					.trim()
					.slice(0, 600);
				if (!e.results[e.results.length - 1]?.isFinal) {
					say(phrase || 'Слушаю…');
					return;
				}
				stop();
				const text = cleanSpeech(phrase);
				if (!text) {
					say('Не расслышал команду. Попробуй ещё раз.');
					return;
				}
				if (
					auto &&
					/^(открой|покажи|найди|перейди|летим|покрась|перекрась|фарм|цена|сколько стоит|где |когда баро|брифинг|мой брифинг|следующий узел|продолжи маршрут|составь план)/iu.test(
						text
					)
				) {
					latest.current(text);
				} else {
					edit(text);
					say('Проверь распознанный текст и нажми ↑.');
				}
			};
			r.onerror = (e) => {
				if (current.current !== r) return;
				stop();
				say(
					(
						{
							'not-allowed': 'Доступ к микрофону не разрешён. Проверь настройки сайта.',
							'service-not-allowed': 'Служба распознавания недоступна в этом браузере.',
							'audio-capture': 'Не найден микрофон.',
							network: 'Нет связи со службой распознавания.',
							'no-speech': 'Не слышу речь. Нажми микрофон ещё раз.',
						} as Record<string, string>
					)[e.error] || 'Не удалось распознать речь. Введи команду текстом.'
				);
			};
			r.onend = () => {
				if (current.current === r) {
					stop();
					say('Сеанс завершён без команды.');
				}
			};
			set(true);
			say('Слушаю одну команду…');
			timeout.current = window.setTimeout(() => {
				stop();
				say('Время ожидания истекло.');
			}, 20000);
			r.start();
		} catch {
			stop();
			say('Не удалось включить микрофон. Проверь разрешения браузера.');
		}
	}
	return { listening, hint, auto, mode, start, stop, clear: () => say('') };
}
export function MicButton({ voice, disabled }: { voice: ReturnType<typeof useVexVoice>; disabled: boolean }) {
	return (
		<button
			type="button"
			aria-label={voice.listening ? 'Остановить микрофон' : 'Голосовая команда'}
			aria-pressed={voice.listening}
			disabled={disabled}
			title="Микрофон · Alt + M"
			onClick={voice.start}
		>
			{voice.listening ? <MicOff /> : <Mic />}
		</button>
	);
}
