import { useState, useMemo, useEffect } from 'react';
import { pickPlan } from '../../utils/desk';
import {
	validRun,
	validSettings,
	defaults,
	watch,
	remaining,
	totals,
	type Run,
	type Settings,
} from '../../utils/operations';
import { available, type Model } from './model';

function useShared<T>(key: string, initial: T, validate: (value: unknown) => boolean) {
	const [value, set] = useState<T>(initial);
	const [error, fail] = useState(false);
	useEffect(() => {
		function read() {
			try {
				const raw = JSON.parse(localStorage.getItem(key) ?? 'null');
				if (raw != null && !validate(raw)) throw Error('Invalid saved operation');
				set(raw ?? initial);
				fail(false);
			} catch {
				fail(true);
			}
		}
		read();
		function sync(e: StorageEvent) {
			if (!e.key || e.key === key) read();
		}
		window.addEventListener('storage', sync);
		return () => window.removeEventListener('storage', sync);
	}, [key]);
	function save(next: T) {
		try {
			localStorage.setItem(key, JSON.stringify(next));
			fail(false);
		} catch {
			fail(true);
		}
		set(next);
	}
	return [value, save, error] as const;
}
type Signal = { key: string; text: string };
export function useOperations(m: Model) {
	const [run, save, failed] = useShared<Run | null>('tenno-operation-v1', null, validRun);
	const [settings, configure, warning] = useShared<Settings>('tenno-alerts-v1', defaults, validSettings);
	const [notice, notify] = useState('');
	const [budget, duration] = useState(60),
		[goal, target] = useState(100);
	const minute = Math.floor(m.now / 60000);
	const watched = useMemo(() => watch(m.feed, m.favorites, minute * 60000), [m.feed, m.favorites, minute]);
	const active = !!run && !run.stopped && run.end > m.now;
	const stats = run ? totals(run) : { paid: 0, held: 0, left: goal };
	const minutes = run ? (active ? (run.end - m.now) / 60000 : 0) : budget;
	const needed = m.tab === 'ops';
	const plans =
		needed && minutes > 0
			? pickPlan(
					{ ...m.person, budget: minutes, stock: remaining(m.person.stock, run?.loot ?? []) },
					m.options,
					m.routes,
					m.all.filter((x) => m.person.onlyMine || available(x.r)),
					m.now,
					m.stale || m.error
				)
			: [];
	const best = plans.find((p) => p.f.id === run?.selected) ?? plans[0];
	const count = best ? Math.min(best.runs, Math.ceil(stats.left / best.perRun)) : 0;
	const alerts: Signal[] = [];
	if (run && !run.stopped && m.now >= run.end && m.now - run.end < 600000)
		alerts.push({
			key: 'end' + run.start,
			text: 'Время операции вышло. Выручка — ' + stats.paid + ' пл. Проверь журнал наград.',
		});
	if (active && run && stats.paid >= run.goal)
		alerts.push({
			key: 'goal' + run.start,
			text: 'Оператор, цель по выручке достигнута. ' + stats.paid + ' пл.',
		});
	if (active && run && run.end - m.now <= 300000)
		alerts.push({ key: 'near' + run.start, text: 'До конца операции осталось меньше пяти минут.' });
	if (!m.error && !m.stale) {
		const urgent = m.routes
			.filter(
				(r) =>
					(!active || !run?.selected || r.f.id === run.selected) &&
					r.f.expiresAt - m.now <= 240000 &&
					r.f.expiresAt > m.now &&
					(m.person.mode === 'all' || r.f.mode === m.person.mode)
			)
			.sort((a, b) => a.f.expiresAt - b.f.expiresAt);
		for (const { f } of urgent)
			alerts.push({
				key: 'rift' + f.id,
				text:
					f.tier +
					' · ' +
					f.node +
					' закроется через ' +
					Math.ceil((f.expiresAt - m.now) / 60000) +
					' мин. Успей завершить серию.',
			});
	}
	if (m.cetus?.isDay && m.cetus.expiry - m.now <= 300000)
		alerts.push({
			key: 'night' + m.cetus.expiry,
			text: 'Скоро ночь на Цетусе. Подготовься к охоте на Эйдолонов.',
		});
	for (const w of watched)
		if (w.jump != null && Math.abs(w.jump) >= settings.threshold)
			alerts.push({
				key: w.key + Math.sign(w.jump) + '-' + Math.floor(m.now / 21600000),
				text:
					w.name +
					' · ' +
					(w.jump > 0 ? 'рост на ' : 'падение на ') +
					Math.round(Math.abs(w.jump)) +
					'% к прошлым суткам. ' +
					(w.jump > 0 && w.buyers ? 'Проверь заявки покупателей.' : 'Сверь цену перед сделкой.'),
			});
	useEffect(() => {
		if (!settings.enabled || !m.now || !alerts.length) return;
		const now = Date.now();
		try {
			const sent: Record<string, number> = JSON.parse(localStorage.getItem('tenno-announced') || '{}');
			if (Object.values(sent).some((t) => now - t < 30000)) return;
			const next = alerts.find((x) => !sent[x.key]);
			if (!next) return;
			for (const k in sent) if (now - sent[k] > 86400000) delete sent[k];
			sent[next.key] = now;
			localStorage.setItem('tenno-announced', JSON.stringify(sent));
			notify(next.text);
			window.dispatchEvent(new CustomEvent('vex:signal', { detail: next.text }));
			if (settings.desktop && window.Notification?.permission === 'granted')
				new Notification('VEX · Tenno OS', { body: next.text, tag: next.key });
		} catch {}
	}, [m.now, settings, alerts]);
	useEffect(() => {
		if (!notice) return;
		const timer = setTimeout(() => notify(''), 12000);
		return () => clearTimeout(timer);
	}, [notice]);
	return {
		run,
		save,
		settings,
		configure,
		notice,
		notify,
		budget,
		duration,
		goal,
		target,
		watched,
		active,
		stats,
		plans,
		best,
		count,
		alerts,
		failed: failed || warning,
	};
}
export type Ops = ReturnType<typeof useOperations>;
