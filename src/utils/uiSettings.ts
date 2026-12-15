export type UiMode = 'platinum' | 'obsidian';
export type UiAccentId = 'auto' | 'crimson' | 'magenta' | 'cyan' | 'gold' | 'emerald';
export type UiDensity = 'normal' | 'compact';

export interface UiSettings {
	mode: UiMode;
	accent: UiAccentId;
	bezel: boolean;
	grid: boolean;
	motion: boolean;
	density: UiDensity;
	sound: boolean;
}

export interface AccentPreset {
	id: UiAccentId;
	label: string;
	shortLabel: string;
	accent: string;
	secondary: string;
	badgeBg: string;
	badgeText: string;
	glow: string;
	gridStroke: string;
}

export interface TennoTaskItem {
	id: string;
	tag: string;
	title: string;
	reward: string;
	cadence: string;
}

export const SETTINGS_STORAGE_KEY = 'wf-ui-settings';
export const TASKS_STORAGE_KEY = 'wf-tenno-tasks-v1';
export const FOUNDRY_STORAGE_KEY = 'wf-foundry-parts-v1';

export const DEFAULT_UI_SETTINGS: UiSettings = {
	mode: 'platinum',
	accent: 'auto',
	bezel: true,
	grid: true,
	motion: true,
	density: 'normal',
	sound: true,
};

export const ACCENT_PRESETS: Record<UiAccentId, AccentPreset> = {
	auto: {
		id: 'auto',
		label: 'Авто (по фрейму)',
		shortLabel: 'Авто',
		accent: '#e11d48',
		secondary: '#0284c7',
		badgeBg: '#facc15',
		badgeText: '#111827',
		glow: 'rgba(225, 29, 72, 0.2)',
		gridStroke: 'rgba(225, 29, 72, 0.24)',
	},
	crimson: {
		id: 'crimson',
		label: 'Алый клинок',
		shortLabel: 'Алый',
		accent: '#e11d48',
		secondary: '#0284c7',
		badgeBg: '#facc15',
		badgeText: '#111827',
		glow: 'rgba(225, 29, 72, 0.22)',
		gridStroke: 'rgba(225, 29, 72, 0.24)',
	},
	magenta: {
		id: 'magenta',
		label: 'Кибер-маджента',
		shortLabel: 'Маджента',
		accent: '#ec4899',
		secondary: '#06b6d4',
		badgeBg: '#ec4899',
		badgeText: '#ffffff',
		glow: 'rgba(236, 72, 153, 0.22)',
		gridStroke: 'rgba(236, 72, 153, 0.25)',
	},
	cyan: {
		id: 'cyan',
		label: 'Высокий вольтаж',
		shortLabel: 'Циан',
		accent: '#0891b2',
		secondary: '#65a30d',
		badgeBg: '#22d3ee',
		badgeText: '#07141b',
		glow: 'rgba(8, 145, 178, 0.22)',
		gridStroke: 'rgba(8, 145, 178, 0.25)',
	},
	gold: {
		id: 'gold',
		label: 'Золото Орокин',
		shortLabel: 'Орокин',
		accent: '#b45309',
		secondary: '#0891b2',
		badgeBg: '#f2d37c',
		badgeText: '#111827',
		glow: 'rgba(212, 175, 55, 0.25)',
		gridStroke: 'rgba(180, 83, 9, 0.24)',
	},
	emerald: {
		id: 'emerald',
		label: 'Био-токсин',
		shortLabel: 'Токсин',
		accent: '#059669',
		secondary: '#65a30d',
		badgeBg: '#3ee89e',
		badgeText: '#062015',
		glow: 'rgba(5, 150, 105, 0.22)',
		gridStroke: 'rgba(5, 150, 105, 0.24)',
	},
};

export const TENNO_DAILY_TASKS: TennoTaskItem[] = [
	{
		id: 'sortie',
		tag: 'ЕЖЕДНЕВНО',
		title: 'Вылазка (3 миссии)',
		reward: 'Скульптура Аятан, Эндо, Катализатор или Мод Разлома',
		cadence: 'Сброс в 19:00 UTC',
	},
	{
		id: 'fissures',
		tag: 'БЕЗДНА',
		title: 'Открыть реликвии на дукаты',
		reward: 'Прайм-части для Баро Ки’Тиира и Формы',
		cadence: 'Ротация каждые 1–2 часа',
	},
	{
		id: 'nightwave',
		tag: 'НОЧНАЯ ВОЛНА',
		title: 'Закрыть акты Ночной Волны',
		reward: 'Кредиты Волны на Нитаин, Ауры и Реакторы Орокин',
		cadence: 'Обновление в пн 00:00 UTC',
	},
	{
		id: 'circuit',
		tag: 'ДУВИРИ',
		title: 'Пройти уровни Цепи Дувири',
		reward: 'Комплект чертежей варфрейма или Инкарнон-адаптер',
		cadence: 'Обновление в пн 00:00 UTC',
	},
	{
		id: 'archon',
		tag: 'ЕЖЕНЕДЕЛЬНО',
		title: 'Охота на Архонта (Бореаль / Амар / Нира)',
		reward: 'Осколок Архонта (+характеристики для фрейма)',
		cadence: 'Раз в неделю (пн 00:00 UTC)',
	},
	{
		id: 'standing',
		tag: 'СИНДИКАТЫ',
		title: 'Выбрать дневной лимит репутации',
		reward: 'Аугмент-моды, наборы реликвий и наживка',
		cadence: 'Сброс в 00:00 UTC',
	},
];

