import { useEffect, useState } from 'react';
import { CloudUpload, CloudDownload, Copy, Globe, Lock } from 'lucide-react';
import { request, snapshot, restore, type User } from '../utils/tennoCloud';
import { profileKey, type Save, type Card } from '../utils/profile';
import { packLook } from '../utils/studio';
export function Gallery({ card }: { card: Card }) {
	return (
		<div className="tiles">
			{card.kits.map((k) => (
				<article key={k.name}>
					<small>СБОРКА</small>
					<h3>{k.name}</h3>
					{k.mods.join(' / ') || 'Без модов'}
				</article>
			))}
			{card.looks.map((l, i) => (
				<a className="look" href={'/studio/' + packLook(l.look)} key={i}>
					<small>FASHION FRAME ↗</small>
					<h3>{l.title}</h3>
					{Object.values(l.look.colors)
						.slice(0, 5)
						.map((c, i) => (
							<i key={i} style={{ background: String(c) }} />
						))}
				</a>
			))}
		</div>
	);
}
export function TennoCloud({ card, store }: { card: Card; store: () => boolean }) {
	const [user, set] = useState<User | null>(null),
		[busy, wait] = useState(true),
		[message, say] = useState(''),
		[handle, name] = useState(''),
		[code, key] = useState(''),
		[issued, issue] = useState(''),
		[pending, review] = useState<Save | null>(null);
	const [kits, selectKit] = useState<number[]>([]),
		[looks, selectLook] = useState<number[]>([]),
		[badges, show] = useState(false);
	async function run(work: () => Promise<void>) {
		wait(true);
		say('');
		try {
			await work();
		} catch (e) {
			say(e instanceof Error ? e.message : 'Сервис недоступен.');
		} finally {
			wait(false);
		}
	}
	useEffect(() => {
		run(async () => set(await request('me')));
	}, []);
	function auth(op: string) {
		run(async () => {
			const result = await request(op, { handle: handle.trim(), code: code.trim() });
			issue(result.code || '');
			key('');
			set(await request('me'));
		});
	}
	const meta = { handle: user?.handle, revision: user?.revision };
	const url = location.origin + '/profile/' + user?.handle;
	function publish(open: boolean) {
		run(async () => {
			const view = open
				? {
						...card,
						kits: kits.map((i) => card.kits[i]),
						looks: looks.map((i) => card.looks[i]),
						badges: badges ? card.badges : [card.title],
					}
				: null;
			set(await request('publish', { ...meta, card: view }));
			say(open ? 'Витрина опубликована.' : 'Витрина закрыта.');
		});
	}
	function download() {
		const a = document.createElement('a');
		a.href = URL.createObjectURL(new Blob([JSON.stringify(snapshot())], { type: 'application/json' }));
		a.download = 'tenno-' + Date.now() + '.json';
		a.click();
		setTimeout(() => URL.revokeObjectURL(a.href), 5000);
	}
	const toggle = (arr: number[], i: number) => (arr.includes(i) ? arr.filter((n) => n !== i) : [...arr, i]);
	return (
		<fieldset disabled={busy} className="cloud">
			{issued && (
				<article>
					<h3>Сохрани личный код входа</h3>
					<p>Он появится только один раз. Без него восстановить доступ нельзя.</p>
					<code>{issued}</code>
					<div className="row">
						<button
							onClick={() =>
								run(async () => {
									await navigator.clipboard.writeText(issued);
									say('Код скопирован.');
								})
							}
						>
							<Copy />
							Копировать
						</button>
						<button onClick={() => issue('')}>Я сохранил</button>
					</div>
				</article>
			)}
			<div className="notice" role="status">
				{busy ? 'Связь с облаком…' : message}
			</div>
			{!user ? (
				<article>
					<h2>Облако Тэнно</h2>
					<p>
						Создай отдельный профиль Tenno OS и сохрани выданный код. Для входа на другом устройстве нужны
						логин и код. Подключение к игре не требуется.
					</p>
					<div className="row">
						<label>
							Логин
							<input
								autoComplete="username"
								placeholder="Beround"
								maxLength={24}
								value={handle}
								onChange={(e) => name(e.target.value)}
							/>
						</label>
						<button className="primary" onClick={() => auth('register')}>
							Создать профиль
						</button>
					</div>
					<div className="row">
						<label>
							Код для повторного входа
							<input
								type="password"
								autoComplete="current-password"
								value={code}
								onChange={(e) => key(e.target.value)}
							/>
						</label>
						<button onClick={() => auth('login')}>Войти</button>
					</div>
				</article>
			) : (
				<>
					<article>
						<small>ОБЛАКО · @{user.handle}</small>
						<h2>{user.updated ? new Date(user.updated).toLocaleString('ru') : 'Сохранений пока нет'}</h2>
						<p>
							Копия вручную переносит профиль, Орбитер, коллекцию, билды с модами, образы, избранное, задачи,
							настройки, журналы и память VEX. Переписка VEX остаётся во вкладке. Вход сам по себе не меняет
							данные на устройстве.
						</p>
						<div className="row">
							<button
								className="primary"
								disabled={!!pending}
								onClick={() =>
									run(async () => {
										if (user.updated && !confirm('Заменить облачную копию данными этого устройства?')) return;
										if (!store()) throw Error('Не удалось записать профиль.');
										set(await request('save', { ...meta, save: snapshot() }));
										say('Сохранено в облаке.');
									})
								}
							>
								<CloudUpload />В облако
							</button>
							<button
								disabled={!user.updated}
								onClick={() =>
									run(async () => {
										const { save, ...u } = await request('load', meta);
										set(u);
										review(save);
									})
								}
							>
								<CloudDownload />
								Из облака
							</button>
							<button
								onClick={() =>
									run(async () => {
										await request('logout', {});
										set(null);
										review(null);
										issue('');
										say('Сеанс завершён. Локальные данные остались на устройстве.');
									})
								}
							>
								Выйти
							</button>
						</div>
						{pending && (
							<section>
								<h3>Заменить локальные данные?</h3>
								<p>
									Профиль «{String(JSON.parse(pending[profileKey])?.name || 'Тэнно')}» ·{' '}
									{Object.keys(pending).length} записей. Скачай текущую копию перед заменой. Закрой другие
									вкладки сайта.
								</p>
								<div className="row">
									<button onClick={download}>Скачать текущую копию</button>
									<button
										onClick={() =>
											run(async () => {
												restore(pending);
												location.reload();
											})
										}
									>
										Заменить на устройстве
									</button>
									<button onClick={() => review(null)}>Отмена</button>
								</div>
							</section>
						)}
					</article>
					<article>
						<small>{user.published ? 'ВИДНО ВСЕМ' : 'ТОЛЬКО МНЕ'}</small>
						<h2>Публичная витрина</h2>
						{!!user.published && (
							<div className="row">
								<a target="_blank" rel="noreferrer" href={url}>
									{url} ↗
								</a>
								<button onClick={() => publish(false)}>
									<Lock />
									Закрыть профиль
								</button>
							</div>
						)}
						<p>
							Всем будут видны логин, карточка Тэнно с титулом, любимый варфрейм и отмеченные ниже элементы.
							Каждая публикация целиком заменяет предыдущую витрину.
						</p>
						<label>
							<input type="checkbox" checked={badges} onChange={(e) => show(e.target.checked)} /> Достижения
						</label>
						<div className="tiles">
							{card.kits.map((k, i) => (
								<label key={k.name}>
									<input
										type="checkbox"
										checked={kits.includes(i)}
										disabled={kits.length >= 6 && !kits.includes(i)}
										onChange={() => selectKit(toggle(kits, i))}
									/>{' '}
									Билд · {k.name}
								</label>
							))}
							{card.looks.map((l, i) => (
								<label key={i}>
									<input
										type="checkbox"
										checked={looks.includes(i)}
										disabled={looks.length >= 6 && !looks.includes(i)}
										onChange={() => selectLook(toggle(looks, i))}
									/>{' '}
									Образ {i + 1} · {l.title}
								</label>
							))}
						</div>
						<button onClick={() => publish(true)}>
							<Globe />
							{user.published ? 'Обновить витрину' : 'Опубликовать'}
						</button>
					</article>
				</>
			)}
			<details>
				<summary>Локальная копия JSON</summary>
				<div className="row">
					<button
						onClick={() => {
							if (store()) download();
						}}
					>
						Скачать
					</button>
					<label>
						Восстановить из файла
						<input
							type="file"
							accept=".json"
							onChange={(e) => {
								const file = e.target.files?.[0];
								if (file && confirm('Заменить данные этого устройства из личного файла?'))
									run(async () => {
										restore(JSON.parse(await file.text()));
										location.reload();
									});
							}}
						/>
					</label>
				</div>
			</details>
		</fieldset>
	);
}
