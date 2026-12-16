import { useEffect, useState, useMemo } from 'react';
import {
	live,
	fits,
	valueOfRelic,
	metrics,
	freshness,
	HOUR,
	type Feed,
	type Detail,
	type Relic,
	type WindowSize,
} from '../../utils/tenno';
import { displayFissure, type Fissure } from '../../utils/fissures';
import { withBase } from '../../utils/url';
import { farmBaseline } from '../../utils/analysis';

export const modes = { normal: 'Обычный', 'steel-path': 'Стальной путь', storm: 'Буря Бездны' };
export const names = { today: 'Сегодня', farm: 'Фарм', market: 'Рынок', baro: 'Баро', builds: 'Сборки' };
export type Tab = keyof typeof names;
export const route = (f?: Fissure, relic?: Relic) =>
	'#farm/' + (f?.id ?? '-') + '/' + encodeURIComponent(relic?.id ?? '');
export const itemUrl = (slug: string) => '#market/' + encodeURIComponent(slug);
export const num = (n?: number, digits = 1) =>
	n == null ? '—' : n.toLocaleString('ru-RU', { maximumFractionDigits: digits });
export const date = (n: number, time = false) =>
	new Date(n).toLocaleDateString('ru-RU', {
		day: 'numeric',
		month: 'short',
		...(time ? { hour: '2-digit', minute: '2-digit' } : {}),
	});
export const clock = (n: number) =>
	new Date(n).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
export const countdown = (to: number, now: number) => {
	const s = Math.max(0, Math.ceil((to - now) / 1000));
	return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
		.map((n) => String(n).padStart(2, '0'))
		.join(':');
};
const byMission: Record<string, number> = {
	Захват: 3,
	Зачистка: 4,
	Спасение: 4,
	Диверсия: 5,
	Оборона: 6,
	Выживание: 5,
	'Мобильная оборона': 7,
	Стычка: 9,
};
export const minutes = (f?: Fissure) =>
	f ? (byMission[f.mission] ?? 6) + (f.mode === 'storm' ? 3 : f.mode === 'steel-path' ? 1 : 0) : 5;
