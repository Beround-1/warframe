import { useRef, useState } from 'react';
import { ArrowUpRight, Search, X } from 'lucide-react';
import { findPlaces, type BodyId, type Destination } from './origin';
import type { Fissure } from '../../utils/fissures';

export function DestinationSearch({
	active,
	onPick,
}: {
	active: Map<BodyId, Fissure[]>;
	onPick: (body: Destination, node?: string) => void;
}) {
	const modal = useRef<HTMLDialogElement>(null);
	const [query, setQuery] = useState('');
	const [open, setOpen] = useState(false);
	const rows = open ? findPlaces(query, active) : [];
	function pick(row: (typeof rows)[number]) {
		modal.current?.close();
		onPick(row.body, row.name);
	}
	return (
		<>
			<button
				type="button"
				aria-label="Найти планету или миссию"
				title="Найти планету или миссию"
				onClick={() => {
					setOpen(true);
					modal.current?.showModal();
				}}
			>
				<Search />
			</button>
			<dialog
				className="scSearch"
				aria-label="Поиск по звёздной карте"
				ref={modal}
				onClose={() => {
					setOpen(false);
					setQuery('');
				}}
				onClick={(e) => {
					if (e.target === modal.current) modal.current.close();
				}}
			>
				<div>
					<form
						onSubmit={(e) => {
							e.preventDefault();
							if (rows.length) pick(rows[0]);
						}}
					>
						<Search size={18} />
						<input
							type="search"
							aria-label="Планета, узел, тип миссии"
							placeholder="Планета, узел, тип миссии"
							value={query}
							onChange={(e) => setQuery(e.target.value)}
						/>
						<button type="button" aria-label="Закрыть поиск" onClick={() => modal.current?.close()}>
							<X />
						</button>
					</form>
					<div className="scResults" key={query}>
						{rows.map((row) => (
							<button key={row.body.id + '/' + (row.name ?? '')} type="button" onClick={() => pick(row)}>
								<div>
									<b>{row.title}</b>
									<small>{row.subtitle}</small>
								</div>
								{row.live && <i aria-label="Есть разлом" />}
								<ArrowUpRight size={16} />
							</button>
						))}
						{!rows.length && <p role="status">Ничего не найдено. Попробуйте название узла или тип миссии.</p>}
					</div>
				</div>
			</dialog>
		</>
	);
}
