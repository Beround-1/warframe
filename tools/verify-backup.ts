import { readdir } from 'node:fs/promises';
import { verifyBackup } from '../server/snapshots.ts';

const folder = (process.env.TENNO_DATA_DIR || '.tenno') + '/backups';
const file =
	process.argv[2] ??
	(await readdir(folder))
		.filter((n) => /^\d{4}-\d{2}-\d{2}\.tgz$/.test(n))
		.sort()
		.map((n) => folder + '/' + n)
		.at(-1);
if (!file) throw Error('No database backups found');
console.log(JSON.stringify(await verifyBackup(file), null, 2));
