import raw from '../data/frames.json' with { type: 'json' };
import { boardRow, type Board } from './daily.ts';
import type { Catalog } from './tenno.ts';
export const { frames, library } = raw;
export type Frame = (typeof frames)[number];
export type Mod = (typeof library)[number] & {
	set?: string;
	setBonus?: number[];
	ranks?: Record<string, number>[];
};
export type Part = { name: string; rank: number; slot: 'none' | 'match' | 'other' };
export type Kit = {
	parts: Part[];
	reactor: boolean;
	aura: number;
	auraMod?: Part;
	exilus?: Part;
};
export const fitsMod = (frame: Frame, x: Mod) => !x.frame || x.frame === frame.base;
const familyAliases: Record<string, string> = {
	'Steel Fiber': 'Fiber',
	'Umbral Fiber': 'Fiber',
};
export const family = (n: string) =>
	familyAliases[n] ?? n.replace(/^(Primed |Umbral |Archon |Precision |Flawed |Sacrificial )/, '');
export const auraBonus = (m: Mod, p: Part) => {
	const base = m.drain + p.rank;
	if (p.slot === 'match') return base * 2;
	if (p.slot === 'other') return Math.floor(base * 0.8);
	return base;
};
export const kitCapacity = (kit: Kit) => {
	const aura = kit.auraMod
		? (() => {
				const mod = library.find((x) => x.name === kit.auraMod!.name);
				return mod && mod.kind === 'aura' ? auraBonus(mod, kit.auraMod!) : kit.aura;
			})()
		: kit.aura;
	return (kit.reactor ? 60 : 30) + aura;
};
export const cost = (m: Mod, p: Part) =>
	m.kind === 'aura'
		? 0
		: p.slot === 'match'
			? Math.ceil((m.drain + p.rank) / 2)
			: p.slot === 'other'
				? Math.round((m.drain + p.rank) * 1.25)
				: m.drain + p.rank;
export const kitDrain = (kit: Kit) => {
	let total = 0;
	for (const p of kit.parts) {
		const m = library.find((x) => x.name === p.name);
		if (m) total += cost(m, p);
	}
	if (kit.exilus) {
		const m = library.find((x) => x.name === kit.exilus!.name);
		if (m) total += cost(m, kit.exilus);
	}
	return total;
};
const validPart = (p: Part | undefined) =>
	!!p &&
	typeof p.name === 'string' &&
	Number.isInteger(p.rank) &&
	['none', 'match', 'other'].includes(p.slot);
