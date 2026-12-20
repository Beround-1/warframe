import { bodies, destinations, missions, nameOf } from '../components/star-chart/origin.ts';
import { resources, dropsByWorld, valuations } from '../components/star-chart/layers.ts';
import { metrics, live, cetusCycleAt, type Feed } from './tenno.ts';
import { displayFissure, type Fissure } from './fissures.ts';
import { blank, pickPlan, validPersonal } from './desk.ts';

export type Frame = { slug: string; name: string; ru: string };
export type Result = { text: string; path?: string; label?: string; go?: boolean };
export const normalize = (text: string) =>
	text
		.toLowerCase()
		.replaceAll('ё', 'е')
		.replace(/[^а-яa-z0-9]+/gu, ' ')
		.trim();
const match = (q: string, s: string) => !!s && (' ' + q + ' ').includes(' ' + normalize(s) + ' ');
const chart = (key: string, s: string) => '/star-chart/?' + new URLSearchParams({ [key]: s });
const jump = (path: string, label: string): Result => ({ text: label + '.', label, path, go: true });
const show = (q: string) =>
	/^(открой|покажи|перейди|перенеси|включи|запусти|переключи|летим|веди|полетели|наведи)/.test(q);
const aliases: Record<string, string> = {
	нейродатчик: 'Нейронные датчики',
	'нейронные датчики': 'Нейронные датчики',
	'орокинские ячейки': 'Элемент питания Орокин',
	аргон: 'Кристалл аргона',
	нейрод: 'Нейроды',
	пластид: 'Пластиды',
	полимер: 'Полимеры',
};
export function command(input: string, frames: Frame[]): Result | 'feed' | undefined {
	const q = normalize(input)
		.replace(/^(vex|векс) /, '')
		.replace(/^пожалуйста /, '');
	if (!q) return;
	if (/^(почему|зачем|объясни|расскажи|что такое|как работает)/.test(q)) return;
	if (
		/^(открой |покажи |составь |построй )?(мой )?(план вылета|маршрут вылета|маршрут на карте|план разломов|прогресс карты)$/.test(
			q
		)
	) {
		if (q.includes('прогресс')) return jump(chart('layer', 'progress'), 'Прогресс карты');
		return jump(
			chart('layer', 'flight') +
				(q.includes('разлом') || /составь|построй/.test(q) ? '&deck=farm' : '&deck=plan'),
			'План вылета'
		);
	}
	if (/^(открой |покажи )?(карта|карту|звездную карту) (платины|доходности)$/.test(q))
		return jump(chart('layer', 'profit'), 'Доходность на карте');
	if (/^(открой|покажи) цетус$/.test(q)) return jump(chart('planet', 'Earth') + '&node=Cetus', 'Цетус');
	if (/^(не |не надо )/.test(q)) return { text: 'Остаёмся здесь.' };
	if (
		/^(уведоми|сообщи|оповести|поставь сигнал)|что продать|что продавать|из портфеля|из инвентаря|продать мои|перепродаж|что подешевело|скачки цен/.test(
			q
		)
	)
		return 'feed';
	if (/^(привет|здравствуй|ку|ты кто|кто ты|помощь|команды|что ты умеешь)$/.test(q))
		return {
			text: 'Я VEX, бортовой цефалон. Назови ресурс, планету или фрейм. Могу подобрать разлом, проверить цену или настроить студию. Например, «Покрась Вольта в красный».',
		};
	if (
		/цен[ауые]|почем(?!у)|сколько стоит|стоимость|когда баро|где баро|цетус|до ночи|до рассвета/.test(q) &&
		!/^открой цетус/.test(q)
	)
		return 'feed';
	if (/друз|друг/.test(q) && /онлайн|в сети|в зале/.test(q))
		return { path: '/relay/?tab=5', label: 'Друзья', text: 'Друзья в Реле' };
	if (/отряд|напарник/.test(q) && /найди|покажи|подбери|открой|ищу/.test(q)) {
		const goal = /реликв/.test(q)
			? 'Реликвии'
			: /эйдол/.test(q)
				? 'Эйдолоны'
				: /стальн/.test(q)
					? 'Стальной путь'
					: /ресурс/.test(q)
						? 'Фарм ресурсов'
						: '';
		return jump(
			'/relay/?tab=1' + (goal ? '&goal=' + encodeURIComponent(goal) : ''),
			'Отряды · ' + (goal || 'Все цели')
		);
	}
	if (/лучши|рейтинг|популярн/.test(q) && /сборк|билд/.test(q)) {
		const f = frames.find((f) =>
			[f.name, f.ru, f.ru + 'а', f.ru.replace(/а$/, 'у')].some((n) => n.length > 1 && match(q, n))
		);
		return jump(
			'/relay/?tab=4&sort=top' + (f ? '&frame=' + f.slug + (/прайм|prime/.test(q) ? '_prime' : '') : ''),
			'Рейтинг билдов' + (f ? ' · ' + f.name : '')
		);
	}
	if (/^(открой |покажи )?(реле|додзе|додзё|конкурс образов|друзей|уведомления)$/.test(q))
		return jump(
			'/relay/?tab=' +
				(/додз/.test(q)
					? 2
					: /конкурс/.test(q)
						? '3&sort=contest'
						: /друз/.test(q)
							? 5
							: /уведом/.test(q)
								? 6
								: 0),
			'Реле Тэнно'
		);
	if (/(сборк|билд)/.test(q) && / (для|на|под) /.test(q)) {
		const frame = frames.find((f) =>
			[f.name, f.ru, f.ru + 'а', f.ru.replace(/а$/, 'у')].some((n) => match(q, n))
		);
		if (frame)
			return {
				text: 'Мастерская · ' + frame.name + '.',
				path: '/#builds/frames/' + frame.slug.replaceAll('-', '_'),
				label: 'Открыть мастерскую',
				go: show(q),
			};
	}
	const material =
		Object.keys(resources).find((k) => match(q, k)) ??
		Object.entries(aliases).find(([word]) => q.includes(word))?.[1];
	if (material) {
		const names = resources[material].map((id) => destinations.find((d) => d.id === id)?.name).join(', ');
		return {
			text: material + ' — ' + names + '. На карте отмечены регионы добычи.',
			path: chart('resource', material),
			label: 'Показать регионы',
			go: show(q),
		};
	}
	const relic = q.match(/(?:^| )(lith|лит|meso|мезо|neo|нео|axi|акси) ([a-z]\d+)(?: |$)/);
	if (relic) return 'feed';
	if (/карт|слой|покажи/.test(q)) {
		const layer = [
			['платин', 'profit'],
			['ресурс', 'materials'],
			['репутац', 'standing'],
			['разлом', 'fissure'],
			['реликви', 'relic'],
		].find(([term]) => q.includes(term));
		if (layer && !/фарм|заработ|минут/.test(q))
			return jump(
				chart('layer', layer[1]),
				'Слой «' +
					(
						{
							profit: 'Платина',
							materials: 'Ресурсы',
							standing: 'Репутация',
							fissure: 'Разломы',
							relic: 'Реликвии',
						} as Record<string, string>
					)[layer[1]] +
					'»'
			);
	}
	if (/^(открой |покажи )?(маркет про|market pro|торговый терминал)$/.test(q))
		return jump('/#market/pro', 'Market Pro');
	if (/платин|заработ|что фармить|фарм на|выгодн|лучший разлом|план на|сколько разлом/.test(q)) return 'feed';
	const f = frames.find((f) =>
		[f.name, f.ru, f.ru + 'а', f.ru + 'у', f.ru.replace(/а$/, 'у')].some((s) => s.length > 1 && match(q, s))
	);
	const color = Object.entries({
		красн: 'red',
		син: 'blue',
		голуб: 'blue',
		золот: 'gold',
		зелен: 'green',
		фиолет: 'violet',
		черн: 'black',
		бел: 'white',
		розов: 'pink',
	}).find(([s]) => q.split(' ').some((w) => w.startsWith(s)))?.[1];
	const camera = /портрет|крупн/.test(q)
		? 'head'
		: /спин/.test(q)
			? 'back'
			: /полный рост/.test(q)
				? 'full'
				: '';
	if (/студи|fashion|фэшн|покрась|перекрась|перекрасить|фотограф|фотку|фото |смени цвет/.test(q) || camera) {
		const params = new URLSearchParams();
		if (f) params.set('frame', f.slug);
		if (color) params.set('color', color);
		if (camera) params.set('camera', camera);
		return jump('/studio/' + (params.size ? '?' + params : ''), 'Фотостудия' + (f ? ' · ' + f.name : ''));
	}
	if (f && (show(q) || q === normalize(f.name) || q === normalize(f.ru) || /досье|арсенал/.test(q))) {
		return jump(
			q.includes('арсенал') ? '/arsenal/?frame=' + f.slug : '/warframes/' + f.slug + '/',
			f.name + (q.includes('арсенал') ? ' в Арсенале' : ' · Досье')
		);
	}
	for (const d of destinations) {
		const names = [
			d.id,
			d.name,
			d.name.replace(/я$/, 'ю'),
			d.name.replace(/а$/, 'у'),
			d.name + 'е',
			d.name.replace(/[ая]$/, 'е'),
		];
		if (
			names.some((s) => match(q, s)) &&
			(show(q) || names.map(normalize).includes(q) || /карта|лететь/.test(q))
		)
			return jump(chart('planet', d.id), 'Курс на ' + d.name);
	}
	if (show(q))
		for (const id of bodies.keys())
			for (const place of missions(id, [])) {
				if (match(q, place.name) || match(q, nameOf[place.name]))
					return jump(chart('planet', id) + '&node=' + encodeURIComponent(place.name), 'Узел ' + place.name);
			}
	const pages = [
		['штаб|операци|вторжени|вылазк|арбитраж|ночная волна', '/#ops', 'Штаб операций'],
		['орбитер|домой', '/#orbiter', 'Орбитер'],
		['профил', '/profile/', 'Профиль Тэнно'],
		['облак', '/profile/#cloud', 'Облако Тэнно'],
		['арсенал', '/arsenal/', 'Арсенал'],
		['звездн|карт', '/star-chart/', 'Звёздная карта'],
		['терминал|сегодня', '/#today', 'Терминал'],
		['рынок|маркет', '/#market', 'Рынок'],
		['глиф|промокод', '/glyphs/', 'Глифы'],
		['разлом|фарм', '/#farm', 'Фарм'],
		['сборк|билд', '/#builds', 'Сборки'],
		['мой план', '/#desk', 'Мой план'],
		['баро', '/#baro', 'Баро'],
	];
	if (show(q) || q.split(' ').length <= 2)
		for (const [pattern, path, label] of pages) if (new RegExp(pattern).test(q)) return jump(path, label);
}

