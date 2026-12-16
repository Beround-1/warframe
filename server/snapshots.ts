import { createHash, randomUUID } from 'node:crypto';
import { readFile, writeFile, link, unlink, stat, realpath } from 'node:fs/promises';
import { dirname, join, isAbsolute } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
const hash = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

// Only an explicitly configured, existing directory can receive a second copy.
// Hard-link the checked temporary file within that directory without overwriting.
export async function mirrorBackup(source: string, destination: string) {
	if (
		!isAbsolute(destination) ||
		!(await stat(destination)).isDirectory() ||
		(await realpath(dirname(source))) === (await realpath(destination))
	)
		throw Error('Expected a separate absolute backup directory');
	const payload = await readFile(source);
	const digest = hash(payload);
	const name = 'tenno-' + digest + '.tgz';
	const target = join(destination, name);
	const verify = async (file: string) => {
		if (hash(await readFile(file)) !== digest) throw Error('Backup checksum mismatch');
	};
	try {
		await verify(target);
		return name;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
	}
	const scratch = join(destination, '.tenno-' + randomUUID() + '.tmp');
	await writeFile(scratch, payload, { flag: 'wx', mode: 0o600, flush: true });
	try {
		await verify(scratch);
		await link(scratch, target);
		await verify(target);
	} finally {
		await unlink(scratch);
	}
	return name;
}

export async function verifyBackup(path: string) {
	const bytes = await readFile(path);
	const digest = hash(bytes);
	const expected = path.match(/tenno-([0-9a-f]{64})\.tgz$/)?.[1];
	if (expected && digest !== expected) throw Error('Backup checksum mismatch');
	const loadDataDir = new Blob([new Uint8Array(bytes)]);
	const db = new PGlite('memory://', { loadDataDir });
	try {
		const result = await db.query<{ source: string; records: number }>(
			'SELECT source,count(*)::int AS records FROM prices GROUP BY source ORDER BY source'
		);
		const catalog = await db.query(
			"SELECT 1 FROM cache WHERE key IN ('catalog-v2','catalog-v3') LIMIT 1"
		);
		if (!catalog.rows.length) throw Error('Missing catalog');
		const duplicates = await db.query(
			'SELECT 1 FROM prices GROUP BY market,slug,rank,source,bucket HAVING count(*)>1 LIMIT 1'
		);
		if (duplicates.rows.length) throw Error('Duplicate price buckets');
		return { hash: digest, counts: result.rows };
	} finally {
		await db.close();
	}
}