export function validKit(frame: Frame, k: Kit) {
	if (
		!k ||
		!Array.isArray(k.parts) ||
		k.parts.length > 8 ||
		typeof k.reactor !== 'boolean' ||
		!Number.isInteger(k.aura) ||
		k.aura < 0 ||
		k.aura > 30
	)
		return false;
	if (k.auraMod !== undefined) {
		if (!validPart(k.auraMod)) return false;
		const m = library.find((x) => x.name === k.auraMod!.name);
		if (!m || m.kind !== 'aura' || k.auraMod.rank < 0 || k.auraMod.rank > m.max) return false;
	}
	const used = new Set<string>();
	if (k.exilus !== undefined) {
		if (!validPart(k.exilus)) return false;
		const m = library.find((x) => x.name === k.exilus!.name);
		if (!m || m.kind !== 'exilus' || !fitsMod(frame, m) || k.exilus.rank < 0 || k.exilus.rank > m.max)
			return false;
		used.add(family(m.name));
	}
	for (const p of k.parts) {
		const m = validPart(p) ? library.find((x) => x.name === p.name) : undefined;
		if (
			!m ||
			m.kind === 'aura' ||
			!fitsMod(frame, m) ||
			p.rank < 0 ||
			p.rank > m.max ||
			used.has(family(m.name))
		)
			return false;
		used.add(family(m.name));
	}
	return true;
}
// Older catalogs used the five-rank Intermediate variant for these eight mods.
const legacyRanks = new Set([
	'Aviator',
	'Handspring',
	'Master Thief',
	'Rage',
	'Retribution',
	'Shock Absorbers',
	'Sure Footed',
	'Warm Coat',
]);
export function restoreKit(frame: Frame, raw: unknown): Kit | undefined {
	const k = raw as Kit & { testedFor?: unknown };
	if (!k || (k.testedFor !== undefined && (typeof k.testedFor !== 'string' || k.testedFor.length > 32)))
		return;
	if (validKit(frame, k)) return k;
	if (!Array.isArray(k.parts) || k.parts.length > 8) return;
	const adjust = (p: Part) =>
		validPart(p) && legacyRanks.has(p.name) && (p.rank === 4 || p.rank === 5) ? { ...p, rank: 3 } : p;
	const next = { ...k, parts: k.parts.map(adjust), ...(k.exilus ? { exilus: adjust(k.exilus) } : {}) };
	return validKit(frame, next) ? next : undefined;
}
export function fitSlots(k: Kit, frame: Frame): Kit {
	const parts = k.parts.map((p) => ({ ...p, slot: 'none' as Part['slot'] }));
	const slots = [...frame.polarities];
	const ranked = parts
		.map((p) => ({ p, m: library.find((x) => x.name === p.name)! }))
		.sort((a, b) => cost(b.m, b.p) - cost(a.m, a.p));
	for (const { m, p } of ranked) {
		const i = slots.indexOf(m.polarity);
		if (i !== -1) {
			p.slot = 'match';
			slots.splice(i, 1);
		}
	}
	const left = ranked.reverse().filter((x) => x.p.slot === 'none');
	for (let i = 0; i < Math.min(left.length, Math.max(0, parts.length + slots.length - 8)); i++)
		left[i].p.slot = 'other';
	let auraMod = k.auraMod;
	if (auraMod) {
		const m = library.find((x) => x.name === auraMod!.name);
		const slot: Part['slot'] = !frame.auraPolarity
			? 'none'
			: m?.polarity === frame.auraPolarity
				? 'match'
				: 'other';
		auraMod = { ...auraMod, slot };
	}
	return { ...k, parts, ...(auraMod ? { auraMod } : {}) };
}
export function starter(frame: Frame, mods: string[], auraName?: string, exilusName?: string): Kit {
	const parts: Part[] = [];
	let auraMod: Part | undefined;
	let exilus: Part | undefined;
	if (auraName) {
		const am = library.find((x) => x.name === auraName && x.kind === 'aura');
		if (am) auraMod = { name: am.name, rank: am.max, slot: 'none' };
	}
	if (exilusName) {
		const em = library.find((x) => x.name === exilusName && x.kind === 'exilus');
		if (em && fitsMod(frame, em)) exilus = { name: em.name, rank: em.max, slot: 'none' };
	}
	for (const n of mods) {
		const m = library.find((x) => x.name === n && x.kind !== 'aura');
		if (
			m &&
			fitsMod(frame, m) &&
			parts.length < 8 &&
			(!exilus || family(exilus.name) !== family(n)) &&
			!parts.some((x) => family(x.name) === family(n))
		)
			parts.push({ name: n, rank: m.max, slot: 'none' });
	}
	return fitSlots(
		{ parts, reactor: true, aura: 0, ...(auraMod ? { auraMod } : {}), ...(exilus ? { exilus } : {}) },
		frame
	);
}
export function computeStats(frame: Frame, kit: Kit) {
	const equipped = [
		...kit.parts,
		...(kit.exilus ? [kit.exilus] : []),
		...(kit.auraMod ? [kit.auraMod] : []),
	]
		.map((p) => ({ p, m: library.find((x) => x.name === p.name) as Mod | undefined }))
		.filter((x): x is { p: Part; m: Mod } => !!x.m);
	const umbraCount = equipped.filter((x) => x.m.set === 'umbra').length;
	const acc: Record<string, number> = {
		health: 0,
		healthFlat: 0,
		shield: 0,
		shieldFlat: 0,
		armor: 0,
		energy: 0,
		energyFlat: 0,
		sprint: 0,
		strength: 0,
		duration: 0,
		efficiency: 0,
		range: 0,
	};
	let shieldMult = 1;
	for (const { p, m } of equipped) {
		const row = m.ranks?.[p.rank];
		if (!row) continue;
		const mult =
			m.set === 'umbra' && umbraCount >= 2 && m.setBonus?.[umbraCount - 2] != null
				? 1 + m.setBonus[umbraCount - 2]
				: 1;
		for (const [k, v] of Object.entries(row)) {
			if (k === 'shieldMult') shieldMult *= v;
			else acc[k] = (acc[k] ?? 0) + v * mult;
		}
	}
	const health = Math.max(1, Math.round(frame.health * (1 + acc.health / 100) + acc.healthFlat));
	const shield =
		frame.shield === 0
			? 0
			: Math.max(0, Math.round((frame.shield * (1 + acc.shield / 100) + acc.shieldFlat) * shieldMult));
	const armor = Math.max(0, Math.round(frame.armor * (1 + acc.armor / 100)));
	const energy =
		frame.energy === 0
			? 0
			: Math.max(0, Math.round(frame.energy * (1 + acc.energy / 100) + acc.energyFlat));
	const sprint = Math.round(frame.sprint * (1 + acc.sprint / 100) * 100) / 100;
	const strength = Math.max(10, Math.round((100 + acc.strength) * 10) / 10);
	const duration = Math.max(10, Math.round((100 + acc.duration) * 10) / 10);
	const efficiencyRaw = Math.round((100 + acc.efficiency) * 10) / 10;
	const efficiency = Math.min(175, Math.max(45, efficiencyRaw));
	const range = Math.max(30, Math.round((100 + acc.range) * 10) / 10);
	const ehp = Math.round(health * (1 + armor / 300) + shield * 2);
	return {
		health,
		shield,
		armor,
		energy,
		sprint,
		strength,
		duration,
		efficiency,
		efficiencyRaw,
		range,
		ehp,
		umbraCount,
	};
}
export const setKeys = ['blueprint', 'chassis_blueprint', 'neuroptics_blueprint', 'systems_blueprint'];
export function unitAsk(slug: string, board?: Board, catalog?: Catalog) {
	const pair = boardRow(board, catalog?.items[slug])?.at(-1);
	if (!pair || !pair[0] || pair[0] < pair[1] || (pair[2] ?? 1) !== 1) return;
	return pair[0];
}
export function bundles(board: Board | undefined, c: Catalog | undefined) {
	if (!c || !board) return [];
	return frames
		.filter((f) => f.prime)
		.flatMap((f) => {
			const slug = f.id + '_set';
			if (!c.items[slug]) return [];
			const parts = setKeys.map((key) => {
				const id = f.id + '_' + key;
				return { id, price: unitAsk(id, board, c) };
			});
			const total = parts.every((p) => p.price) ? parts.reduce((s, p) => s + p.price!, 0) : undefined;
			const price = unitAsk(slug, board, c);
			return [{ f, slug, parts, price, total, diff: total && price ? total - price : undefined }];
		});
}