export function intel(
	input: string,
	feed: Feed,
	now: number,
	duration: (f: Fissure) => number,
	personal = blank()
): Result {
	const q = normalize(input)
		.replace(/^(vex|векс) /, '')
		.replace(/^пожалуйста /, '');
	const world = feed.world?.data;
	const state =
		feed.direct && feed.direct.stamp > (world?.stamp ?? 0) && feed.direct.stamp <= now + 60000
			? feed.direct
			: world;
	const link = (text: string, path: string, label: string) => ({ text, path, label, go: show(q) });
	if (/цетус|до ночи|до рассвета/.test(q)) {
		const c = cetusCycleAt(world?.cetus, now);
		return link(
			c
				? 'На Цетусе сейчас ' +
						(c.isDay ? 'день. До ночи ' : 'ночь. До рассвета ') +
						Math.ceil((c.expiry - now) / 60000) +
						' мин.'
				: 'Сейчас нет данных о цикле.',
			chart('planet', 'Earth'),
			'Цетус'
		);
	}
	if (q.includes('баро')) {
		const t = world?.trader;
		const active = t && t.start <= now && now < t.end;
		return link(
			t && t.end > now
				? (active ? 'Баро на реле до ' : 'Ближайший визит Баро — ') +
						new Date(active ? t.end : t.start).toLocaleString('ru-RU', {
							day: 'numeric',
							month: 'long',
							hour: '2-digit',
							minute: '2-digit',
						}) +
						' по местному времени.'
				: 'Расписание недоступно.',
			'/#baro',
			'К торговцу'
		);
	}
	if (/цен[ауые]|почем(?!у)|сколько стоит|стоимость/.test(q)) {
		const term = q
			.replace(
				/^(векс |vex )?(покажи |проверь |открой )?(мне )?(цен[ауые]|почем(?!у)|сколько стоит|стоимость) (на )?/,
				''
			)
			.replace(/ прайма/g, ' прайм');
		const found = Object.entries(feed.catalog?.data.items ?? {}).filter(([, i]) =>
			[i.name, i.ru].some((s) => normalize(s || '').includes(term))
		);
		const entry =
			found.find(([, i]) => [i.name, i.ru].some((s) => normalize(s || '') === term)) ??
			found.find(
				([, i]) =>
					i.group === 'set' &&
					[i.name, i.ru].some((s) => normalize(s || '').replace(/ (set|комплект)$/, '') === term)
			) ??
			(found.length === 1 ? found[0] : undefined);
		if (!entry)
			return link(
				found.length
					? 'Уточни название. Например, ' +
							found
								.slice(0, 3)
								.map((x) => x[1].ru || x[1].name)
								.join(', ') +
							'.'
					: 'В каталоге такого предмета не нашёл.',
				'/#market',
				'Открыть рынок'
			);
		const [slug, item] = entry,
			closed = feed.market.closed[slug],
			stat = closed && metrics(closed, 1, now);
		return link(
			(item.ru || item.name) +
				' — ' +
				(stat && !stat.stale && stat.usable
					? '≈ ' + stat.price.toFixed(1) + ' пл. по закрытым ордерам за 24 ч.'
					: 'свежей оценки за сутки нет.'),
			'/#market/' + encodeURIComponent(slug),
			'График цены'
		);
	}
	const relic = q.match(/(?:^| )(lith|лит|meso|мезо|neo|нео|axi|акси) ([a-z]\d+)(?: |$)/);
	if (relic) {
		const tier =
			({ лит: 'lith', мезо: 'meso', нео: 'neo', акси: 'axi' } as Record<string, string>)[relic[1]] ??
			relic[1];
		const r = feed.catalog?.data.relics.find((r) => normalize(r.id) === tier + ' ' + relic[2]);
		const top =
			r &&
			[...dropsByWorld([r])]
				.flatMap(([id, ds]) => ds.map((d) => ({ ...d, world: bodies.get(id)?.name })))
				.sort((a, b) => b.chance - a.chance)[0];
		return r && top
			? link(
					r.id +
						' — ' +
						top.node +
						' (' +
						top.world +
						'), ' +
						(top.rotation ? 'ротация ' + top.rotation + ', ' : '') +
						top.chance +
						'% за награду.',
					chart('relic', r.id),
					'Места добычи'
				)
			: link(
					'В каталоге нет подтверждённых узлов для этой реликвии.',
					chart('layer', 'relic'),
					'Все реликвии'
				);
	}
	if (!state || now - state.stamp > 360000)
		return link('Сводка разломов устарела. Подожду свежих данных.', '/#farm', 'Проверить разломы');
	const events = live(state.fissures, now).map(displayFissure);
	if (q.includes('сколько разлом'))
		return link('Активных разломов — ' + events.length + '.', chart('layer', 'fissure'), 'Карта разломов');
	const time = q
		.replace(/два часа|пару часов/, '2 часа')
		.replace(/полчаса/, '30 мин')
		.match(/(\d+) *(мин|час|ч(?: |$))/);
	const person = validPersonal(personal) ? personal : blank();
	const budget = time
		? Math.min(1440, Math.max(1, Number(time[1]) * (time[2].startsWith('ч') ? 60 : 1)))
		: person.budget;
	const prices = valuations(feed, now);
	const plan = pickPlan(
		{ ...person, budget },
		{ rank: 0, acquire: 0 },
		events.map((f) => ({ f, duration: duration(f) })),
		prices.ranked,
		now,
		false
	)[0];
	if (!plan)
		return link(
			'Нет маршрута с полной оценкой на ' + budget + ' мин. Проверь запас и фильтры фарма.',
			'/#farm',
			'Посмотреть варианты'
		);
	const goal = Number(q.match(/(\d+) *пл/)?.[1] ?? 0);
	const { f, r, runs, minutes, expected } = plan;
	const opportunities = r.rewards
		.flatMap((reward) => {
			const k = reward.key;
			const item = feed.catalog?.data.items[k];
			const entry = feed.market.closed[k];
			const m = entry && metrics(entry, 1, now);
			const book = feed.market.books[k]?.at(-1);
			if (!item || !m?.usable || m.stale || !book?.buyers || now - book.t > 5 * 3600000) return [];
			return [{ item, volume: m.volume, buyers: book.buyers, price: m.price }];
		})
		.sort((a, b) => b.price - a.price);
	const top = opportunities[0];
	const score = top
		? ' Из наград с покупателями дороже всего ' +
			top.item.name +
			' · ' +
			top.price.toFixed(1) +
			' пл., объём ' +
			top.volume +
			', заявок на покупку ' +
			top.buyers +
			'. Уверенность в цене ' +
			(top.volume >= 40 && top.buyers >= 3 ? 'высокая.' : 'умеренная.')
		: ' Нет свежего подтверждения спроса на награды.';
	return link(
		f.mission +
			' · ' +
			f.node +
			'\n' +
			r.id +
			' × ' +
			runs +
			' за ' +
			minutes +
			' мин из ' +
			budget +
			'. Оценка наград ≈ ' +
			Math.round(expected) +
			' пл.' +
			(goal
				? ' ' +
					(expected >= goal
						? 'Цель достижима по оценке.'
						: 'До цели не хватает ≈ ' + Math.ceil(goal - expected) + ' пл.')
				: '') +
			'\nСоло, нетронутые из запаса. ' +
			(prices.reference ? 'Цены WFInfo.' : 'Цены за 24 ч.') +
			' Продажа не гарантирована.' +
			score,
		'/#farm/' + encodeURIComponent(f.id) + '/' + encodeURIComponent(r.id),
		'К маршруту'
	);
}
