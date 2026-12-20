import type { Frame, Result } from './vex.ts';
import { identity, profileKey, roster } from './profile.ts';
import { blank, validPersonal, type Personal } from './desk.ts';
import { readFlight, station } from '../components/star-chart/flight.ts';
import { readPro } from './pro.ts';
export const memoryKey = 'tenno-vex-memory-v2';
export const modes = {
	auto: 'Из плана',
	all: 'Все режимы',
	normal: 'Обычный',
	'steel-path': 'Стальной путь',
	storm: 'Шторм',
};
export type Memory = {
	call: string;
	frame: string;
	minutes: number;
	mode: keyof typeof modes;
	notes: string[];
};
export type Message = Result & { user?: boolean; source?: string };
const short = (s: unknown, n: number) => (typeof s === 'string' ? s.trim().slice(0, n) : '');
export function cleanMemory(raw: unknown): Memory {
	const x = raw as Partial<Memory> | null;
	return {
		call: short(x?.call, 28),
		frame: roster.some((f) => f.slug === x?.frame) ? x!.frame! : '',
		minutes: Number.isInteger(x?.minutes) && x!.minutes! > 0 && x!.minutes! <= 240 ? x!.minutes! : 0,
		mode: x?.mode && Object.hasOwn(modes, x.mode) ? x.mode : 'auto',
		notes: Array.isArray(x?.notes)
			? [...new Set(x.notes.map((n) => short(n, 140)).filter(Boolean))].slice(0, 12)
			: [],
	};
}
function local(key: string) {
	try {
		return JSON.parse(localStorage.getItem(key) || 'null');
	} catch {
		return null;
	}
}
export const loadMemory = () => cleanMemory(local(memoryKey));
export function personal(mem: Memory) {
	const p = local('tenno-desk-v1');
	const desk: Personal = validPersonal(p) ? p : blank();
	return { ...desk, budget: mem.minutes || desk.budget, mode: mem.mode === 'auto' ? desk.mode : mem.mode };
}
export function operator(mem: Memory) {
	const p = identity(local(profileKey));
	const desk = personal(mem);
	let pilot = '';
	try {
		pilot = localStorage.getItem('tenno-pilot') || '';
	} catch {}
	const frame =
		roster.find((x) => x.slug === mem.frame) ??
		roster.find((x) => x.name === pilot || x.slug === pilot) ??
		roster.find((x) => x.slug === p.frame)!;
	const { plan, done } = readFlight();
	const next = station.get(plan.find((k) => !done.includes(k)) || '');
	const { portfolio, rules } = readPro();
	const holdings = Object.keys(portfolio).length;
	const stock = Object.values(desk.stock).reduce((sum, n) => sum + n, 0);
	return {
		name: mem.call || (p.name === 'Тэнно' ? 'Оператор' : p.name),
		frame,
		rank: p.rank,
		desk,
		stock,
		next,
		holdings,
		signals: rules.length,
		remaining: plan.length - done.length,
	};
}
export function cleanSpeech(s: string) {
	return s
		.trim()
		.replace(/^(?:векс|вэкс|викс|vex)[,!.\s]+/iu, '')
		.replace(/[.!?]+$/, '')
		.replace(
			/(на |по )(пятнадцать|тридцать|сорок пять|шестьдесят)(?= мин)/giu,
			(_, prefix, n) =>
				prefix +
				({ пятнадцать: 15, тридцать: 30, 'сорок пять': 45, шестьдесят: 60 } as Record<string, number>)[
					n.toLowerCase()
				]
		);
}
export const privateText = (s: string) =>
	/(?:парол|токен|секрет|api.?key|ключ доступа|код входа|[a-z0-9_-]{32,})/iu.test(s);