export function loadUiSettings(): UiSettings {
	if (typeof localStorage === 'undefined') return { ...DEFAULT_UI_SETTINGS };
	try {
		const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
		if (!raw) return { ...DEFAULT_UI_SETTINGS };
		const parsed = JSON.parse(raw) as Partial<UiSettings>;
		return {
			mode: parsed.mode === 'obsidian' ? 'obsidian' : 'platinum',
			accent: parsed.accent && parsed.accent in ACCENT_PRESETS ? parsed.accent : 'auto',
			bezel: typeof parsed.bezel === 'boolean' ? parsed.bezel : true,
			grid: typeof parsed.grid === 'boolean' ? parsed.grid : true,
			motion: typeof parsed.motion === 'boolean' ? parsed.motion : true,
			density: parsed.density === 'compact' ? 'compact' : 'normal',
			sound: typeof parsed.sound === 'boolean' ? parsed.sound : true,
		};
	} catch {
		return { ...DEFAULT_UI_SETTINGS };
	}
}

export function saveUiSettings(settings: UiSettings): void {
	try {
		localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
		localStorage.setItem('starlight-theme', settings.mode === 'obsidian' ? 'dark' : 'light');
	} catch {}
}

export function applyUiSettings(settings: UiSettings, frameAccent?: AccentPreset): void {
	const root = document.documentElement;
	root.dataset.wfMode = settings.mode;
	root.dataset.theme = settings.mode === 'obsidian' ? 'dark' : 'light';
	root.dataset.wfAccent = settings.accent;
	root.dataset.wfBezel = settings.bezel ? 'on' : 'off';
	root.dataset.wfGrid = settings.grid ? 'on' : 'off';
	root.dataset.wfMotion = settings.motion ? 'on' : 'off';
	root.dataset.wfDensity = settings.density;
	root.dataset.wfSound = settings.sound ? 'on' : 'off';

	const preset =
		settings.accent === 'auto' && frameAccent
			? frameAccent
			: ACCENT_PRESETS[settings.accent] ?? ACCENT_PRESETS.crimson;

	root.style.setProperty('--wf-accent', preset.accent);
	root.style.setProperty('--wf-accent-2', preset.secondary);
	root.style.setProperty('--wf-badge-bg', preset.badgeBg);
	root.style.setProperty('--wf-badge-text', preset.badgeText);
	root.style.setProperty('--wf-accent-glow', preset.glow);
	root.style.setProperty('--wf-grid-stroke', preset.gridStroke);

	window.dispatchEvent(new CustomEvent('wf:settings-changed', { detail: { settings, preset } }));
}

let sharedAudioCtx: AudioContext | null = null;

export function playHudTone(kind: 'click' | 'confirm' | 'toggle' = 'click'): void {
	if (typeof window === 'undefined') return;
	if (document.documentElement.dataset.wfSound === 'off') return;
	try {
		const AudioCtor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
		if (!AudioCtor) return;
		if (!sharedAudioCtx) sharedAudioCtx = new AudioCtor();
		if (sharedAudioCtx.state === 'suspended') {
			void sharedAudioCtx.resume();
		}

		const now = sharedAudioCtx.currentTime;
		const osc = sharedAudioCtx.createOscillator();
		const gain = sharedAudioCtx.createGain();

		if (kind === 'confirm') {
			osc.type = 'triangle';
			osc.frequency.setValueAtTime(520, now);
			osc.frequency.exponentialRampToValueAtTime(860, now + 0.065);
			gain.gain.setValueAtTime(0.035, now);
			gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
			osc.connect(gain);
			gain.connect(sharedAudioCtx.destination);
			osc.start(now);
			osc.stop(now + 0.095);
		} else if (kind === 'toggle') {
			osc.type = 'sine';
			osc.frequency.setValueAtTime(680, now);
			osc.frequency.exponentialRampToValueAtTime(460, now + 0.05);
			gain.gain.setValueAtTime(0.028, now);
			gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
			osc.connect(gain);
			gain.connect(sharedAudioCtx.destination);
			osc.start(now);
			osc.stop(now + 0.065);
		} else {
			osc.type = 'sine';
			osc.frequency.setValueAtTime(920, now);
			osc.frequency.exponentialRampToValueAtTime(620, now + 0.03);
			gain.gain.setValueAtTime(0.02, now);
			gain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
			osc.connect(gain);
			gain.connect(sharedAudioCtx.destination);
			osc.start(now);
			osc.stop(now + 0.04);
		}
	} catch {}
}

export function loadCompletedTasks(): Set<string> {
	if (typeof localStorage === 'undefined') return new Set();
	try {
		const raw = localStorage.getItem(TASKS_STORAGE_KEY);
		const arr = raw ? JSON.parse(raw) : [];
		return new Set(Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : []);
	} catch {
		return new Set();
	}
}

export function saveCompletedTasks(done: Set<string>): void {
	try {
		localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify([...done]));
	} catch {}
}

export function formatUtcWeeklyCountdown(now = new Date()): string {
	// Следующий понедельник 00:00 UTC (обновление Цепи Дувири, Ночной Волны и Архонта)
	const day = now.getUTCDay(); // 0 = Sun, 1 = Mon
	const daysUntilMonday = day === 0 ? 1 : 8 - day;
	const nextMonday = Date.UTC(
		now.getUTCFullYear(),
		now.getUTCMonth(),
		now.getUTCDate() + daysUntilMonday,
		0,
		0,
		0
	);
	const diffMs = Math.max(0, nextMonday - now.getTime());
	const totalMins = Math.floor(diffMs / 60000);
	const days = Math.floor(totalMins / (60 * 24));
	const hours = Math.floor((totalMins % (60 * 24)) / 60);
	const mins = totalMins % 60;
	return `${days}д ${String(hours).padStart(2, '0')}ч ${String(mins).padStart(2, '0')}м`;
}
