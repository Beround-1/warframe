import { useState, useEffect } from 'react';
import { blank, validPersonal, type Personal } from '../../utils/desk';
const key = 'tenno-desk-v1';
export function usePersonal() {
	const [person, put] = useState<Personal>(blank);
	const [problem, warn] = useState('');
	const [locked, lock] = useState(false);
	useEffect(() => {
		const read = () => {
			try {
				const raw = localStorage.getItem(key);
				const loaded = raw ? JSON.parse(raw) : blank();
				if (!validPersonal(loaded)) throw Error();
				put(loaded);
				lock(false);
				warn('');
			} catch {
				lock(true);
				warn(
					'Не удалось прочитать локальные данные. Исходная запись сохранена, изменения работают только до закрытия вкладки.'
				);
			}
		};
		read();
		const external = (e: StorageEvent) => {
			if (e.key === key) read();
		};
		window.addEventListener('storage', external);
		return () => window.removeEventListener('storage', external);
	}, []);
	function save(delta: Partial<Personal>) {
		const next = { ...person, ...delta };
		if (!validPersonal(next)) {
			warn('Проверь количество и цену. Поддерживается до 500 целей и 10 000 операций.');
			return false;
		}
		put(next);
		if (!locked)
			try {
				localStorage.setItem(key, JSON.stringify(next));
				warn('');
			} catch {
				warn('Не удалось записать изменения. Сохрани копию перед закрытием вкладки.');
			}
		return true;
	}
	function setStock(id: string, n: number) {
		const stock = { ...person.stock };
		if (n > 0) stock[id] = Math.min(n, 9999);
		else delete stock[id];
		save({ stock });
	}
	function applyPersonal(value: Personal) {
		put(value);
		lock(false);
		warn('');
	}
	return { person, save, setStock, problem, applyPersonal };
}
