export const RELIC_TIERS = ['Lith', 'Meso', 'Neo', 'Axi', 'Requiem', 'Omnia'];

export type FissureMode = 'normal' | 'steel-path' | 'storm';

export interface Fissure {
	id: string;
	node: string;
	mission: string;
	enemy: string;
	tier: string;
	startsAt: number;
	expiresAt: number;
	mode: FissureMode;
}

// The World State endpoint can return raw node IDs after a game update.
// Names from WFCD/warframe-worldstate-data, data/solNodes.json.
const TAU_NODES: Record<string, [string, string]> = {
	TauNode104: ['Void Cascade (Fornax)', 'Каскад Бездны'],
	TauNode124: ['Survival (Fornax)', 'Выживание'],
	TauNode155: ['Silica (Perita)', 'Защита инженера'],
	TauNode156: ['Basalt (Perita)', 'Оборона конвоя'],
};

export function displayFissure(f: Fissure) {
	const tau = TAU_NODES[f.node];
	return tau ? { ...f, node: tau[0], mission: tau[1] } : f;
}

export const MISSION_NAMES: Record<string, string> = {
	Assault: 'Штурм',
	Ascension: 'Вознесение',
	Assassination: 'Убийство',
	Alchemy: 'Алхимия',
	Caches: 'Тайники',
	Convoy: 'Конвой',
	Defection: 'Перебежчики',
	'Infested Salvage': 'Спасение заражённого корабля',
	'Sanctuary Onslaught': 'Резня в Святилище',
	'The Circuit': 'Цепь',
	'Legacyte Harvest': 'Сбор легаситов',
	'The Perita Rebellion': 'Восстание на Перите',
	Pursuit: 'Преследование',
	Rush: 'Спешка',
	Capture: 'Захват',
	Convoy_defense: 'Оборона конвоя',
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
	const { id, node, missionType, tier, activation, expiry, isHard, isStorm, enemy } = raw as Record<
		string,
		unknown
	>;

	if (
		typeof id !== 'string' ||
		!id ||
		typeof node !== 'string' ||
		!node ||
		typeof missionType !== 'string' ||
		!missionType ||
		typeof tier !== 'string' ||
		!tier ||
		typeof activation !== 'string' ||
		typeof expiry !== 'string'
	)
		return;

	const startsAt = Date.parse(activation);
	const expiresAt = Date.parse(expiry);
	if (!Number.isFinite(startsAt) || !Number.isFinite(expiresAt) || expiresAt <= startsAt) return;

	return {
		id,
		node,
		mission: MISSION_NAMES[missionType] ?? missionType,
		enemy: typeof enemy === 'string' && enemy !== node ? enemy : '',
		tier,
		startsAt,
		expiresAt,
		mode: isStorm === true ? 'storm' : isHard === true ? 'steel-path' : 'normal',
	};
}

export function parseFissures(payload: unknown): Fissure[] {
	if (!Array.isArray(payload)) throw new Error('Unexpected fissure response');

	const fissures = new Map<string, Fissure>();
	for (const entry of payload) {
		const fissure = readFissure(entry);
		if (fissure) fissures.set(fissure.id, fissure);
	}
	if (payload.length && !fissures.size) throw new Error('No valid fissure records');

	return [...fissures.values()].sort((a, b) => a.expiresAt - b.expiresAt);
}
