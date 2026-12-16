import { writeFile } from 'node:fs/promises';
const url = 'https://www-static.warframe.com/repos/WarframeUsageData2025.json';
const result = await fetch(url, { signal: AbortSignal.timeout(20_000) });
if (!result.ok) throw Error('Usage report unavailable');
const frames = (await result.json()).ALL.Warframe;
const stats = Object.entries(frames).map(([name, v]) => ({
	name,
	values: ['ALL', ...Array.from({ length: 37 }, (_, i) => i + '')].map((k) =>
		v[k] == null ? null : Number((100 * v[k]).toFixed(5))
	),
}));
const sum = stats.reduce((n, f) => n + f.values[0], 0);
if (Math.abs(sum - 100) > 0.02 || stats.length < 80) throw Error('Incomplete data');
await writeFile('src/data/usage2025.json', JSON.stringify(stats) + '\n');
console.log(stats.length, 'frames');