const empty: Feed = { issues: [], market: { closed: {}, books: {} } };
const initial = { days: 1 as WindowSize, rank: 0, party: 1, run: 0, acquire: 0 };
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
export const available = (r: Relic) => !!r.sources.length || r.id === 'Requiem Eterna';
export function useTerminal() {
	const [base, setFeed] = useState<Feed>(empty);
	const [details, saveDetails] = useState<Record<string, Detail>>({});
	const [fetching, setFetching] = useState('');
	const [failedItem, setFailed] = useState('');
	const [now, setNow] = useState(0);
	const [hash, setHash] = useState('');
	const [options, setOptions] = useState(initial);
	const [request, setRequest] = useState(0);
	const [error, setError] = useState(false);
	const [loading, setLoading] = useState(true);
	const [favorites, setFavorites] = useState<string[]>([]);
	useEffect(() => {
		const tick = () => setNow(Date.now());
		const change = () => {
			if (window.location.hash === '#content') return;
			tick();
			setHash(window.location.hash);
			window.scrollTo({ top: 0, behavior: 'instant' });
		};
		change();
		tick();
		const timer = setInterval(() => {
			if (document.hidden) return;
			if (/^#(market|baro|builds|farm\/compare)/.test(location.hash))
				setNow((t) => (Math.floor(t / 60000) === Math.floor(Date.now() / 60000) ? t : Date.now()));
			else tick();
		}, 1000);
		document.addEventListener('visibilitychange', tick);
		window.addEventListener('hashchange', change);
		try {
			const list = JSON.parse(localStorage.getItem('tenno-watch') ?? '[]');
			if (Array.isArray(list)) setFavorites(list.filter((k) => typeof k === 'string'));
		} catch {}
		return () => {
			clearInterval(timer);
			window.removeEventListener('hashchange', change);
			document.removeEventListener('visibilitychange', tick);
		};
	}, []);
	useEffect(() => {
		const ctrl = new AbortController();
		let timeout: number;
		async function refresh() {
			let delay = 60_000;
			try {
				const response = await fetch(withBase('/api/tenno'), {
					signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(15_000)]),
				});
				if (!response.ok) throw Error('API');
				const data: Feed = await response.json();
				if (!data.market || !data.issues) throw Error('Invalid feed');
				setFeed(data);
				setError(false);
				if (!data.catalog || !data.world) delay = 5000;
				else {
					const { fresh, total } = freshness(data, Date.now());
					if (
						fresh < total &&
						Object.keys(data.market.books).length < total &&
						!data.issues.includes('market')
					)
						delay = 20_000;
				}
			} catch {
				if (!ctrl.signal.aborted) setError(true);
			} finally {
				if (!ctrl.signal.aborted) {
					setLoading(false);
					timeout = window.setTimeout(refresh, delay);
				}
			}
		}
		void refresh();
		return () => {
			ctrl.abort();
			clearTimeout(timeout);
		};
	}, [request]);
	const [tabKey, id, part] = hash.slice(1).split('/');
	const tab = Object.hasOwn(names, tabKey) ? (tabKey as Tab) : 'today';
	const target = tab === 'market' && id && base.catalog?.data.items[id]?.slug === id ? id : '';
	const bookTime = base.market.books[target]?.at(-1)?.t ?? 0;
	const needs =
		!!target && (now - bookTime > 6 * HOUR || now - (base.market.closed[target]?.at ?? 0) > 4 * HOUR);
	const epoch = Math.floor(now / (2 * HOUR));
	useEffect(() => {
		if (!needs) return;
		const ctrl = new AbortController();
		setFailed('');
		const timer = setTimeout(async () => {
			setFetching(target);
			try {
				const r = await fetch(withBase('/api/tenno/items/' + encodeURIComponent(target)), {
					signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(25000)]),
				});
				if (!r.ok) throw Error('Unavailable');
				const v: Detail = await r.json();
				if (!Array.isArray(v.books) || (!v.books.length && !v.closed && !v.primeHistory?.length))
					throw Error('Empty');
				if (!ctrl.signal.aborted) saveDetails((prev) => ({ ...prev, [target]: v }));
			} catch {
				if (!ctrl.signal.aborted) setFailed(target);
			} finally {
				if (!ctrl.signal.aborted) setFetching('');
			}
		}, 200);
		return () => {
			ctrl.abort();
			clearTimeout(timer);
			setFetching('');
		};
	}, [target, needs, request, epoch]);
	const feed = useMemo(() => {
		const closed = { ...base.market.closed },
			books = { ...base.market.books };
		for (const [key, extra] of Object.entries(details)) {
			if (extra.closed && (!closed[key] || extra.closed.at > closed[key].at)) closed[key] = extra.closed;
			if ((extra.books.at(-1)?.t ?? 0) > (books[key]?.at(-1)?.t ?? 0)) books[key] = extra.books;
		}
		return { ...base, market: { closed, books } };
	}, [base, details]);
	useEffect(() => {
		document.title = names[tab] + ' · Warframe — Tenno OS';
	}, [tab]);
	const { days, rank, party, run, acquire } = options;
	const bucket = Math.floor(now / 60000);
	const world = feed.world?.data;
	const catalog = feed.catalog?.data;
	const stale = !!world && now - world.stamp > 6 * 60_000;
	const coverage = useMemo(() => freshness(feed, bucket * 60_000), [feed, bucket]);
	const prices = useMemo(
		() =>
			Object.fromEntries(
				Object.entries(feed.market.closed).map(([slug, entry]) => [
					slug,
					metrics(entry, days, bucket * 60_000),
				])
			),
		[feed.market, days, bucket]
	);
	const { farmPrices, reference } = useMemo(
		() => farmBaseline(feed, prices, bucket * 60000),
		[feed, prices, bucket]
	);
	const all = useMemo(
		() =>
			(catalog?.relics ?? [])
				.map((r) => ({ r, value: valueOfRelic(r, rank, party, farmPrices) }))
				.sort(
					(a, b) =>
						Number(available(b.r)) - Number(available(a.r)) ||
						Number(!!a.value?.missing) - Number(!!b.value?.missing) ||
						(b.value?.ev ?? 0) - (a.value?.ev ?? 0) ||
						a.r.id.localeCompare(b.r.id)
				),
		[catalog, farmPrices, rank, party]
	);
	const contenders = useMemo(() => all.filter((x) => available(x.r)), [all]);
	const routes = live(world?.fissures ?? [], now)
		.map(displayFissure)
		.map((f) => {
			const best = contenders.find((x) => fits(f.tier, x.r));
			const duration = run || minutes(f);
			const rate = best?.value?.ev ? (best.value.ev * 60) / (duration + acquire) : 0;
			return {
				f,
				best,
				rate,
				duration,
				ready: !stale && f.expiresAt > now + duration * 60_000 && !best?.value?.missing && rate > 0,
			};
		})
		.sort(
			(a, b) => Number(b.ready) - Number(a.ready) || b.rate - a.rate || b.f.expiresAt - a.f.expiresAt
		);
	const visits = useMemo(() => {
		const list = feed.visits?.data ?? [];
		const trader = world?.trader;
		return trader?.offers.length ? [trader, ...list.filter((v) => v.start !== trader.start)] : list;
	}, [feed.visits, world]);
	const slugs = useMemo(
		() => new Map(Object.values(catalog?.items ?? {}).map((i) => [slugify(i.name), i.slug])),
		[catalog]
	);
	const lookup = (s: string) => slugs.get(slugify(s));
	let key = '';
	try {
		key = decodeURIComponent(part ?? '');
	} catch {}
	const toggle = (k: string) => {
		const updated = favorites.includes(k) ? favorites.filter((v) => v !== k) : [...favorites, k];
		setFavorites(updated);
		try {
			localStorage.setItem('tenno-watch', JSON.stringify(updated));
		} catch {}
	};
	const update = (change: Partial<typeof options>) => setOptions((prev) => ({ ...prev, ...change }));
	return {
		feed,
		details,
		fetching,
		failedItem,
		world,
		catalog,
		visits,
		lookup,
		all,
		prices,
		farmPrices,
		reference,
		routes,
		now,
		options,
		update,
		tab,
		id,
		key,
		stale,
		error,
		loading,
		retry: () => {
			setLoading(true);
			setRequest((x) => x + 1);
		},
		favorites,
		toggle,
		books: feed.market.books,
		coverage,
		archiveStale: feed.visits && now - feed.visits.at > 24 * HOUR,
	};
}
export type Model = ReturnType<typeof useTerminal>;
