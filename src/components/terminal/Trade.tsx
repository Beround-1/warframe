import { useState, useMemo } from 'react';
import { Plus, Bell, Check, CircleDollarSign } from 'lucide-react';
import { type Model, num, itemUrl } from './model';
import { integer, type Deal, type Limit } from '../../utils/desk';
import { Head, RowLink } from './Atoms';
function Finder({
	m,
	slug,
	set,
	custom = false,
}: {
	m: Model;
	slug: string;
	set: (s: string, v: string) => void;
	custom?: boolean;
}) {
	const [q, query] = useState('');
	const [open, show] = useState(false);
	const item = m.catalog?.items[slug];
	const text = item ? item.ru + (item.rank != null ? ' · R' + item.rank : '') : q;
	const matches = useMemo(() => {
		const k = q.toLowerCase().trim();
		return k
			? Object.values(m.catalog?.items ?? {})
					.filter((i) => i.slug && (i.name + ' ' + i.ru).toLowerCase().includes(k))
					.slice(0, 6)
			: [];
	}, [m.catalog, q]);
	return (
		<div className="lookup">
			<label className="field">
				<span>Предмет</span>
				<input
					placeholder="Название предмета"
					maxLength={150}
					required
					value={text}
					onKeyDown={(e) => {
						if (e.key === 'Escape') show(false);
					}}
					onChange={(e) => {
						show(true);
						query(e.target.value);
						set('', e.target.value);
					}}
				/>
			</label>
			{open && q.length > 0 && (
				<div className="suggestions">
					{matches.map((i) => (
						<button
							type="button"
							key={i.slug}
							onClick={() => {
								set(i.slug!, i.ru);
								query('');
								show(false);
							}}
						>
							{i.ru}
							{i.rank != null ? ' · R' + i.rank : ''}
							<small>{i.name}</small>
						</button>
					))}
					{custom ? (
						<button type="button" onClick={() => show(false)}>
							Записать своё название
						</button>
					) : (
						!matches.length && <p className="help">Нужен предмет из каталога.</p>
					)}
				</div>
			)}
		</div>
	);
}
const stamp = (now: number) =>
	new Date(now - new Date(now).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
export function TradeForm({ m }: { m: Model }) {
	const [side, choose] = useState<Deal['side']>('sell'),
		[slug, change] = useState(m.catalog?.items[m.key]?.slug ?? ''),
		[name, rename] = useState('');
	const [units, count] = useState('1'),
		[price, setPrice] = useState(''),
		[date, day] = useState(''),
		[saved, done] = useState(''),
		[seq, bump] = useState(0);
	const item = m.catalog?.items[slug];
	const label = item ? item.ru + (item.rank != null ? ' · R' + item.rank : '') : name.trim();
	const amount = +units * +price;
	return (
		<section className="panel">
			<Head icon={<CircleDollarSign />} label="Записать обмен" />
			<div className="segments">
				<button aria-pressed={side === 'sell'} onClick={() => choose('sell')}>
					Продал
				</button>
				<button aria-pressed={side === 'buy'} onClick={() => choose('buy')}>
					Купил
				</button>
			</div>
			<form
				className="deskForm"
				onSubmit={(e) => {
					e.preventDefault();
					const at = date ? new Date(date).getTime() : Date.now();
					if (
						!label ||
						!integer(+price) ||
						!integer(+units, 1, 9999) ||
						!Number.isFinite(at) ||
						at > Date.now()
					) {
						done('Проверь название, время и цену.');
						return;
					}
					const data: Deal = {
						id: crypto.randomUUID(),
						at,
						units: +units,
						price: +price,
						side,
						slug: slug || undefined,
						name: label,
					};
					if (m.save({ deals: [data, ...m.person.deals] })) {
						done((side === 'sell' ? 'Продажа' : 'Покупка') + ' сохранена · ' + num(amount) + ' пл.');
						setPrice('');
						count('1');
						change('');
						rename('');
						day('');
						bump(seq + 1);
					}
				}}
			>
				<Finder
					key={seq}
					m={m}
					slug={slug}
					set={(s, n) => {
						change(s);
						rename(n);
						done('');
					}}
					custom
				/>
				<div className="deskFields">
					<label className="field">
						<span>Количество</span>
						<input
							type="number"
							required
							inputMode="numeric"
							min="1"
							max="9999"
							value={units}
							onChange={(e) => count(e.target.value)}
						/>
					</label>
					<label className="field">
						<span>За единицу, пл.</span>
						<input
							type="number"
							required
							inputMode="numeric"
							min="1"
							max="1000000"
							placeholder="0"
							value={price}
							onChange={(e) => {
								setPrice(e.target.value);
								done('');
							}}
						/>
					</label>
				</div>
				<label className="field">
					<span>Когда · местное время</span>
					<input
						type="datetime-local"
						value={date || stamp(m.now || Date.now())}
						max={stamp(m.now || Date.now())}
						onChange={(e) => day(e.target.value)}
					/>
				</label>
				<button type="submit" className="primary">
					<Plus size={17} />
					Записать {amount > 0 ? (side === 'sell' ? '+' : '−') + num(amount) + ' пл.' : ''}
				</button>
				{saved && (
					<p role="status" className="help">
						{saved}
					</p>
				)}
			</form>
			<p className="help">Это личная запись. Сайт не совершает обмены и не размещает объявления.</p>
		</section>
	);
}
export function LimitForm({ m }: { m: Model }) {
	const [direction, choose] = useState<Limit['direction']>('buy');
	const [slug, change] = useState(m.catalog?.items[m.key]?.slug ?? '');
	const [price, setPrice] = useState('');
	const [saved, done] = useState(false);
	const existing = m.person.limits.find((l) => l.slug === slug && l.direction === direction);
	return (
		<section className="panel">
			<Head icon={<Bell />} label="Цена для обмена" />
			<div className="segments">
				<button
					aria-pressed={direction === 'buy'}
					onClick={() => {
						choose('buy');
						done(false);
					}}
				>
					Хочу купить
				</button>
				<button
					aria-pressed={direction === 'sell'}
					onClick={() => {
						choose('sell');
						done(false);
					}}
				>
					Хочу продать
				</button>
			</div>
			<form
				className="deskForm"
				onSubmit={(e) => {
					e.preventDefault();
					if (!slug || !integer(+price)) return;
					done(
						m.save({
							limits: [
								{ slug, direction, price: +price },
								...m.person.limits.filter((l) => l !== existing),
							],
						})
					);
				}}
			>
				<Finder
					m={m}
					slug={slug}
					set={(s) => {
						change(s);
						done(false);
					}}
				/>
				<label className="field">
					<span>{direction === 'buy' ? 'Продают не дороже, пл.' : 'Покупают не дешевле, пл.'}</span>
					<input
						type="number"
						required
						inputMode="numeric"
						placeholder={existing ? String(existing.price) : 'Цена за единицу'}
						min="1"
						max="1000000"
						value={price}
						onChange={(e) => {
							setPrice(e.target.value);
							done(false);
						}}
					/>
				</label>
				<button className="primary" disabled={!slug} type="submit">
					{saved ? <Check size={18} /> : <Bell size={16} />}
					{saved ? 'Сохранено' : existing ? 'Обновить цель' : 'Отслеживать цену'}
				</button>
			</form>
			{slug && <RowLink href={itemUrl(slug)}>Проверить цену сейчас</RowLink>}
			<p className="help">
				Сообщение появится здесь и на главной. Сначала проверяем свежие заявки онлайн, затем дневной
				архив. У объёма лота и ранга могут быть ограничения.
			</p>
		</section>
	);
}
