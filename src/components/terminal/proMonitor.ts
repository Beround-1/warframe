import { useEffect, useState } from 'react';
import {
	alertsKey,
	readPro,
	evaluate,
	ruleTypes,
	portfolioKey,
	type Rule,
	type ProData,
	type Portfolio,
} from '../../utils/pro';
import { withBase } from '../../utils/url';
const pending = new Map<string, Promise<ProData>>();
const cache = new Map<string, { at: number; d: ProData }>();
export const proEvent = 'tenno:market';
export const logKey = 'tenno-market-log';
export const ping = () => window.dispatchEvent(new Event(proEvent));
export function fetchPro(slug: string) {
	const old = cache.get(slug);
	if (old && Date.now() - old.at < 45000) return Promise.resolve(old.d);
	const job = pending.get(slug);
	if (job) return job;
	const p = fetch(withBase('/api/tenno/pro/' + encodeURIComponent(slug)), {
		signal: AbortSignal.timeout(40000),
	})
		.then(async (r) => {
			if (!r.ok) throw Error('Сборщик занят. Повторю запрос автоматически.');
			const d: ProData = await r.json();
			if (cache.size >= 48) cache.delete(cache.keys().next().value!);
			cache.set(slug, { at: Date.now(), d });
			return d;
		})
		.finally(() => pending.delete(slug));
	pending.set(slug, p);
	return p;
}
export function useDepth(slug: string) {
	const [info, set] = useState<{ slug: string; d?: ProData; error?: boolean }>({ slug: '' });
	useEffect(() => {
		if (!slug) return;
		let active = true;
		const refresh = () => {
			fetchPro(slug)
				.then((d) => {
					if (active) set({ slug, d });
				})
				.catch(() => {
					if (active) set({ slug, error: true });
				});
		};
		refresh();
		const timer = setInterval(() => {
			if (!document.hidden) refresh();
		}, 65000);
		return () => {
			active = false;
			clearInterval(timer);
		};
	}, [slug]);
	return info.slug === slug ? info : { slug };
}
export function writePro(k: string, data: Portfolio | Rule[]) {
	if (k === alertsKey && Array.isArray(data)) {
		const keep = new Set(data.map(ruleId));
		const state = JSON.parse(localStorage.getItem('tenno-market-state') || '{}');
		localStorage.setItem(
			'tenno-market-state',
			JSON.stringify(Object.fromEntries(Object.entries(state).filter(([id]) => keep.has(id))))
		);
	}
	localStorage.setItem(k, JSON.stringify(data));
	ping();
}
export const ruleId = (r: Rule) => [r.slug, r.kind, r.limit].join('/');
export function addRule(rule: Rule) {
	const { rules } = readPro();
	if (
		rules.length >= 16 ||
		rules.some((r) => ruleId(r) === ruleId(rule)) ||
		!(rule.limit > 0 && Number.isFinite(rule.limit))
	)
		return false;
	writePro(alertsKey, [rule, ...rules]);
	return true;
}
export function readLog(): string[] {
	try {
		const d = JSON.parse(localStorage.getItem(logKey) || '[]');
		return Array.isArray(d) ? d.filter((x) => typeof x === 'string') : [];
	} catch {
		return [];
	}
}
export function useProAlerts() {
	const [alert, show] = useState<{ text: string; slug: string }>();
	useEffect(() => {
		let timer = 0,
			alive = true,
			index = 0,
			running = false;
		async function tick() {
			if (!alive || running) return;
			running = true;
			const { rules, portfolio } = readPro();
			const keys = [...new Set(rules.map((r) => r.slug))];
			const slug = keys[index++ % keys.length];
			try {
				if (!slug) return;
				const d = await fetchPro(slug);
				if (!alive) return;
				const state: Record<string, boolean> = JSON.parse(localStorage.getItem('tenno-market-state') || '{}');
				const next: Record<string, boolean> = {};
				for (const r of readPro().rules) {
					const id = ruleId(r);
					next[id] = !!state[id];
					if (r.slug !== slug) continue;
					const signal = evaluate(r, d, Date.now(), portfolio[slug]);
					if (!signal) continue;
					next[id] = signal.hit;
					if (!signal.hit || state[id]) continue;
					const text =
						slug.replaceAll('_', ' ') +
						' · ' +
						ruleTypes[r.kind] +
						' ' +
						r.limit +
						' · сейчас ' +
						Number(signal.value.toFixed(2));
					show({ slug, text });
					localStorage.setItem(
						logKey,
						JSON.stringify([new Date().toLocaleString('ru') + ' · ' + text, ...readLog()].slice(0, 40))
					);
					if (
						localStorage.getItem('tenno-market-desktop') === '1' &&
						'Notification' in window &&
						Notification.permission === 'granted'
					) {
						try {
							new Notification('Tenno Market Pro', { body: text, tag: id });
						} catch {}
					}
				}
				localStorage.setItem('tenno-market-state', JSON.stringify(next));
				window.dispatchEvent(new Event('tenno:signals'));
			} catch {
			} finally {
				running = false;
				if (alive) timer = window.setTimeout(tick, Math.max(8000, 130000 / Math.max(1, keys.length)));
			}
		}
		function reset() {
			index = 0;
			clearTimeout(timer);
			void tick();
		}
		function sync(e: StorageEvent) {
			if (!e.key || [alertsKey, portfolioKey].includes(e.key)) reset();
		}
		window.addEventListener(proEvent, reset);
		window.addEventListener('storage', sync);
		void tick();
		return () => {
			alive = false;
			clearTimeout(timer);
			window.removeEventListener(proEvent, reset);
			window.removeEventListener('storage', sync);
		};
	}, []);
	return { alert, dismiss: () => show(undefined) };
}
