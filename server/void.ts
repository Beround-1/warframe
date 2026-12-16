import raw from './nodes.json' with { type: 'json' };
import { parseFissures } from '../src/utils/fissures.ts';
import type { Feed } from '../src/utils/tenno.ts';

const {
	nodes,
	missions,
	tiers,
}: {
	nodes: Record<string, string[]>;
	missions: Record<string, string>;
	tiers: Record<string, string>;
} = raw;
const url = 'https://api.warframe.com/cdn/worldState.php';
type Timestamp = { $date?: { $numberLong?: string } };
type RecordDE = {
	_id?: { $oid?: string };
	Node: string;
	MissionType?: string;
	Modifier?: string;
	Hard?: boolean;
	Activation?: Timestamp;
	Expiry?: Timestamp;
	ActiveMissionTier?: string;
};
type Direct = { Time: number; ActiveMissions: RecordDE[]; VoidStorms: RecordDE[] };
const iso = (v?: Timestamp) => {
	const ms = Number(v?.$date?.$numberLong);
	return Number.isSafeInteger(ms) && ms > 0 && ms < 9e12 ? new Date(ms).toISOString() : undefined;
};
export function directFissures(data: Direct, now: number) {
	const stamp = data.Time * 1000;
	if (
		!Number.isSafeInteger(stamp) ||
		stamp < now - 6 * 60000 ||
		stamp > now + 60000 ||
		!Array.isArray(data.ActiveMissions) ||
		!Array.isArray(data.VoidStorms)
	)
		throw Error('DE world time or structure');
	const decode = (x: RecordDE, storm: boolean) => {
		const id = x?._id?.$oid;
		if (!id || !/^[0-9a-f]{24}$/i.test(id)) return;
		const [location, type, enemy] = nodes[x.Node] ?? [];
		const missionType = missions[x.MissionType ?? ''] || type;
		const tier = tiers[(storm ? x.ActiveMissionTier : x.Modifier) ?? ''];
		if (!location || !missionType || !tier) return;
		return {
			id,
			activation: iso(x.Activation),
			expiry: iso(x.Expiry),
			node: x.Node.startsWith('TauNode') ? x.Node : location,
			missionType,
			enemy,
			tier,
			isStorm: storm,
			isHard: x.Hard === true,
		};
	};
	const records = [
		...data.ActiveMissions.map((x) => decode(x, false)),
		...data.VoidStorms.map((x) => decode(x, true)),
	];
	const fissures = parseFissures(records);
	if (fissures.length < records.length * 0.9) throw Error('Incomplete DE fissures');
	return { stamp, fissures };
}
export async function supplement(feed: Feed, get: (url: string) => Promise<Direct>, now = Date.now()) {
	const current = feed.world?.data.stamp ?? 0;
	if (current >= now - 6 * 60000) {
		delete feed.direct;
		return;
	}
	if ((feed.direct?.stamp ?? 0) > now - 90000) return;
	const extra = directFissures(await get(url), now);
	if (extra.stamp > Math.max(current, feed.direct?.stamp ?? 0)) feed.direct = extra;
}
