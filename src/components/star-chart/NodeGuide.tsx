import { useEffect, useState } from 'react';
import { withBase } from '../../utils/url';
import { loadouts } from '../../data/loadouts';
type Table = Record<string, Array<[string, string, number]>>;
let request: Promise<Table> | undefined;
function tables() {
	return (request ??= fetch(withBase('/atlas-rewards.json'))
		.then((r) => {
			if (!r.ok) throw Error('Rewards unavailable');
			return r.json();
		})
		.catch((error) => {
			request = undefined;
			throw error;
		}));
}
export function NodeGuide({ node, mode, enemy }: { node: string; mode: string; enemy?: string }) {
	const [data, setData] = useState<Table>();
	useEffect(() => {
		let alive = true;
		tables()
			.then((result) => {
				if (alive) setData(result);
			})
			.catch(() => {});
		return () => {
			alive = false;
		};
	}, []);
	const builds = loadouts
		.filter((b) => b.missions.includes(mode) && (!enemy || b.factions.includes(enemy)))
		.slice(0, 2);
	const list = data?.[node];
	return (
		<>
			{builds.length > 0 && (
				<div className="scBuildLinks">
					Сборки{' '}
					{builds.map((b) => (
						<a key={b.id} title={b.task} href={withBase('/#builds/' + b.id)}>
							{b.name} ↗
						</a>
					))}
				</div>
			)}
			{list && (
				<details key={node} className="scRewards">
					<summary>Другие награды · {list.length}</summary>
					{list.map(([rotation, name, chance], i) => (
						<div key={i}>
							<span>
								{rotation && rotation + ' · '}
								{name}
							</span>
							<b>{chance.toLocaleString('ru-RU')}%</b>
						</div>
					))}
					<a href="https://drops.warframestat.us/" target="_blank" rel="noreferrer">
						Таблицы выпадения WFCD ↗
					</a>
				</details>
			)}
		</>
	);
}
