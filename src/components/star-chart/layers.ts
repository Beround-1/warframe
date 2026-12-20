import { farmBaseline } from '../../utils/analysis.ts';
import { fits, metrics, valueOfRelic, type Feed, type Relic } from '../../utils/tenno.ts';
import type { Fissure } from '../../utils/fissures.ts';
import { bodies, missions, type BodyId } from './origin.ts';
// Regional materials, not guaranteed node rewards. https://wiki.warframe.com/w/Resources
import materials from '../../data/atlasResources.json' with { type: 'json' };
// Matching mission names and modes from server/nodes.json (tools/WFCD-NODES-LICENSE.txt).
import factions from '../../data/atlasEnemies.json' with { type: 'json' };

export const layers = {
	system: 'Система',
	fissure: 'Разломы',
	materials: 'Ресурсы',
	relic: 'Реликвии',
	standing: 'Репутация',
	profit: 'Платина',
	flight: 'Маршрут',
	progress: 'Прогресс',
};
export type Layer = keyof typeof layers;
export const resources: Record<string, string[]> = materials;
export const enemies: Record<string, string> = factions;
export const factionNames: Record<string, string> = {
	Grineer: 'Гринир',
	Corpus: 'Корпус',
	Infested: 'Заражённые',
	Corrupted: 'Порабощённые',
	Crossfire: 'Перекрёстный огонь',
	Sentient: 'Владеющие Разумом',
	Orokin: 'Орокин',
	'The Murmur': 'Шёпот',
};
export function regional(id: BodyId) {
	return Object.keys(resources).filter((key) => resources[key].includes(id));
}
export type Drop = { id: string; chance: number; rotation: string; node: string };
const known = new Map(Array.from(bodies.keys(), (id) => [id, new Set(missions(id, []).map((m) => m.name))]));
export function dropsByWorld(relics: Relic[]) {
	const result = new Map<BodyId, Drop[]>();
	for (const { id, sources } of relics)
		for (const { node, rotation, chance } of sources) {
			const [place, body] = node.split(' · ');
			const world = body as BodyId;
			if (!known.get(world)?.has(place) || !(chance > 0)) continue;
			const list = result.get(world) ?? [];
			list.push({ id, node: place, rotation, chance });
			result.set(world, list);
		}
	for (const group of result.values()) group.sort((a, b) => b.chance - a.chance);
	return result;
}

export function valuations(feed: Feed, now: number) {
	const prices = Object.fromEntries(
		Object.entries(feed.market.closed).map(([id, entry]) => [id, metrics(entry, 1, now)])
	);
	const { farmPrices, reference } = farmBaseline(feed, prices, now);
	const ranked = (feed.catalog?.data.relics ?? [])
		.filter((r) => r.sources.length || r.id === 'Requiem Eterna')
		.map((r) => ({ r, value: valueOfRelic(r, 0, 1, farmPrices) }))
		.filter((v) => v.value?.ev && !v.value.missing)
		.sort((a, b) => b.value!.ev - a.value!.ev);
	return { ranked, reference };
}
export function profitable(
	events: Fissure[],
	prices: ReturnType<typeof valuations>,
	now: number,
	minutes: (f: Fissure) => number
) {
	return events
		.flatMap((f) => {
			const duration = minutes(f);
			const best = prices.ranked.find((x) => fits(f.tier, x.r));
			if (!best?.value || f.expiresAt <= now + duration * 60000) return [];
			return [{ f, relic: best.r, rate: (best.value.ev * 60) / duration }];
		})
		.sort((a, b) => b.rate - a.rate);
}
