import framesCatalog from './frames.json';
import tennogenCatalog from './tennogenFrames.json';
import { WARFRAME_ORDER } from './warframes';

export interface CatalogFrameRecord {
	id: string;
	name: string;
	ru?: string;
	image?: string;
	prime?: boolean;
	base?: string;
	auraPolarity?: string | string[];
	polarities?: string[];
	health?: number;
	shield?: number;
	armor?: number;
	energy?: number;
	sprint?: number;
	abilities?: string[];
	wiki?: string;
}

export interface TennoGenFrameEntry {
	slug: string;
	name: string;
	ok: boolean;
	tris: number;
	bytes: number;
	slots: string[];
	tintMasks: number;
	fullPbr: boolean;
	note: string;
	zipUrl: string;
}

export const POLARITY_RU: Record<string, string> = {
	madurai: 'Мадурай',
	vazarin: 'Вазарин',
	naramon: 'Нарамон',
	zenurik: 'Зенурик',
	unairu: 'Унайру',
	penjaga: 'Пенджага',
	umbra: 'Умбра',
	aura: 'Универсальная',
};

export function formatPolarity(val: unknown): string {
	if (typeof val !== 'string' || !val) return 'Нет';
	return POLARITY_RU[val.toLowerCase()] ?? val;
}

export function formatPolarities(vals: unknown): string {
	if (!Array.isArray(vals) || vals.length === 0) return 'Нет';
	return vals.map(formatPolarity).join(', ');
}

export function formatSprint(val: unknown): string {
	return Number(val ?? 1.0)
		.toFixed(2)
		.replace(/\.?0+$/, '');
}

const catalogFrames = (framesCatalog.frames ?? []) as CatalogFrameRecord[];
const catalogById = new Map(catalogFrames.map((f) => [f.id.toLowerCase(), f]));
const catalogByBaseName = new Map(catalogFrames.filter((f) => !f.prime).map((f) => [f.name.toLowerCase(), f]));
const primeByBaseName = new Map(
	catalogFrames.filter((f) => f.prime && f.base).map((f) => [f.base!.toLowerCase(), f])
);

const starterOrder = [...WARFRAME_ORDER];
const starterSet = new Set<string>(starterOrder);
const tennoFramesList = (tennogenCatalog.frames ?? []) as TennoGenFrameEntry[];

export const orderedTennoFrames: TennoGenFrameEntry[] = [
	...starterOrder
		.map((id) => tennoFramesList.find((f) => f.slug === id))
		.filter((f): f is TennoGenFrameEntry => Boolean(f)),
	...tennoFramesList.filter((f) => !starterSet.has(f.slug)),
];

export interface TennoFrameCatalogMeta {
	tennogen: TennoGenFrameEntry;
	baseRec?: CatalogFrameRecord;
	primeRec?: CatalogFrameRecord;
}

export const catalogMetaBySlug = new Map<string, TennoFrameCatalogMeta>(
	orderedTennoFrames.map((tg) => {
		const idKey = tg.slug.replace(/-/g, '_').toLowerCase();
		const baseRec = catalogById.get(idKey) ?? catalogByBaseName.get(tg.name.toLowerCase());
		const primeRec = primeByBaseName.get((baseRec?.name ?? tg.name).toLowerCase());
		return [tg.slug, { tennogen: tg, baseRec, primeRec }] as const;
	})
);