export function remember(
	query: string,
	mem: Memory,
	frames: Frame[]
): { text: string; value?: Memory } | undefined {
	const s = cleanSpeech(query);
	const q = s.toLowerCase().replaceAll('ё', 'е');
	const note = s.replace(/^запомни[,:\s]+(?:что\s+)?/iu, '').trim();
	if (/^забудь (?:заметку|запись) \d+$/.test(q)) {
		const i = Number(q.split(' ').at(-1)) - 1;
		if (!mem.notes[i]) return { text: 'Такой заметки нет.' };
		return {
			text: 'Заметка удалена из памяти.',
			value: { ...mem, notes: mem.notes.filter((_, j) => i !== j) },
		};
	}
	if (!/^запомни(?:[,: ]|$)|^(называй|зови) меня /.test(q)) return;
	if ((note === s && q.startsWith('запомни')) || !note)
		return { text: 'Что запомнить? Например, «Запомни, мой любимый фрейм Вольт».' };
	if (privateText(note)) return { text: 'Оставь ключи и коды вне памяти VEX.' };
	const call = note.match(/^(?:(?:зови|называй) меня|мой позывной|меня зовут)\s+(.+)$/iu)?.[1];
	if (call)
		return { text: 'Принято, ' + call.slice(0, 28) + '.', value: { ...mem, call: call.slice(0, 28) } };
	if (/^(мой |моя )?(любимый (вар)?фрейм|основной (вар)?фрейм|мейн)/iu.test(note)) {
		const v = note.toLowerCase().replaceAll('ё', 'е');
		const frame = frames.find((f) =>
			[f.name, f.ru].some((n) => n && v.endsWith(' ' + n.toLowerCase().replaceAll('ё', 'е')))
		);
		return frame
			? { text: 'Запомнил любимого варфрейма · ' + frame.name + '.', value: { ...mem, frame: frame.slug } }
			: { text: 'Не узнал варфрейма. Выбери его во вкладке «Память».' };
	}
	const duration = note.match(
		/^(?:я |обычно |мой )*(?:фармлю|играю|фарм|бюджет|время фарма)\s+(?:по |на )?(\d+)\s*мин/iu
	);
	if (duration) {
		const minutes = Number(duration[1]);
		return minutes >= 1 && minutes <= 240
			? { text: 'На фарм закладываю ' + minutes + ' мин.', value: { ...mem, minutes } }
			: { text: 'Укажи от 1 до 240 минут.' };
	}
	if (mem.notes.length >= 12 || note.length > 140)
		return { text: 'Память вмещает 12 заметок до 140 символов. Удали лишнее во вкладке «Память».' };
	return {
		text: 'Сохранил заметку в памяти VEX.',
		value: cleanMemory({ ...mem, notes: [...mem.notes, note] }),
	};
}
export function assistant(query: string, mem: Memory): Result | undefined {
	const q = cleanSpeech(query).toLowerCase().replaceAll('ё', 'е');
	const u = operator(mem);
	const jump = (path: string, label: string) => ({ path, label, text: label, go: true });
	if (/^(что ты (помнишь|знаешь обо мне)|моя память|что ты запомнил|что помнишь)/.test(q))
		return {
			text: [
				u.name + ' · ' + u.frame.name + ' · ' + u.desk.budget + ' мин · ' + modes[u.desk.mode],
				...mem.notes.map((n, i) => i + 1 + '. ' + n),
			].join('\n'),
		};
	if (/^(мой брифинг|брифинг|что мне делать|план на сегодня|моя сводка|что нового у меня)/.test(q)) {
		const next = u.next;
		return {
			text:
				u.name +
				', ' +
				u.frame.name +
				' на связи.\n' +
				(next
					? 'Осталось узлов · ' + u.remaining + '. Следующий — ' + next.label + ' (' + next.world + ').'
					: 'Активного маршрута нет. На вылет запланировано ' + u.desk.budget + ' мин.') +
				'\nРеликвий в запасе · ' +
				u.stock +
				'. Позиций в портфеле · ' +
				u.holdings +
				'. Сигналов · ' +
				u.signals +
				'.' +
				(mem.notes.length ? '\nПоследняя заметка · ' + mem.notes.at(-1) : ''),
			path: next ? '/star-chart/?layer=flight' : '/star-chart/?layer=flight&deck=farm',
			label: next ? 'Открыть маршрут' : 'Подобрать разломы',
		};
	}
	if (/^(дальше|следующий узел|продолжи маршрут|летим дальше|к следующему узлу)$/.test(q))
		return u.next
			? jump(
					'/star-chart/?' + new URLSearchParams({ planet: u.next.body, node: u.next.node, layer: 'flight' }),
					'Курс · ' + u.next.label
				)
			: { text: 'Нет непройденных узлов в плане.', path: '/star-chart/?deck=plan', label: 'План вылета' };
	if (/^(открой |покажи )?(мой билд|моя сборка|мою сборку|билд на моего (вар)?фрейма)$/.test(q))
		return jump('/#builds/frames/' + u.frame.slug.replaceAll('-', '_'), 'Мастерская · ' + u.frame.name);
	if (/^(открой |покажи )?(мой (вар)?фрейм|моего (вар)?фрейма|мой арсенал)$/.test(q))
		return jump('/arsenal/?frame=' + u.frame.slug, 'Арсенал · ' + u.frame.name);
	if (/^(открой |покажи )?(мою студию|мой образ|мой фрейм в студии)$/.test(q))
		return jump('/studio/?frame=' + u.frame.slug, 'Фотостудия · ' + u.frame.name);
	if (/^(повтори|озвучь) последн/.test(q)) return { text: 'Выбери озвучивание рядом с нужным ответом.' };
}
export function followup(input: string, rows: Message[], frames: Frame[], mem: Memory) {
	const q = cleanSpeech(input);
	const prev = [...rows].reverse().find((r) => r.user)?.text || '';
	if (/^а (?:на |за )?\d+\s*мин/i.test(q) && /фарм|заработ|план на/i.test(prev))
		return 'Фарм на ' + q.match(/\d+/)![0] + ' минут';
	if (
		/^а (?:цена |сколько стоит )?/i.test(q) &&
		/^(цена |сколько стоит )/i.test(cleanSpeech(prev)) &&
		!/\?|почему|зачем|как /i.test(input)
	)
		return 'Цена ' + q.replace(/^а (?:цена |сколько стоит )?/i, '');
	if (
		/^(?:а |теперь )?(?:его |ее )?(?:в студию|в арсенал|покажи билд|его билд|ее билд|перекрась|покрась|в полный рост|покажи со спины)/i.test(
			q
		) &&
		!frames.some((f) => [f.name, f.ru].some((n) => n && q.toLowerCase().includes(n.toLowerCase())))
	) {
		const path =
			[...rows].reverse().find((r) => r.path && /^\/(studio|arsenal|warframes|#builds\/frames)/.test(r.path))
				?.path || '';
		const slug = path.match(/(?:frame=|warframes\/|frames\/)([a-z_-]+)/)?.[1]?.replaceAll('_', '-');
		const frame = frames.find((f) => f.slug === slug)?.name || operator(mem).frame.name;
		return /арсенал/i.test(q)
			? 'Открой арсенал ' + frame
			: /билд/i.test(q)
				? 'Открой билд на ' + frame
				: 'Открой студию ' + frame + ' ' + q;
	}
	if (/^(мой фарм|подбери фарм|фарм)$/i.test(q)) return 'Фарм на ' + personal(mem).budget + ' минут';
	return q;
}
export function buildContext(question: string, m: Memory, rows: Message[]) {
	const u = operator(m);
	const history = rows
		.flatMap((r, i) =>
			r.source?.startsWith('Google Gemini') && rows[i - 1]?.user
				? [{ question: rows[i - 1].text.slice(0, 250), answer: r.text.slice(0, 350) }]
				: []
		)
		.slice(-2);
	const notes = [...m.notes];
	for (;;) {
		const context = JSON.stringify({
			name: u.name,
			frame: u.frame.name,
			rank: u.rank,
			minutes: u.desk.budget,
			mode: modes[u.desk.mode],
			notes,
			history,
		});
		if (
			context.length <= 2400 &&
			new TextEncoder().encode(JSON.stringify({ question, context })).length <= 4096
		)
			return context;
		if (notes.length) notes.shift();
		else if (history.length) history.shift();
		else return undefined;
	}
}
