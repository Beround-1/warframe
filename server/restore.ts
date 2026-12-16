import { readFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const [backup, target] = process.argv.slice(2);
if (!backup || !target) throw Error('Usage: node server/restore.ts backup.tgz new-directory');
const destination = resolve(target);
if (
	await access(destination).then(
		() => true,
		() => false
	)
)
	throw Error('Use a new directory for the restored database');
const loadDataDir = new Blob([new Uint8Array(await readFile(backup))]);
const db = new PGlite(destination, { loadDataDir });
try {
	const check = await db.query('SELECT source, count(*) AS records FROM prices GROUP BY source');
	console.log('Restored', check.rows);
} finally {
	await db.close();
}
