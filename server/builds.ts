import { communitySource, gameModes } from '../src/utils/popularity.ts';
import { DAY, type CommunityBuild, type Entry } from '../src/utils/tenno.ts';
import snapshot from '../src/data/community.json' with { type: 'json' };

// Read the public list only. Discard HTML, descriptions, profiles and member links.
export function parseCommunity(html: string, now: number): CommunityBuild[] {
	if (html.length > 4000000) throw Error('Community response too large');
	const cards = html
		.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
		.split(/<article\b/i)
		.slice(1);
	const rows = new Map<string, CommunityBuild>();
	for (const block of cards) {
		const card = block.split('</article>')[0];
		const path = card.match(/href="(\/builds\/[A-Za-z0-9_-]{8,260})"/)?.[1];
		const line = card.split('</h3>')[1]?.split('</p>')[0];
		const name = line?.match(
			/<span\b[^>]*>([A-Za-z0-9 .'-]{2,48})<\/span>\s*<a\s[^>]*href="\/members\//
		)?.[1];
		const md = line?.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\b/);
		const points = Number(card.match(/title="(-?\d{1,8}) points?"/)?.[1]);
		const views = Number(card.match(/title="(\d{1,10}) views?"/)?.[1]);
		if (!path || !name || !md || !Number.isSafeInteger(points) || !Number.isSafeInteger(views)) continue;
		const date = md[3] + '-' + md[1].padStart(2, '0') + '-' + md[2].padStart(2, '0');
		const t = Date.parse(date);
		if (!Number.isFinite(t) || t > now + DAY || new Date(t).toISOString().slice(0, 10) !== date)
			continue;
		const frame = name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
		const before = card.match(/Last saved before Update (\d{1,3}\.\d{1,2}):/)?.[1];
		const modes = Object.keys(gameModes).filter((m) => card.includes('>' + m + '</span>'));
		rows.set(path, { frame, path, points, views, date, modes, ...(before ? { before } : {}) });
	}
	if (!rows.size || rows.size < cards.length * 0.85) throw Error('Incomplete community cards');
	return [...rows.values()];
}
export const communitySeed: Entry<CommunityBuild[]> = snapshot;
export async function getCommunity() {
	const res = await fetch(communitySource, {
		headers: {
			'User-Agent': 'TennoOS/0.4 (+https://github.com/Beround-1/warframe)',
			'Accept-Language': 'en',
		},
		signal: AbortSignal.timeout(7000),
	});
	if (!res.ok) throw Error('Community HTTP ' + res.status);
	const at = Date.now();
	return { at, data: parseCommunity(await res.text(), at) };
}
