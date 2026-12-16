import { useMemo } from 'react';
import { ArrowUpRight, ShoppingBag, HandCoins } from 'lucide-react';
import { HOUR, delta, metrics } from '../../utils/tenno';
import { Change, Plat } from './Atoms';
import { type Model, itemUrl, num, date } from './model';

export function Signals({ m }: { m: Model }) {
	const hour = Math.floor(m.now / HOUR);
	const { market } = m.feed;
	const [buy, sell] = useMemo(() => {
		const rows = Object.entries(market.closed).flatMap(([key, entry]) => {
			const quote = market.books[key]?.at(-1);
			const baseline = metrics(entry, 7, hour * HOUR);
			if (
				!quote ||
				!baseline ||
				baseline.stale ||
				hour * HOUR - quote.t >= 6 * HOUR ||
				baseline.n < 5 ||
				baseline.volume < 30 ||
				baseline.price < 8 ||
				(quote.bid && quote.ask && quote.bid > quote.ask)
			)
				return [];
			return [{ key, baseline, quote }];
		});
		const buys = rows.filter(
			(r) => r.quote.ask && r.quote.sellers >= 5 && r.quote.ask < r.baseline.price * 0.95
		);
		const b = buys.sort((x, y) => x.quote.ask! / x.baseline.price - y.quote.ask! / y.baseline.price)[0];
		const sells = rows.filter(
			(r) =>
				r.key !== b?.key && r.quote.bid && r.quote.buyers >= 2 && r.quote.bid >= r.baseline.price * 0.9
		);
		const s = sells.sort(
			(x, y) => y.quote.buyers - x.quote.buyers || y.baseline.volume - x.baseline.volume
		)[0];
		return [b, s];
	}, [market, hour]);

	if (!m.catalog || (!buy && !sell)) return null;
	return (
		<div className="signals">
			{[buy, sell].map((r, i) => {
				if (!r) return null;
				const { key, baseline, quote } = r;
				const value = (i ? quote.bid : quote.ask)!;
				const item = m.catalog!.items[key];
				return (
					<a key={key} href={itemUrl(key)} className="signal">
						<div className="between">
							<span className="kicker">
								{i ? <HandCoins size={17} /> : <ShoppingBag size={17} />}
								{i ? 'Есть спрос' : 'Ниже средней за неделю'}
							</span>
							<ArrowUpRight size={18} />
						</div>
						<h3>
							{item.ru} {item.rank != null ? '· R' + item.rank : ''}
						</h3>
						<div className="offerPrice">
							<b>
								{i ? 'Покупают за' : 'Продают за'} {num(value)} <Plat />
							</b>
							<Change n={delta(value, baseline.price)} />
							<small>
								7 дн. · {num(baseline.price)} <Plat />
							</small>
						</div>
						<p className="help">
							{i ? 'Заявок на покупку' : 'Предложений'} · {i ? quote.buyers : quote.sellers} · Снимок{' '}
							{date(quote.t, true)}. Сверь цену перед обменом.
						</p>
					</a>
				);
			})}
		</div>
	);
}
