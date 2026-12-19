import type { FashionPalette } from '../components/ArsenalStage3D';
export const channels = {
	primary: 'Основной',
	secondary: 'Вторичный',
	tertiary: 'Третичный',
	accents: 'Акценты',
	emissive: 'Энергия',
};
export const finishes = { native: 'Исходный', ceramic: 'Керамика', metal: 'Металл', satin: 'Матовый' };
export const lights = { day: 'Мягкий', void: 'Бездна', amber: 'Закат', neon: 'Неон' };
export const effects = { none: 'Без эффекта', dust: 'Искры', vortex: 'Вихрь', frost: 'Снег' };
export const backgrounds = {
	hall: 'Святилище',
	space: 'Космос',
	black: 'Обсидиан',
	white: 'Фарфор',
	clear: 'Прозрачный',
};
export const defaults = {
	finish: 'native',
	light: 'day',
	fx: 'dust',
	exposure: 1.18,
	pedestal: true,
} as const;
export type Styling = {
	finish: keyof typeof finishes;
	light: keyof typeof lights;
	fx: keyof typeof effects;
	exposure: number;
	pedestal: boolean;
};
export type Look = Styling & {
	frame: string;
	colors: FashionPalette;
	blade: boolean;
	syandana: boolean;
	bg: keyof typeof backgrounds;
};
export function newLook(frame: string, colors: FashionPalette): Look {
	const { primary, secondary, tertiary, accents, emissive, tintStrength } = colors;
	return {
		...defaults,
		frame,
		colors: { primary, secondary, tertiary, accents, emissive, tintStrength },
		blade: false,
		syandana: false,
		bg: 'hall',
	};
}
export function readLook(input: unknown, ids: string[]): Look | null {
	if (!input || typeof input !== 'object') return null;
	const x = input as Look;
	if (!ids.includes(x.frame) || !x.colors || typeof x.colors !== 'object') return null;
	for (const k of Object.keys(channels) as (keyof typeof channels)[]) {
		if (typeof x.colors[k] !== 'string' || !/^#[\da-f]{6}$/i.test(x.colors[k])) return null;
	}
	if (!Number.isFinite(x.colors.tintStrength) || x.colors.tintStrength < 0 || x.colors.tintStrength > 1)
		return null;
	const result = newLook(x.frame, x.colors);
	for (const [key, allowed] of Object.entries({
		finish: finishes,
		light: lights,
		fx: effects,
		bg: backgrounds,
	})) {
		const value = x[key as keyof Look];
		if (typeof value === 'string' && Object.hasOwn(allowed, value)) Object.assign(result, { [key]: value });
	}
	for (const k of ['blade', 'syandana', 'pedestal'] as const) if (typeof x[k] === 'boolean') result[k] = x[k];
	if (Number.isFinite(x.exposure)) result.exposure = Math.min(2.5, Math.max(0.4, x.exposure));
	return result;
}
export function packLook(look: Look) {
	return '#look=' + encodeURIComponent(JSON.stringify(look));
}
export function unpackLook(hash: string, ids: string[]) {
	try {
		return readLook(JSON.parse(new URLSearchParams(hash.slice(1)).get('look') ?? 'null'), ids);
	} catch {
		return null;
	}
}