// Minimise lost ranks for this slot layout. For ties, spread reductions across mods.
export function fitRanks(kit: Kit) {
	const exilusMod = kit.exilus ? library.find((x) => x.name === kit.exilus!.name) : undefined;
	const exilusDrain = kit.exilus && exilusMod ? cost(exilusMod, kit.exilus) : 0;
	const capacity = kitCapacity(kit) - exilusDrain;
	if (capacity < 0) return;
	type Option = { parts: Part[]; lost: number; penalty: number };
	const better = (a: Option, b?: Option) =>
		!b || a.lost < b.lost || (a.lost === b.lost && a.penalty < b.penalty);
	let byCost = new Map<number, Option>([[0, { parts: [], lost: 0, penalty: 0 }]]);
	for (const part of kit.parts) {
		const mod = library.find((x) => x.name === part.name);
		if (!mod) return;
		const options = new Map<number, Option>();
		for (const [spent, prev] of byCost) {
			for (let rank = part.rank; rank >= 0; rank--) {
				const p = { ...part, rank },
					total = spent + cost(mod, p);
				if (total > capacity) continue;
				const loss = part.rank - rank;
				const next = {
					parts: [...prev.parts, p],
					lost: prev.lost + loss,
					penalty: prev.penalty + loss * loss,
				};
				if (better(next, options.get(total))) options.set(total, next);
			}
		}
		byCost = options;
	}
	let best: Option | undefined;
	for (const opt of byCost.values()) if (better(opt, best)) best = opt;
	return best ? { ...kit, parts: best.parts } : undefined;
}
