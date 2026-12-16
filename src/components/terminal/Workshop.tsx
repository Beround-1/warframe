import { useMemo, useState } from 'react';
import { Box, SlidersHorizontal, Search, Plus, Save, Trash2, BookOpen } from 'lucide-react';
import { type Model, num, date, itemUrl } from './model';
import { Head, Outside, Plat } from './Atoms';
import { loadouts, testedVersion } from '../../data/loadouts';
import {
	frames,
	library,
	starter,
	cost,
	auraBonus,
	kitCapacity,
	kitDrain,
	computeStats,
	fitSlots,
	fitRanks,
	validKit,
	restoreKit,
	fitsMod,
	family,
	unitAsk,
	type Frame,
	type Kit,
	type Part,
} from '../../utils/workbench';
import { recentBoard } from '../../utils/daily';
const img = (f: Frame) => 'https://cdn.warframestat.us/img/' + f.image;
const keyOf = (f: Frame) => 'tenno-kit-v1-' + f.id;
const buildFor = (f: Frame) => loadouts.find((x) => x.id === f.base.toLowerCase());
type StoredKit = Kit & { testedFor?: string };
function read(frame: Frame): StoredKit | undefined {
	try {
		const s = localStorage.getItem(keyOf(frame));
		if (!s) return;
		const k = JSON.parse(s);
		return restoreKit(frame, k) as StoredKit | undefined;
	} catch {}
}
function Editor({ frame, m }: { frame: Frame; m: Model }) {
	const guide = buildFor(frame);
	const initial = useMemo(() => {
		const saved = read(frame);
		if (saved) return saved;
		const base = starter(frame, guide?.mods ?? [], guide?.aura, guide?.exilus);
		return { ...base, testedFor: testedVersion };
	}, [frame, guide]);
	const [kit, change] = useState<StoredKit>(initial);
	const [q, query] = useState(''),
		[msg, tell] = useState('');
	const update = (delta: Partial<StoredKit>) => {
		tell('');
		change((k) => ({ ...k, ...delta }));
	};
	const edit = (i: number, p: Partial<Part>) =>
		update({ parts: kit.parts.map((x, j) => (i === j ? { ...x, ...p } : x)) });
	const auras = useMemo(
		() => library.filter((x) => x.kind === 'aura').sort((a, b) => a.ru.localeCompare(b.ru)),
		[]
	);
	const exilusPool = useMemo(
		() =>
			library
				.filter(
					(x) =>
						x.kind === 'exilus' &&
						fitsMod(frame, x) &&
						!kit.parts.some((p) => family(x.name) === family(p.name))
				)
				.sort((a, b) => a.ru.localeCompare(b.ru)),
		[frame, kit.parts]
	);
	const matches = useMemo(() => {
		const search = q.toLowerCase().trim();
		return library
			.filter(
				(x) =>
					x.kind !== 'aura' &&
					fitsMod(frame, x) &&
					(!kit.exilus || family(x.name) !== family(kit.exilus.name)) &&
					!kit.parts.some((p) => family(x.name) === family(p.name)) &&
					(x.name + ' ' + x.ru).toLowerCase().includes(search)
			)
			.sort((a, b) => Number(!a.frame) - Number(!b.frame) || a.ru.localeCompare(b.ru));
	}, [q, kit, frame]);
	const pricedSlot = (p: Part, i: number) => {
		const mod = library.find((y) => y.name === p.name)!;
		const slug = m.lookup(p.name),
			price =
				slug && m.catalog?.items[slug]?.rank === 0 && recentBoard(m.board, m.now)
					? unitAsk(slug, m.board, m.catalog)
					: undefined;
		return { p, i, mod, slug, price, drain: cost(mod, p) };
	};
	const choices = kit.parts.map(pricedSlot);
	const priced = [
		...choices,
		...[kit.auraMod, kit.exilus].flatMap((p) => (p ? [pricedSlot(p, -1)] : [])),
	];
	const auraModDef = kit.auraMod ? library.find((y) => y.name === kit.auraMod!.name) : undefined;
	const exilusModDef = kit.exilus ? library.find((y) => y.name === kit.exilus!.name) : undefined;
	const drain = kitDrain(kit),
		cap = kitCapacity(kit);
	const stats = useMemo(() => computeStats(frame, kit), [frame, kit]);
	const latestPatch = m.feed.notes?.data[0]?.version;
	const needsPatchCheck = latestPatch && (kit.testedFor ?? testedVersion) !== latestPatch;
	const known = priced.filter((x) => x.price);
	const setMods = (parts: string[], auraName?: string, exilusName?: string) => {
		const k = starter(frame, parts, auraName, exilusName);
		update({
			...k,
			auraMod: k.auraMod,
			exilus: k.exilus,
			reactor: kit.reactor,
			testedFor: testedVersion,
		});
	};
	return (
		<section className="panel builder">
			<Head icon={<SlidersHorizontal />} label="Сборка" count={kit.parts.length + '/8'}>
				<button
					className="textLink"
					onClick={() => {
						try {
							if (!validKit(frame, kit)) throw Error();
							localStorage.setItem(keyOf(frame), JSON.stringify(kit));
							tell('Сборка сохранена · ' + frame.ru);
						} catch {
							tell('Не удалось сохранить сборку. Проверь настройки браузера.');
						}
					}}
				>
					<Save size={16} />
					Сохранить
				</button>
			</Head>
			{needsPatchCheck && (
				<div className="warning">
					Вышел патч {latestPatch} (сборка проверялась для {kit.testedFor ?? testedVersion}).{' '}
					<button className="textLink" onClick={() => update({ testedFor: latestPatch })}>
						Отметить как проверенную
					</button>
				</div>
			)}
			<div className="stockInline">
				<label>
					<input
						type="checkbox"
						checked={kit.reactor}
						onChange={(e) => update({ reactor: e.target.checked })}
					/>{' '}
					Реактор
				</label>
				{!kit.auraMod && (
					<label>
						От ауры{' '}
						<select
							aria-label="Бонус ауры"
							value={kit.aura}
							onChange={(e) => update({ aura: +e.target.value })}
						>
							{Array.from({ length: 31 }, (_, i) => (
								<option key={i} value={i}>
									+{i}
								</option>
							))}
						</select>
					</label>
				)}
			</div>
			<div className="modSlots">
				<div className="modSlot">
					<div className="between">
						<b>Аура {auraModDef ? '· ' + auraModDef.ru : ''}</b>
						{kit.auraMod && (
							<button
								className="iconBtn"
								aria-label="Убрать ауру"
								onClick={() => update({ auraMod: undefined })}
							>
								<Trash2 size={15} />
							</button>
						)}
					</div>
					<select
						aria-label="Мод ауры"
						value={kit.auraMod?.name ?? ''}
						onChange={(e) => {
							const mod = auras.find((x) => x.name === e.target.value);
							if (!mod) {
								update({ auraMod: undefined });
								return;
							}
							const slot: Part['slot'] = !frame.auraPolarity
								? 'none'
								: mod.polarity === frame.auraPolarity
									? 'match'
									: 'other';
							update({ auraMod: { name: mod.name, rank: mod.max, slot } });
						}}
					>
						<option value="">Без мода ауры (ручной бонус)</option>
						{auras.map((x) => (
							<option key={x.name} value={x.name}>
								{x.ru} ({x.polarity || 'нет'})
							</option>
						))}
					</select>
					{kit.auraMod && auraModDef && (
						<div className="slotTools">
							<select
								value={kit.auraMod.rank}
								aria-label="Ранг ауры"
								onChange={(e) => update({ auraMod: { ...kit.auraMod!, rank: +e.target.value } })}
							>
								{Array.from({ length: auraModDef.max + 1 }, (_, n) => (
									<option key={n} value={n}>
										R{n}
									</option>
								))}
							</select>
							<select
								value={kit.auraMod.slot}
								aria-label="Полярность ауры"
								onChange={(e) =>
									update({
										auraMod: { ...kit.auraMod!, slot: e.target.value as Part['slot'] },
									})
								}
							>
								<option value="none">Без знака</option>
								<option value="match">Совпадает</option>
								<option value="other">Другая</option>
							</select>
							<b title="Прибавка вместимости">+{auraBonus(auraModDef, kit.auraMod)}</b>
						</div>
					)}
				</div>
				<div className="modSlot">
					<div className="between">
						<b>Эксилус {exilusModDef ? '· ' + exilusModDef.ru : ''}</b>
						{kit.exilus && (
							<button
								className="iconBtn"
								aria-label="Убрать Эксилус"
								onClick={() => update({ exilus: undefined })}
							>
								<Trash2 size={15} />
							</button>
						)}
					</div>
					<select
						aria-label="Мод Эксилуса"
						value={kit.exilus?.name ?? ''}
						onChange={(e) => {
							const mod = exilusPool.find((x) => x.name === e.target.value);
							update({
								exilus: mod ? { name: mod.name, rank: mod.max, slot: 'none' } : undefined,
							});
						}}
					>
						<option value="">Без Эксилус-мода</option>
						{exilusPool.map((x) => (
							<option key={x.name} value={x.name}>
								{x.ru} ({x.polarity || 'нет'})
							</option>
						))}
					</select>
					{kit.exilus && exilusModDef && (
						<div className="slotTools">
							<select
								value={kit.exilus.rank}
								aria-label="Ранг Эксилуса"
								onChange={(e) => update({ exilus: { ...kit.exilus!, rank: +e.target.value } })}
							>
								{Array.from({ length: exilusModDef.max + 1 }, (_, n) => (
									<option key={n} value={n}>
										R{n}
									</option>
								))}
							</select>
							<select
								value={kit.exilus.slot}
								aria-label="Полярность Эксилуса"
								onChange={(e) =>
									update({
										exilus: { ...kit.exilus!, slot: e.target.value as Part['slot'] },
									})
								}
							>
								<option value="none">Без знака</option>
								<option value="match">Совпадает</option>
								<option value="other">Другая</option>
							</select>
							<b title="Расход вместимости">{cost(exilusModDef, kit.exilus)}</b>
						</div>
					)}
				</div>
			</div>
			<div className="between">
				<b>Вместимость · ранг 30</b>
				<b className={drain > cap ? 'spent' : 'good'}>
					{drain} / {cap}
				</b>
			</div>
			<progress
				aria-label="Использовано единиц вместимости"
				className={'goalProgress ' + (drain > cap ? 'full' : '')}
				value={Math.min(drain, cap)}
				max={cap}
			/>
			<div className="offerHint">
				<b>
					Итоговые характеристики · ранг 30
					{stats.umbraCount >= 2 ? ` · Набор Умбра (${stats.umbraCount}/3)` : ''}
				</b>
				<p>
					Здоровье {num(stats.health, 0)} · Щиты {num(stats.shield, 0)} · Броня {num(stats.armor, 0)} ·
					Энергия {num(stats.energy, 0)} · Бег {stats.sprint} · EHP ≈ {num(stats.ehp, 0)}
				</p>
				<p>
					Сила {stats.strength}% · Длительность {stats.duration}% · Энергоэфф. {stats.efficiency}%
					{stats.efficiencyRaw > 175 ? ` (без лимита ${stats.efficiencyRaw}%)` : ''} · Радиус{' '}
					{stats.range}%
				</p>
			</div>
			{drain > cap && (
				<div className="warning">
					Не хватает {drain - cap} ед.{' '}
					<button
						className="textLink"
						onClick={() => {
							const reduced = fitRanks(kit);
							if (!reduced) {
								tell('Даже на нулевом ранге места мало. Проверь реактор, полярности и ауру.');
								return;
							}
							const changed = reduced.parts.flatMap((p, i) =>
								p.rank !== kit.parts[i].rank ? [p.name + ' R' + p.rank] : []
							);
							update(reduced);
							tell(
								'Вариант с меньшими рангами · ' +
									changed.join(', ') +
									'. Для игры потребуются моды указанных рангов.'
							);
						}}
					>
						Подобрать ранги под {cap} ед.
					</button>
				</div>
			)}
			<div className="chips">
				<button onClick={() => update(fitSlots(kit, frame))}>Родные полярности</button>
				{guide && (
					<button onClick={() => setMods(guide.mods, guide.aura, guide.exilus)}>Из гайда</button>
				)}
				<button
					onClick={() => {
						const saved = read(frame);
						if (saved) update(saved);
						else tell('Для этого фрейма пока нет сохранения.');
					}}
				>
					Загрузить
				</button>
			</div>
			{msg && (
				<p role="status" className="help">
					{msg}
				</p>
			)}
			<div className="modSlots">
				{choices.map(({ i, p, slug, price, mod, drain }) => (
					<div className="modSlot" key={p.name}>
						<div className="between">
							{slug ? (
								<a href={itemUrl(slug)} title="Цены и объявления">
									{mod.ru}
								</a>
							) : (
								<b>{mod.ru}</b>
							)}
							<button
								className="iconBtn"
								aria-label={'Убрать ' + p.name}
								onClick={() => update({ parts: kit.parts.filter((_, j) => i !== j) })}
							>
								<Trash2 size={15} />
							</button>
						</div>
						<small>
							{p.name} · {mod.polarity || 'без знака'}
							{mod.kind === 'exilus' ? ' · Эксилус' : ''}
						</small>
						<div className="slotTools">
							<select
								value={p.rank}
								aria-label={'Ранг ' + p.name}
								onChange={(e) => edit(i, { rank: +e.target.value })}
							>
								{Array.from({ length: mod.max + 1 }, (_, n) => (
									<option key={n} value={n}>
										R{n}
									</option>
								))}
							</select>
							<select
								value={p.slot}
								aria-label={'Ячейка ' + p.name}
								onChange={(e) => edit(i, { slot: e.target.value as Part['slot'] })}
							>
								<option value="none">Без знака</option>
								<option value="match">Совпадает</option>
								<option value="other">Другая</option>
							</select>
							<b title="Расход вместимости">{drain}</b>
						</div>
						{price && <small>Ранг 0 · от {num(price)} пл.</small>}
					</div>
				))}
			</div>
			{kit.parts.length < 8 ? (
				<>
					<label className="search">
						<Search size={17} />
						<input
							value={q}
							onChange={(e) => query(e.target.value)}
							type="search"
							aria-label="Найти мод"
							placeholder="Добавить мод по названию"
						/>
					</label>
					<div className="scrollList modList">
						{matches.map((x) => (
							<button
								key={x.name}
								onClick={() => {
									update({ parts: [...kit.parts, { name: x.name, slot: 'none', rank: x.max }] });
									query('');
								}}
							>
								<Plus size={15} />
								<span className="vertical">
									<b>{x.ru}</b>
									<small>
										{x.name} · {x.frame || (x.kind === 'exilus' ? 'Эксилус' : 'Общий')}
									</small>
								</span>
								<span>R{x.max}</span>
							</button>
						))}
						{!matches.length && <p className="empty">Нет подходящих модов по этому запросу.</p>}
					</div>
				</>
			) : (
				<p className="help">Все 8 ячеек заняты. Убери один мод, чтобы добавить другой.</p>
			)}
			{known.length > 0 && m.board && (
				<div className="offerHint">
					<b>
						{known.length < priced.length ? 'От ' : ''}
						{num(known.reduce((s, x) => s + x.price!, 0))} <Plat /> · {known.length} из {priced.length}{' '}
						модов
					</b>
					<p>
						Дневные предложения за нулевой ранг, {date(m.board.dates.at(-1)!, true)}. Эндо и кредиты на
						улучшение в сумму не входят.
					</p>
					{known.length < priced.length && (
						<p>
							Без цены ·{' '}
							{priced
								.filter((x) => !x.price)
								.map((x) => x.mod.ru)
								.join(', ')}
						</p>
					)}
				</div>
			)}
			<details>
				<summary>Как считаются вместимость и характеристики</summary>
				<p className="help">
					Аура даёт двойную прибавку при совпадении полярности и 80% с округлением вниз при несовпадении.
					Эксилус и 8 основных ячеек расходуют вместимость (половина с округлением вверх при совпадении,
					+25% с округлением при несовпадении). Несовместимые варианты одной семьи (например, Усиление /
					Умбра / Архонт / Точное) и дубликаты между Эксилусом и основой блокируются. Характеристики
					считаются от базы 30-го ранга с учётом набора Умбра и лимита энергоэффективности 175%.
				</p>
				<Outside url="https://www.warframe.com/en/news/mods-guide">Правила Digital Extremes</Outside>
			</details>
		</section>
	);
}
function Profile({ frame: f, m }: { frame: Frame; m: Model }) {
	const guide = buildFor(f),
		variants = frames.filter((x) => x.base === f.base);
	const prices = m.catalog?.items[f.id + '_set'];
	const named = m.feed.notes?.data.filter((n) => n.topics.includes(f.ru.replace(' Прайм', '')));
	return (
		<div className="stack profile">
			<section className="characterPanel">
				<img
					width="256"
					height="256"
					alt={f.ru}
					src={img(f)}
					referrerPolicy="no-referrer"
					onError={(e) => (e.currentTarget.hidden = true)}
				/>
				<div>
					<small>{f.name.toUpperCase()}</small>
					<h2>{f.ru}</h2>
					<dl>
						{[
							['Здоровье', f.health],
							['Щиты', f.shield],
							['Броня', f.armor],
							['Энергия', f.energy],
						].map(([n, v]) => (
							<div key={n}>
								<dt>{n}</dt>
								<dd>{v}</dd>
							</div>
						))}
					</dl>
				</div>
			</section>
			<section className="panel">
				<Head icon={<Box />} label="Способности" />
				<div className="abilityLine">
					{f.abilities.map((a, i) => (
						<span key={i}>
							<kbd>{i + 1}</kbd>
							{a}
						</span>
					))}
				</div>
				{variants.length > 1 && (
					<div className="chips">
						{variants.map((x) => (
							<button
								key={x.id}
								aria-pressed={x.id === f.id}
								onClick={() => {
									location.hash = 'builds/frames/' + x.id;
								}}
							>
								{x.ru}
							</button>
						))}
					</div>
				)}
				<p className="help">
					Базовые характеристики из справочника WFCD. Сохранённые моды не меняют цифры в досье.
				</p>
				{guide && (
					<a className="frameLink" href={'#builds/' + guide.id}>
						<BookOpen size={17} /> {guide.task}
					</a>
				)}
				{guide && (
					<a className="frameLink" href={'#builds/pilots/' + guide.id}>
						<Box size={17} /> Открыть 3D-пилота
					</a>
				)}
				{prices && (
					<a href={itemUrl(prices.slug!)} className="frameLink">
						<Plat /> Цены комплекта
					</a>
				)}
				{named?.map((n) => (
					<div key={n.version}>
						<Outside url={n.url}>Упоминание в патче {n.version}</Outside>
					</div>
				))}
				<div className="stockInline">
					<Outside url={f.wiki}>Warframe Wiki</Outside>
					<Outside url="https://github.com/WFCD/warframe-items">WFCD</Outside>
				</div>
			</section>
		</div>
	);
}
export function Workshop({ m }: { m: Model }) {
	const [q, change] = useState('');
	const [tier, filter] = useState(0);
	const frame = frames.find((f) => f.id === m.key);
	const shown = frames.filter(
		(f) =>
			(tier === 0 || (tier === 1 && !f.prime) || (tier === 2 && f.prime)) &&
			[f.name, f.ru, ...f.abilities].join(' ').toLowerCase().includes(q.trim().toLowerCase())
	);
	if (frame)
		return (
			<>
				<div className="priceBasis">
					<a className="textLink" href="#builds/frames">
						Все фреймы · {frames.length}
					</a>
					<select
						aria-label="Сменить фрейм"
						value={frame.id}
						onChange={(e) => {
							location.hash = 'builds/frames/' + e.target.value;
						}}
					>
						{frames.map((f) => (
							<option key={f.id} value={f.id}>
								{f.ru}
							</option>
						))}
					</select>
				</div>
				<div className="columns kitPage" key={frame.id}>
					<Profile frame={frame} m={m} />
					<Editor frame={frame} m={m} />
				</div>
			</>
		);
	return (
		<>
			<div className="reportTools">
				<label className="search">
					<Search size={17} />
					<input
						type="search"
						placeholder="Название или способность"
						aria-label="Поиск по фреймам"
						value={q}
						onChange={(e) => change(e.target.value)}
					/>
				</label>
				<div className="chips">
					{['Все', 'Без Прайм', 'Прайм'].map((v, i) => (
						<button key={i} aria-pressed={tier === i} onClick={() => filter(i)}>
							{v}
						</button>
					))}
				</div>
				<b>
					{shown.length} из {frames.length}
				</b>
			</div>
			<div className="collection">
				{shown.map((f) => (
					<a key={f.id} href={'#builds/frames/' + f.id}>
						<img
							src={img(f)}
							loading="lazy"
							referrerPolicy="no-referrer"
							alt=""
							width="164"
							height="145"
							onError={(e) => (e.currentTarget.hidden = true)}
						/>
						<span>
							<b>{f.ru}</b>
							<small>{f.name}</small>
						</span>
						{f.prime && <i aria-hidden />}
					</a>
				))}
			</div>
			{!shown.length && <p className="empty">Нет совпадений. Измени запрос или фильтр.</p>}
			<p className="help">
				Изображения © Digital Extremes ·{' '}
				<Outside url="https://github.com/WFCD/warframe-items">Справочник WFCD</Outside>
			</p>
		</>
	);
}
