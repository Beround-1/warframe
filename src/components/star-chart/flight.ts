import { destinations, missions, nameOf, type BodyId } from './origin.ts';
import type { profitable } from './layers.ts';
export const flightKey = 'tenno-flight-v1';
export const stops = destinations.flatMap((body) =>
	missions(body.id, []).map((m) => ({
		id: body.id + '/' + m.name,
		body: body.id,
		world: body.name,
		node: m.name,
		label: nameOf[m.name] ?? m.name,
		mode: m.mode,
	}))
);
export type Stop = (typeof stops)[number];
export const station = new Map(stops.map((s) => [s.id, s]));
export const maxStops = 12;
export type Flight = { plan: string[]; done: string[]; visited: string[] };
export function cleanFlight(data?: Partial<Flight>): Flight {
	const valid = (v: unknown) =>
		Array.isArray(v) ? [...new Set<string>(v.filter((k) => typeof k === 'string' && station.has(k)))] : [];
	const plan = valid(data?.plan).slice(0, maxStops);
	return { plan, done: valid(data?.done).filter((k) => plan.includes(k)), visited: valid(data?.visited) };
}
export function readFlight() {
	try {
		return cleanFlight(JSON.parse(localStorage.getItem(flightKey) || '{}'));
	} catch {
		return cleanFlight();
	}
}
export function orderWorlds(plan: string[]) {
	const steps: BodyId[] = [];
	for (const id of plan) {
		const body = station.get(id)?.body;
		if (body && body !== steps.at(-1)) steps.push(body);
	}
	return steps;
}
export function suggestions(
	entries: ReturnType<typeof profitable>,
	now: number,
	minutes: (f: ReturnType<typeof profitable>[number]['f']) => number,
	budget: number
) {
	const rows: { stop: Stop; duration: number; ev: number; entry: (typeof entries)[number] }[] = [];
	let elapsed = 0;
	for (const entry of [...entries].sort((a, b) => b.rate - a.rate)) {
		const f = entry.f,
			match = f.node.match(/^(.+) \(([^()]+)\)$/);
		const stop = match && station.get(match[2] + '/' + match[1]);
		const duration = minutes(f);
		if (
			!stop ||
			!(duration > 0) ||
			rows.some((r) => r.stop.id === stop.id) ||
			elapsed + duration > budget ||
			now + (elapsed + duration) * 60000 >= f.expiresAt
		)
			continue;
		rows.push({ stop, duration, ev: (entry.rate * duration) / 60, entry });
		elapsed += duration;
		if (rows.length === maxStops) break;
	}
	return rows;
}
