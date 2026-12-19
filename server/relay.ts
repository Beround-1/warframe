import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { pilots } from '../src/utils/profile.ts';
import { readLook } from '../src/utils/studio.ts';
import { frames, restoreKit, type Part } from '../src/utils/workbench.ts';
import { goals, platforms, languages, crests, colors, season, themes } from '../src/utils/relay.ts';
export class RelayError extends Error {}
function check(condition: unknown, msg = 'Действие недоступно. Обнови Реле.'): asserts condition {
	if (!condition) throw new RelayError(msg);
}
function str(v: unknown, max = 300) {
	check(typeof v === 'string' && v.trim() && v.trim().length <= max, 'Проверь текст и длину сообщения.');
	return v.trim();
}
function pick<T>(list: readonly T[], v: T) {
	check(list.includes(v));
	return v;
}
function ordinal(list: unknown[], v: number) {
	check(Number.isInteger(v) && v >= 0 && v < list.length);
	return v;
}
const part = ({ name, rank, slot }: Part) => ({ name, rank, slot });
export function relay(db: DatabaseSync) {
	db.exec(`
 CREATE TABLE IF NOT EXISTS pilots(name TEXT PRIMARY KEY, frame TEXT, pulse INTEGER, season INTEGER);
 CREATE TABLE IF NOT EXISTS links(a TEXT,b TEXT,kind TEXT,PRIMARY KEY(a,b,kind));
 CREATE TABLE IF NOT EXISTS teams(id INTEGER PRIMARY KEY AUTOINCREMENT,kind TEXT,owner TEXT,title TEXT,description TEXT,goal TEXT,platform TEXT,lang TEXT,crest INTEGER,color INTEGER,expires INTEGER);
 CREATE TABLE IF NOT EXISTS crew(team INTEGER REFERENCES teams ON DELETE CASCADE,name TEXT,role TEXT,PRIMARY KEY(team,name));
 CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY,team INTEGER REFERENCES teams ON DELETE CASCADE,title TEXT,done INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY AUTOINCREMENT,author TEXT,title TEXT,at INTEGER,frame TEXT,content TEXT,kind TEXT,contest INTEGER);
 CREATE TABLE IF NOT EXISTS reactions(post INTEGER REFERENCES posts ON DELETE CASCADE,name TEXT,kind TEXT,PRIMARY KEY(post,name,kind));
 CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY AUTOINCREMENT,author TEXT,target TEXT,text TEXT,at INTEGER,post INTEGER REFERENCES posts ON DELETE CASCADE,team INTEGER REFERENCES teams ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS notices(id INTEGER PRIMARY KEY AUTOINCREMENT,author TEXT,target TEXT,text TEXT,at INTEGER,tab INTEGER,seen INTEGER DEFAULT 0);
 CREATE INDEX IF NOT EXISTS relay_expiry ON teams(expires);
 CREATE INDEX IF NOT EXISTS relay_membership ON crew(name,team);
 CREATE TRIGGER IF NOT EXISTS relay_notice_cap AFTER INSERT ON notices BEGIN
 DELETE FROM notices WHERE target=NEW.target AND id < (SELECT id FROM notices WHERE target=NEW.target ORDER BY id DESC LIMIT 1 OFFSET 199);
 END;
 CREATE INDEX IF NOT EXISTS relay_inbox ON notices(target,id);
 CREATE INDEX IF NOT EXISTS relay_channel ON messages(target,post,team,id);
 CREATE INDEX IF NOT EXISTS relay_comments ON messages(post,id);
 CREATE INDEX IF NOT EXISTS relay_author ON posts(author,at);
 CREATE INDEX IF NOT EXISTS relay_block ON links(b,kind);
 CREATE INDEX IF NOT EXISTS relay_dm ON messages(author,target,at);`);
	const run = (sql: string, ...args: SQLInputValue[]) => db.prepare(sql).run(...args);
	const one = (sql: string, ...args: SQLInputValue[]) => db.prepare(sql).get(...args);
	const all = (sql: string, ...args: SQLInputValue[]) => db.prepare(sql).all(...args);
	const linked = (a: string, b: string, k = 'friend') =>
		!!one('SELECT 1 FROM links WHERE a=? AND b=? AND kind=?', a, b, k);
	const blocked = (a: string, b: string) => linked(a, b, 'block') || linked(b, a, 'block');
	const friends = (a: string, b: string) => linked(a, b) && linked(b, a);
	const role = (id: number, name: string) =>
		one("SELECT role FROM crew WHERE team=? AND name=? AND role!='invite'", id, name)?.role;
	const teamOf = (kind: string, name: string) =>
		one(
			"SELECT t.id FROM teams t JOIN crew c ON c.team=t.id WHERE c.name=? AND c.role!='invite' AND t.kind=? AND t.expires>?",
			name,
			kind,
			Date.now()
		);
	const person = (name: string) => one('SELECT * FROM pilots WHERE name=?', name);
	function read(me: string, q: URLSearchParams) {
		const now = Date.now(),
			current = season(now),
			self = person(me),
			cut = now - 70000;
		const people = all(
			`SELECT p.name,p.frame,p.pulse>? online,
 EXISTS(SELECT 1 FROM links WHERE a=? AND b=p.name AND kind='friend') outgoing,
 EXISTS(SELECT 1 FROM links WHERE a=p.name AND b=? AND kind='friend') incoming,
 EXISTS(SELECT 1 FROM links WHERE a=? AND b=p.name AND kind='follow') following
 FROM pilots p WHERE p.name!=? AND NOT EXISTS(SELECT 1 FROM links WHERE kind='block' AND ((a=? AND b=p.name) OR (b=? AND a=p.name)))
 ORDER BY incoming DESC,outgoing DESC,online DESC,following DESC,p.name LIMIT 5000`,
			cut,
			me,
			me,
			me,
			me,
			me,
			me
		).map((p) => ({ ...p, name: p.name, friend: Number(p.incoming && p.outgoing) }));
		const visible = new Set([...people.map((p) => p.name), me]);
		const teams = all(
			`SELECT t.*,EXISTS(SELECT 1 FROM crew WHERE team=t.id AND name=? AND role='invite') invited FROM teams t WHERE expires>? ORDER BY EXISTS(SELECT 1 FROM crew WHERE team=t.id AND name=?) DESC,id DESC LIMIT 150`,
			me,
			now,
			me
		)
			.filter((t) => visible.has(t.owner) || role(Number(t.id), me))
			.map((t) => {
				const members = all("SELECT name,role FROM crew WHERE team=? AND role!='invite'", t.id);
				const member = members.some((m) => m.name === me);
				return {
					...t,
					id: t.id,
					members,
					tasks: member ? all('SELECT * FROM tasks WHERE team=? ORDER BY done,id DESC', t.id) : [],
					completed: one('SELECT count(*) n FROM tasks WHERE team=? AND done=1', t.id)?.n,
				};
			});
		const channel = q.get('dm') || '',
			group = Number(q.get('team'));
		const chat = !self
			? []
			: channel
				? visible.has(channel) && friends(me, channel)
					? all(
							'SELECT id,text,author,at FROM messages WHERE (author=? AND target=?) OR (author=? AND target=?) ORDER BY id DESC LIMIT 80',
							me,
							channel,
							channel,
							me
						)
					: []
				: group
					? teams.some((t) => t.id === group && t.members.some((m) => m.name === me))
						? all('SELECT id,text,author,at FROM messages WHERE team=? ORDER BY id DESC LIMIT 80', group)
						: []
					: all(
							"SELECT id,text,author,at FROM messages WHERE target='' AND post IS NULL AND team IS NULL ORDER BY id DESC LIMIT 80"
						);
		const kind = q.get('kind') === 'kit' ? 'kit' : 'look';
		const sort = q.get('sort');
		const offset = Math.min(5000, Math.max(0, Number(q.get('offset')) || 0));
		const list = all(
			`SELECT p.id,author,title,at,frame,contest,content,
 (SELECT count(*) FROM reactions WHERE post=p.id AND kind='like') likes,
 EXISTS(SELECT 1 FROM reactions WHERE post=p.id AND kind='like' AND name=?) liked,
 EXISTS(SELECT 1 FROM reactions WHERE post=p.id AND kind='save' AND name=?) saved
 FROM posts p WHERE kind=? AND (?='' OR frame=?) AND (?=0 OR contest=?)
 AND (?=0 OR EXISTS(SELECT 1 FROM reactions WHERE post=p.id AND name=? AND kind='save'))
 AND NOT EXISTS(SELECT 1 FROM links WHERE kind='block' AND ((a=? AND b=p.author) OR (b=? AND a=p.author)))
 ORDER BY ${sort === 'top' || sort === 'contest' ? 'likes DESC,' : ''} id DESC LIMIT 13 OFFSET ?`,
			me,
			me,
			kind,
			q.get('frame') || '',
			q.get('frame') || '',
			Number(sort === 'contest'),
			current,
			Number(sort === 'saved'),
			me,
			me,
			me,
			offset
		);
		const posts = list.slice(0, 12).map(({ content, ...p }) => ({
			...p,
			[kind]: JSON.parse(String(content)),
			comments: all('SELECT id,author,at,text FROM messages WHERE post=? ORDER BY id DESC LIMIT 30', p.id)
				.filter((m) => visible.has(m.author))
				.reverse(),
		}));
		const winner = all(
			"SELECT p.author,title,count(r.name) likes FROM posts p LEFT JOIN reactions r ON p.id=r.post AND r.kind='like' WHERE contest=? GROUP BY p.id HAVING count(r.name)>0 ORDER BY likes DESC,p.id",
			current - 1
		).find((p) => visible.has(p.author));
		return {
			me,
			joined: !!self,
			online: Number(self?.pulse) > cut,
			season: current,
			winner,
			people,
			teams,
			posts,
			more: list.length > 12,
			chat: chat.filter((m) => visible.has(m.author)).reverse(),
			blocked: all("SELECT b FROM links WHERE a=? AND kind='block'", me).map((l) => l.b),
			notes: all('SELECT * FROM notices WHERE target=? ORDER BY id DESC LIMIT 80', me).filter(
				(n) => visible.has(n.author) || n.author === ''
			),
		};
	}
	function act(me: string, b: any) {
		const now = Date.now(),
			current = season(now),
			op = b.action,
			id = Number(b.id) || 0;
		const notice = (target: string, text: string, tab: number, author = me) => {
			if ((target !== author && !blocked(target, author)) || author === '')
				run(
					'INSERT INTO notices(author,target,text,at,tab) VALUES(?,?,?,?,?)',
					author,
					target,
					text,
					now,
					tab
				);
		};
		const self = person(me);
		if (op === 'enter' || op === 'pulse') {
			if (op === 'pulse' && self && !self.pulse) return;
			check(op === 'enter' || self);
			const frame = pick(pilots, b.frame);
			run(
				'INSERT INTO pilots VALUES(?,?,?,?) ON CONFLICT(name) DO UPDATE SET pulse=excluded.pulse,frame=excluded.frame,season=excluded.season',
				me,
				frame,
				now,
				current
			);
			if (self?.season !== current) notice(me, 'Конкурс недели · ' + themes[current % themes.length], 3, '');
			return;
		}
		check(self, 'Сначала войди в Реле.');
		if (op === 'away') return run('UPDATE pilots SET pulse=0 WHERE name=?', me);
		if (op === 'seen') return run('UPDATE notices SET seen=1 WHERE target=? AND id<=?', me, id);
		const target = typeof b.target === 'string' ? b.target : '';
		if (target) {
			check(target !== me && person(target));
			if (op === 'block') {
				run(
					"DELETE FROM links WHERE ((a=? AND b=?) OR (a=? AND b=?)) AND kind!='block'",
					me,
					target,
					target,
					me
				);
				run("INSERT OR IGNORE INTO links VALUES(?,?,'block')", me, target);
				return;
			}
			if (op === 'unblock') return run("DELETE FROM links WHERE a=? AND b=? AND kind='block'", me, target);
			check(!blocked(me, target));
		}
		if (['friend', 'remove', 'follow'].includes(op)) {
			check(target);
			if (op === 'remove')
				return run(
					"DELETE FROM links WHERE kind='friend' AND ((a=? AND b=?) OR (a=? AND b=?))",
					me,
					target,
					target,
					me
				);
			if (op === 'follow' && linked(me, target, op))
				return run('DELETE FROM links WHERE a=? AND b=? AND kind=?', me, target, op);
			check(!linked(me, target, op));
			run('INSERT INTO links VALUES(?,?,?)', me, target, op);
			notice(
				target,
				op === 'follow'
					? 'Подписка на твои публикации'
					: friends(me, target)
						? 'Заявка в друзья принята'
						: 'Заявка в друзья',
				5
			);
			return;
		}
		if (op === 'message' || op === 'comment') {
			const text = str(b.text);
			check(
				Number(one('SELECT count(*) n FROM messages WHERE author=? AND at>?', me, now - 60000)?.n) < 25,
				'Слишком много сообщений за минуту.'
			);
			if (op === 'comment') {
				const post = one('SELECT author,title FROM posts WHERE id=?', id);
				check(post && !blocked(me, String(post.author)));
				run("INSERT INTO messages(author,target,text,at,post) VALUES(?,'',?,?,?)", me, text, now, id);
				notice(String(post.author), 'Комментарий · ' + post.title, postTitleTab(id));
				return;
			}
			if (target) {
				check(!id && friends(me, target), 'Личные сообщения доступны друзьям.');
				notice(target, 'Личное сообщение', 5);
			}
			if (id) check(role(id, me) && one('SELECT 1 FROM teams WHERE id=? AND expires>?', id, now));
			run(
				'INSERT INTO messages(author,target,text,at,team) VALUES(?,?,?,?,?)',
				me,
				target,
				text,
				now,
				id || null
			);
			return;
		}
		if (op === 'erase') {
			const m = one('SELECT author,post FROM messages WHERE id=?', id);
			check(
				m && (m.author === me || (m.post && one('SELECT 1 FROM posts WHERE id=? AND author=?', m.post, me)))
			);
			return run('DELETE FROM messages WHERE id=?', id);
		}
		if (op === 'post') {
			const title = str(b.title, 60),
				kind = pick(['kit', 'look'], b.kind);
			check(Number(one('SELECT count(*) n FROM posts WHERE author=?', me)?.n) < 100, 'Лимит 100 публикаций.');
			let data;
			if (kind === 'kit') {
				const frame = frames.find((f) => f.id === b.frame);
				const kit = frame && restoreKit(frame, b.content);
				check(kit, 'Проверь совместимость модов.');
				data = {
					aura: kit.aura,
					reactor: kit.reactor,
					parts: kit.parts.map(part),
					auraMod: kit.auraMod && part(kit.auraMod),
					exilus: kit.exilus && part(kit.exilus),
				};
			} else {
				data = readLook(b.content, pilots);
				check(data && data.frame === b.frame);
			}
			const contest = kind === 'look' && b.contest ? current : 0;
			if (contest)
				check(
					!one('SELECT 1 FROM posts WHERE contest=? AND author=?', current, me),
					'У тебя уже есть работа на этой неделе.'
				);
			run(
				'INSERT INTO posts(author,title,at,frame,content,kind,contest) VALUES(?,?,?,?,?,?,?)',
				me,
				title,
				now,
				b.frame,
				JSON.stringify(data),
				kind,
				contest
			);
			for (const p of all("SELECT a FROM links WHERE b=? AND kind='follow'", me))
				notice(String(p.a), 'Новая публикация · ' + title, kind === 'kit' ? 4 : 3);
			return;
		}
		function postTitleTab(post: number) {
			return one('SELECT kind FROM posts WHERE id=?', post)?.kind === 'look' ? 3 : 4;
		}
		if (['like', 'save', 'delete'].includes(op)) {
			const p = one('SELECT * FROM posts WHERE id=?', id);
			check(p && !blocked(me, String(p.author)));
			if (op === 'delete') {
				check(p.author === me);
				return run('DELETE FROM posts WHERE id=?', id);
			}
			if (op === 'like')
				check(p.author !== me && (!p.contest || p.contest === current), 'Голосование завершено.');
			if (run('DELETE FROM reactions WHERE post=? AND name=? AND kind=?', id, me, op).changes) return;
			run('INSERT INTO reactions VALUES(?,?,?)', id, me, op);
			if (op === 'like') notice(String(p.author), 'Нравится · ' + p.title, postTitleTab(id));
			return;
		}

		run('DELETE FROM teams WHERE expires<=?', now);
		if (op === 'create' || op === 'edit') {
			const kind = pick(['clan', 'squad'], b.kind),
				clan = kind === 'clan';
			const title = str(b.title, 40),
				description = b.description ? str(b.description, 240) : '';
			const args = [
				title,
				description,
				clan ? '' : pick(goals, b.goal),
				clan ? '' : pick(platforms, b.platform),
				clan ? '' : pick(languages, b.lang),
				ordinal(crests, b.crest ?? 0),
				ordinal(colors, b.color ?? 0),
			];
			if (clan)
				check(
					!one(
						"SELECT 1 FROM teams WHERE kind='clan' AND title=? COLLATE NOCASE AND id!=?",
						title,
						op === 'edit' ? id : 0
					),
					'Это имя уже занято.'
				);
			if (op === 'edit') {
				check(one('SELECT 1 FROM teams WHERE owner=? AND id=? AND kind=?', me, id, kind));
				return run(
					'UPDATE teams SET title=?,description=?,goal=?,platform=?,lang=?,crest=?,color=? WHERE id=?',
					...args,
					id
				);
			}
			check(!teamOf(kind, me), 'Сначала покинь текущую группу.');
			const team = run(
				'INSERT INTO teams(kind,owner,title,description,goal,platform,lang,crest,color,expires) VALUES(?,?,?,?,?,?,?,?,?,?)',
				kind,
				me,
				...args,
				clan ? Number.MAX_SAFE_INTEGER : now + 4 * 3600000
			);
			return run("INSERT INTO crew VALUES(?,?,'owner')", team.lastInsertRowid, me);
		}
		const team = one('SELECT * FROM teams WHERE id=?', id);
		check(team, 'Группа закрыта.');
		const clan = team.kind === 'clan',
			tab = clan ? 2 : 1,
			own = team.owner === me;
		const member = role(id, me),
			admin = own || member === 'officer';
		const alert = (to: string, text: string) => notice(to, text + ' · ' + team.title, tab);
		if (op === 'invite') {
			check(admin && target && !role(id, target) && !blocked(String(team.owner), target));
			check(run("INSERT OR IGNORE INTO crew VALUES(?,?,'invite')", id, target).changes, 'Уже приглашён.');
			alert(target, 'Приглашение');
			return;
		}
		if (op === 'decline') return run("DELETE FROM crew WHERE team=? AND name=? AND role='invite'", id, me);
		if (op === 'join') {
			check(!teamOf(String(team.kind), me), 'Ты уже состоишь в группе этого типа.');
			if (clan) check(one("SELECT 1 FROM crew WHERE team=? AND name=? AND role='invite'", id, me));
			const members = all("SELECT name FROM crew WHERE team=? AND role!='invite'", id);
			check(members.length < (clan ? 100 : 4), 'Нет мест.');
			check(members.every((m) => !blocked(String(m.name), me)));
			run("INSERT OR REPLACE INTO crew VALUES(?,?,'member')", id, me);
			alert(String(team.owner), 'Новый участник');
			return;
		}
		check(member);
		if (op === 'leave') {
			if (own) {
				for (const p of all('SELECT name FROM crew WHERE team=?', id))
					alert(String(p.name), 'Группа распущена');
				return run('DELETE FROM teams WHERE id=?', id);
			}
			return run('DELETE FROM crew WHERE team=? AND name=?', id, me);
		}
		if (op === 'kick') {
			check(target && admin && (role(id, target) === 'member' || (own && role(id, target) === 'officer')));
			alert(target, 'Исключение');
			return run('DELETE FROM crew WHERE team=? AND name=?', id, target);
		}
		if (op === 'promote') {
			check(clan && own && target && role(id, target));
			return run(
				"UPDATE crew SET role=CASE WHEN role='officer' THEN 'member' ELSE 'officer' END WHERE team=? AND name=?",
				id,
				target
			);
		}
		check(clan && admin);
		if (op === 'task') {
			check(Number(one('SELECT count(*) n FROM tasks WHERE team=?', id)?.n) < 200);
			run('INSERT INTO tasks(team,title) VALUES(?,?)', id, str(b.title, 100));
		} else {
			check(
				op === 'complete' &&
					run('UPDATE tasks SET done=1 WHERE id=? AND team=? AND done=0', Number(b.task), id).changes
			);
		}
		for (const p of all("SELECT name FROM crew WHERE team=? AND role!='invite'", id))
			alert(String(p.name), op === 'task' ? 'Новое задание' : 'Задание выполнено');
	}
	return {
		read,
		write(me: string, b: unknown) {
			db.exec('BEGIN IMMEDIATE');
			try {
				act(me, b);
				db.exec('COMMIT');
			} catch (e) {
				db.exec('ROLLBACK');
				throw e;
			}
		},
	};
}
