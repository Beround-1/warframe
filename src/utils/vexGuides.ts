import { normalize } from './vex';

const guides = import.meta.glob('../content/docs/**/*.mdx', {
	query: '?raw',
	import: 'default',
	eager: true,
}) as Record<string, string>;
const entries = Object.entries(guides).flatMap(([file, raw]) => {
	const path = '/' + file.split('/docs/')[1].replace(/(?:\/index)?\.mdx$/, '/');
	return raw
		.replace(/^---[\s\S]*?\n---/, '')
		.split('\n')
		.map((line) =>
			line
				.replace(/<[^>]+>/g, ' ')
				.replace(/[*#`]/g, '')
				.trim()
		)
		.filter((line) => line.length > 35 && !line.startsWith('import ') && !line.includes('=>'))
		.map((line) => ({ path, line, normal: normalize(line) }));
});
export function guidance(text: string) {
	const words = Array.from(
		new Set(
			normalize(text)
				.split(' ')
				.filter((w) => w.length >= 4)
				.map((w) => w.slice(0, Math.min(w.length, 6)))
		)
	);
	const matches = entries
		.map((entry) => ({
			...entry,
			score: words.reduce((n, w) => n + (entry.normal.includes(w) ? w.length : 0), 0),
		}))
		.filter((x) => x.score >= 6)
		.sort((a, b) => b.score - a.score)
		.slice(0, 3);
	return {
		path: matches[0]?.path,
		notes: matches
			.map((x) => x.line)
			.join('\n')
			.slice(0, 840),
	};
}

export function codexFact(text: string) {
	const q = normalize(text);
	const rule = [
		[/полярност|как.*форм[ау]|что такое форма/, 'Форма:'],
		[/катализатор|реактор орокин/, 'Реактор / Катализатор'],
		[/базов.*вместимост/, 'Базовая вместимость'],
		[/аур.*вместим|стойк.*вместим/, 'Ауры и Стойки'],
		[/вирус/, '| Вирус |'],
		[/коррози/, '| Коррозия |'],
		[/магнитн.*урон|статус магнит/, '| Магнит |'],
		[/радиаци/, '| Радиация |'],
		[/взрывн.*урон/, '| Взрыв |'],
		[/газов.*урон/, '| Газ |'],
	] as const;
	const hit = rule.find(([regex]) => regex.test(q));
	const entry = hit && entries.find((e) => e.path === '/arsenal/modding-basics/' && e.line.includes(hit[1]));
	if (!entry) return;
	const value = entry.line
		.replace(/^- /, '')
		.replace(/^\| | \|$/g, '')
		.replaceAll(' | ', ' · ');
	return { source: 'Кодекс · Моддинг', text: value, path: entry.path, label: 'Открыть статью' };
}
