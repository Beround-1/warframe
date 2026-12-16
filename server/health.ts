import { HOUR, DAY } from '../src/utils/tenno.ts';
type Status = {
	stateStamp?: number;
	directStamp?: number;
	catalog?: number;
	daily?: number;
	marketStatus?: number;
	marketRetryAt?: number;
	backupAt?: number;
	mirrorConfigured?: boolean;
	mirrorAt?: number;
	tracking?: number;
	communityAt?: number;
	issues?: string[];
	summary?: { latestClosedAt?: number; latestBookAt?: number; fresh24h?: number; fresh7d?: number };
};
export function assess(status: Status, now: number) {
	const warnings: string[] = [];
	const check = (key: string, stamp: number | undefined, ttl: number) => {
		if (!stamp || !Number.isSafeInteger(stamp) || stamp > now + 60000 || now - stamp > ttl)
			warnings.push(key);
	};
	check('fissures', Math.max(status.stateStamp ?? 0, status.directStamp ?? 0), 10 * 60000);
	check('catalog', status.catalog, DAY);
	check('daily', status.daily, 36 * HOUR);
	check('community', status.communityAt, 2 * DAY);
	check('closed', status.summary?.latestClosedAt, 4 * HOUR);
	check('book', status.summary?.latestBookAt, 6 * HOUR);
	check('backup', status.backupAt, 26 * HOUR);
	if (!status.tracking) warnings.push('no-tracked-items');
	if (!status.summary?.fresh24h || !status.summary?.fresh7d) warnings.push('no-comparison');
	if (status.mirrorConfigured && (!status.mirrorAt || status.mirrorAt !== status.backupAt))
		warnings.push('mirror');
	if ((status.marketRetryAt ?? 0) > now) warnings.push('market-paused');
	for (const issue of status.issues ?? []) warnings.push(issue);
	return { healthy: !warnings.length, warnings: [...new Set(warnings)] };
}
