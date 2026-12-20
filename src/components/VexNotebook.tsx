import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { modes, cleanMemory, operator, remember, type Memory } from '../utils/vexMemory';
import type { Frame } from '../utils/vex';
export function VexNotebook({
	memory: m,
	save,
	frames,
}: {
	memory: Memory;
	save: (v: Memory) => boolean;
	frames: Frame[];
}) {
	const [note, edit] = useState(''),
		[msg, say] = useState('');
	const u = operator(m);
	function change(v: Partial<Memory>) {
		say(save({ ...m, ...v }) ? 'Сохранено на устройстве.' : 'Не удалось записать изменения.');
	}
	return (
		<div className="vexNotebook">
			<small>ПАМЯТЬ ОПЕРАТОРА</small>
			<p>Настройки VEX действуют на этом устройстве. Пустые поля берутся из профиля и «Моего плана».</p>
			<div className="vexFields">
				<label>
					Позывной
					<input
						maxLength={28}
						placeholder={u.name}
						value={m.call}
						onChange={(e) => change({ call: e.target.value })}
					/>
				</label>
				<label>
					Варфрейм
					<select value={m.frame} onChange={(e) => change({ frame: e.target.value })}>
						<option value="">Из Орбитера</option>
						{frames.map((f) => (
							<option key={f.slug} value={f.slug}>
								{f.name}
							</option>
						))}
					</select>
				</label>
				<label>
					Время фарма
					<select value={m.minutes} onChange={(e) => change({ minutes: +e.target.value })}>
						<option value={0}>Из плана</option>
						{[...new Set([15, 30, 45, 60, 90, 120, 180, 240, m.minutes])]
							.filter(Boolean)
							.sort((a, b) => a - b)
							.map((n) => (
								<option key={n} value={n}>
									{n} мин
								</option>
							))}
					</select>
				</label>
				<label>
					Режим
					<select value={m.mode} onChange={(e) => change({ mode: e.target.value as Memory['mode'] })}>
						{Object.entries(modes).map(([key, value]) => (
							<option key={key} value={key}>
								{value}
							</option>
						))}
					</select>
				</label>
			</div>
			<small>ЗАМЕТКИ　 {m.notes.length} / 12</small>
			{m.notes.map((n, i) => (
				<div key={n} className="vexNote">
					<span>
						{i + 1}. {n}
					</span>
					<button
						aria-label={'Удалить заметку ' + (i + 1)}
						onClick={() => change({ notes: m.notes.filter((_, j) => i !== j) })}
					>
						<Trash2 />
					</button>
				</div>
			))}
			<div className="vexNote">
				<input
					placeholder="Что запомнить?"
					maxLength={140}
					value={note}
					onChange={(e) => edit(e.target.value)}
				/>
				<button
					disabled={!note.trim()}
					onClick={() => {
						const result = remember('Запомни ' + note, m, frames);
						if (result?.value) {
							change(result.value);
							edit('');
						} else say(result?.text || '');
					}}
				>
					Запомнить
				</button>
			</div>
			<p role="status">{msg}</p>
			<p>
				Настройки и заметки входят в ручную облачную копию. История беседы остаётся в этой вкладке. Для
				удаления из облака обнови копию после очистки.
			</p>
			<button
				onClick={() => {
					if (confirm('Очистить настройки и заметки VEX на устройстве? Переписка очищается отдельно.'))
						change(cleanMemory({}));
				}}
			>
				Очистить память
			</button>
		</div>
	);
}
