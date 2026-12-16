import raw from '../data/frames.json' with { type: 'json' };
import { boardRow, type Board } from './daily.ts';
import type { Catalog } from './tenno.ts';
export const { frames, library } = raw;
export type Frame = (typeof frames)[number];
export type Mod = (typeof library)[number];
export type Part = { name: string; rank: number; slot: 'none' | 'match' | 'other' };
export type Kit = { parts: Part[]; reactor: boolean; aura: number };
export const fitsMod = (frame: Frame, x: Mod) => !x.frame || x.frame === frame.base;
export const family = (n: string) =>
	n.replace(/^(Primed |Umbral |Archon |Amar's |Boreal's |Nira's |Sacrificial )/, '');
export const cost = (m: Mod, p: Part) =>
	p.slot === 'match'
		? Math.ceil((m.drain + p.rank) / 2)
		: p.slot === 'other'
			? Math.round((m.drain + p.rank) * 1.25)
			: m.drain + p.rank;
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
	const used = new Set<string>();
	for (const p of k.parts) {
		const m = p && library.find((x) => x.name === p.name);
		if (
			!m ||
			!fitsMod(frame, m) ||
			!Number.isInteger(p.rank) ||
			p.rank < 0 ||
			p.rank > m.max ||
			!['none', 'match', 'other'].includes(p.slot) ||
			used.has(family(m.name))
		)
			return false;
		used.add(family(m.name));
	}
	return true;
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
	return { ...k, parts };
}
export function starter(frame: Frame, mods: string[]): Kit {
	const parts: Part[] = [];
	for (const n of mods) {
		const m = library.find((x) => x.name === n);
		if (m && fitsMod(frame, m) && parts.length < 8 && !parts.some((x) => family(x.name) === family(n)))
			parts.push({ name: n, rank: m.max, slot: 'none' });
	}
	return fitSlots({ parts, reactor: true, aura: 0 }, frame);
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
	const capacity = (kit.reactor ? 60 : 30) + kit.aura;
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
