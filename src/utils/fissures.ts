const FISSURES_URL = 'https://api.warframestat.us/pc/fissures';

export const RELIC_TIERS = ['Lith', 'Meso', 'Neo', 'Axi', 'Requiem', 'Omnia'];

export type FissureMode = 'normal' | 'steel-path' | 'storm';

export interface Fissure {
	id: string;
	node: string;
	mission: string;
	tier: string;
	startsAt: number;
	expiresAt: number;
	mode: FissureMode;
}

const MISSION_NAMES: Record<string, string> = {
	Assault: 'Штурм',
	Capture: 'Захват',
	Defense: 'Оборона',
	Disruption: 'Сбой',
	Excavation: 'Раскопки',
	Exterminate: 'Зачистка',
	Extermination: 'Зачистка',
	'Free Roam': 'Открытый мир',
	Hijack: 'Угон',
	Interception: 'Перехват',
	'Mobile Defense': 'Мобильная оборона',
	Rescue: 'Спасение',
	Sabotage: 'Диверсия',
	Skirmish: 'Стычка',
	Spy: 'Шпионаж',
	Survival: 'Выживание',
	'Void Cascade': 'Каскад Бездны',
	'Void Flood': 'Поток Бездны',
	'Void Armageddon': 'Армагеддон Бездны',
	Volatile: 'Диверсия на корабле',
};

function readFissure(raw: unknown): Fissure | undefined {
	if (!raw || typeof raw !== 'object') return;
	const { id, node, missionType, tier, activation, expiry, isHard, isStorm } =
		raw as Record<string, unknown>;

	if (
		typeof id !== 'string' || !id ||
		typeof node !== 'string' || !node ||
		typeof missionType !== 'string' || !missionType ||
		typeof tier !== 'string' || !tier ||
		typeof activation !== 'string' || typeof expiry !== 'string'
	) return;

	const startsAt = Date.parse(activation);
	const expiresAt = Date.parse(expiry);
	if (!Number.isFinite(startsAt) || !Number.isFinite(expiresAt) || expiresAt <= startsAt) return;

	return {
		id,
		node,
		mission: MISSION_NAMES[missionType] ?? missionType,
		tier,
		startsAt,
		expiresAt,
		mode: isStorm === true ? 'storm' : isHard === true ? 'steel-path' : 'normal',
	};
}

export async function fetchFissures(signal: AbortSignal): Promise<Fissure[]> {
	const response = await fetch(FISSURES_URL, { signal });
	if (!response.ok) throw new Error(`World State HTTP ${response.status}`);

	const payload: unknown = await response.json();
	if (!Array.isArray(payload)) throw new Error('Unexpected fissure response');

	const fissures = new Map<string, Fissure>();
	for (const entry of payload) {
		const fissure = readFissure(entry);
		if (fissure) fissures.set(fissure.id, fissure);
	}
	if (payload.length && !fissures.size) throw new Error('No valid fissure records');

	return [...fissures.values()].sort((a, b) => a.expiresAt - b.expiresAt);
}
