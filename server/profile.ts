import { relay, RelayError } from './relay.ts';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, openSync, closeSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { handlePattern, project, validSave } from '../src/utils/profile.ts';
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const secret = () => randomBytes(32).toString('base64url');
const lifetime = 30 * 86400;
const limit = 5 * 1024 * 1024;
export function profiles(dir: string, origin = 'https://warframe.anisolo.online') {
	mkdirSync(dir, { recursive: true, mode: 0o700 });
	const file = join(dir, 'profiles.sqlite');
	closeSync(openSync(file, 'a', 0o600));
	const db = new DatabaseSync(file);
	db.exec(`CREATE TABLE IF NOT EXISTS users(handle TEXT PRIMARY KEY COLLATE NOCASE, digest TEXT NOT NULL, revision INTEGER DEFAULT 0, updated INTEGER, data BLOB, card TEXT);
 CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, handle TEXT REFERENCES users(handle), expires INTEGER);`);
	const social = relay(db);
	const cookie = origin.startsWith('https:') ? '__Host-tenno' : 'tenno';
	const attempts = new Map<string, number>();
	let reset = 0;
	return async function route(req: IncomingMessage, res: ServerResponse) {
		res.setHeader('Content-Type', 'application/json; charset=utf-8');
		res.setHeader('Cache-Control', 'private, no-store');
		res.setHeader('X-Content-Type-Options', 'nosniff');
		function reply(status: number, data: unknown) {
			res.writeHead(status).end(JSON.stringify(data));
		}
		const fail = (n: number, error: string) => reply(n, { error });
		const op = req.url!.split('?')[0].slice('/api/tenno/profile/'.length);
		const now = Date.now();
		const sid = hash(
			req.headers.cookie
				?.split(/; */)
				.find((s) => s.startsWith(cookie + '='))
				?.slice(cookie.length + 1) || ''
		);
		const setCookie = (id: string) =>
			res.setHeader(
				'Set-Cookie',
				cookie +
					'=' +
					id +
					'; HttpOnly; SameSite=Lax; Path=/; Max-Age=' +
					(id ? lifetime : 0) +
					(origin.startsWith('https:') ? '; Secure' : '')
			);
		const session = () =>
			db
				.prepare(
					'SELECT u.handle, revision, updated, card IS NOT NULL AS published FROM users u JOIN sessions s ON u.handle=s.handle WHERE s.id=? AND expires>?'
				)
				.get(sid, Date.now());
		try {
			if (now >= reset) {
				reset = now + 60000;
				attempts.clear();
				db.prepare('DELETE FROM sessions WHERE expires<=?').run(now);
			}
			const ip = String(req.headers['x-real-ip'] || req.socket.remoteAddress);
			if (op === 'relay' && req.method === 'GET') {
				const n = (attempts.get('relay-read:' + ip) || 0) + 1;
				attempts.set('relay-read:' + ip, n);
				if (n > 240) return fail(429, 'Подожди минуту перед обновлением Реле.');
			}
			if (req.method === 'GET') {
				if (op === 'relay')
					return reply(
						200,
						social.read(String(session()?.handle || ''), new URL(req.url!, origin).searchParams)
					);
				if (op === 'me') return reply(200, session() || null);
				if (op.startsWith('view/') && handlePattern.test(op.slice(5))) {
					const row = db.prepare('SELECT handle,card FROM users WHERE handle=?').get(op.slice(5));
					if (row?.card) return reply(200, { handle: row.handle, card: JSON.parse(String(row.card)) });
				}
				return fail(404, 'Профиль закрыт или не существует.');
			}
			if (
				req.method !== 'POST' ||
				req.headers.origin !== origin ||
				req.headers['content-type'] !== 'application/json'
			)
				return fail(403, 'Проверь адрес сайта.');
			const key = (op === 'register' ? 'new' : op === 'login' ? 'login' : 'write') + ip;
			const count = (attempts.get(key) || 0) + 1;
			attempts.set(key, count);
			if (count > (op === 'register' ? 4 : op === 'login' ? 15 : 60))
				return fail(429, 'Слишком много запросов. Подожди минуту.');
			const chunks: Buffer[] = [];
			let size = 0;
			for await (const chunk of req) {
				size += chunk.length;
				if (size > (op === 'save' ? 1000000 : 32768)) return fail(413, 'Слишком большой объём данных.');
				chunks.push(chunk);
			}
			const raw = Buffer.concat(chunks);
			const compressed = req.headers['content-encoding'] === 'gzip';
			const body = JSON.parse((compressed ? gunzipSync(raw, { maxOutputLength: limit }) : raw).toString());
			if (op === 'logout') {
				db.prepare('DELETE FROM sessions WHERE id=?').run(sid);
				setCookie('');
				return reply(200, null);
			}
			if (op === 'register' || op === 'login') {
				const name = body.handle;
				if (typeof name !== 'string' || !handlePattern.test(name))
					return fail(400, 'Логин от 3 до 24 символов. Используй латиницу, цифры, дефис или подчёркивание.');
				const code = op === 'register' ? secret() : String(body.code);
				if (op === 'register') {
					if (Number(db.prepare('SELECT count(*) n FROM users').get()?.n) >= 5000)
						return fail(503, 'Регистрация временно закрыта.');
					if (
						!db.prepare('INSERT OR IGNORE INTO users(handle,digest) VALUES(?,?)').run(name, hash(code))
							.changes
					)
						return fail(409, 'Логин занят.');
				} else if (!db.prepare('SELECT 1 FROM users WHERE handle=? AND digest=?').get(name, hash(code)))
					return fail(401, 'Неверный логин или код.');
				const id = secret();
				db.prepare('DELETE FROM sessions WHERE id=?').run(sid);
				db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash(id), name, now + lifetime * 1000);
				setCookie(id);
				return reply(200, { handle: name, ...(op === 'register' ? { code } : {}) });
			}
			const user = session();
			if (!user) return fail(401, 'Войди в профиль снова.');
			if (body.handle !== user.handle) return fail(409, 'Аккаунт изменился. Обнови страницу.');
			if (op === 'relay') {
				social.write(String(user.handle), body);
				return reply(200, { ok: true });
			}
			if (op === 'load') {
				const row = db.prepare('SELECT data FROM users WHERE handle=?').get(user.handle);
				if (!row?.data) return fail(404, 'В облаке пока пусто.');
				return reply(200, {
					...user,
					save: JSON.parse(gunzipSync(row.data as Uint8Array, { maxOutputLength: limit }).toString()).save,
				});
			}
			if (body.revision !== user.revision)
				return fail(409, 'Облако изменилось на другом устройстве. Обнови страницу и проверь версию.');
			if (op === 'save') {
				if (!compressed || !validSave(body.save)) return fail(400, 'Не удалось проверить сохранение.');
				if (Number(db.prepare('SELECT sum(length(data)) n FROM users').get()?.n) > 1024 ** 3)
					return fail(507, 'Недостаточно места на сервере.');
				db.prepare('UPDATE users SET data=?,updated=?,revision=revision+1 WHERE handle=?').run(
					raw,
					now,
					user.handle
				);
			} else if (op === 'publish') {
				const card = body.card === null ? null : JSON.stringify(project(body.card));
				db.prepare('UPDATE users SET card=?,revision=revision+1 WHERE handle=?').run(card, user.handle);
			} else return fail(404, 'Нет такой команды.');
			return reply(200, session());
		} catch (e) {
			if (e instanceof RelayError) return fail(400, e.message);
			if (!res.headersSent)
				return fail(400, 'Не удалось обработать запрос. Проверь данные и размер сохранения.');
		}
	};
}
