import { useState, useRef } from 'react';
import { Download, Upload } from 'lucide-react';
import { parsePriceFile, priceFile, mergedPrices, type PriceFile } from '../../utils/offline';
import { type Model, date } from './model';

export function PriceTransfer({ m }: { m: Model }) {
	const picker = useRef<HTMLInputElement>(null);
	const [message, say] = useState('');
	const [pending, stage] = useState<PriceFile>();
	const catalog = m.catalog;
	if (!catalog) return null;
	const next = pending && mergedPrices(catalog, m.apiClosed, pending);
	function download() {
		if (!catalog) return;
		const data = priceFile(catalog, m.apiClosed);
		if (!data.rows.length) {
			say('У этого источника ещё нет истории закрытых ордеров.');
			return;
		}
		const link = document.createElement('a');
		link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
		link.download = 'tenno-closed-pc-' + new Date().toISOString().slice(0, 10) + '.json';
		link.click();
		setTimeout(() => URL.revokeObjectURL(link.href), 20000);
		say('Предметов в файле — ' + data.rows.length + '.');
	}
	return (
		<details className="priceTransfer">
			<summary>История цен с ПК{m.priceFile ? ' · подключена' : ''}</summary>
			<p>
				Сохрани файл на одном устройстве и открой его в Tenno OS на другом. В файле только закрытые
				ордера PC + Crossplay. Личные записи и заявки в него не входят.
			</p>
			<p>
				Выбирай собственный файл. Он остаётся в памяти этой вкладки до перезагрузки. При совпадении ранга
				и варианта приоритет у более свежих данных.
			</p>
			<div className="stockInline">
				<button className="textLink" onClick={download}>
					<Download size={15} />
					Сохранить цены
				</button>
				<button className="textLink" onClick={() => picker.current?.click()}>
					<Upload size={15} />
					Открыть файл
				</button>
				<input
					type="file"
					hidden
					ref={picker}
					accept=".json,application/json"
					onChange={async (event) => {
						const file = event.target.files?.[0];
						event.target.value = '';
						if (!file) return;
						say('');
						stage(undefined);
						try {
							if (file.size > 25000000) throw Error();
							stage(parsePriceFile(JSON.parse(await file.text()), Date.now()));
						} catch {
							say('Файл повреждён или имеет другой формат. Данные остались без изменений.');
						}
					}}
				/>
				{m.priceFile && (
					<button
						className="textLink"
						onClick={() => {
							m.setPriceFile(undefined);
							stage(undefined);
							say('Показаны только данные сервера.');
						}}
					>
						Отключить файл
					</button>
				)}
			</div>
			{pending && next && (
				<>
					<p>
						Позиций в файле — {pending.rows.length}. Более свежие данные найдены для {next.used} из них.
						{next.latest ? ' Самая свежая запись от ' + date(next.latest, true) + '.' : ''}
					</p>
					<div className="chips">
						{next.used > 0 && (
							<button
								onClick={() => {
									m.setPriceFile(pending);
									stage(undefined);
									say('Файл подключён только в этой вкладке.');
								}}
							>
								Использовать цены
							</button>
						)}
						<button onClick={() => stage(undefined)}>Отмена</button>
					</div>
				</>
			)}
			{message && <p role="status">{message}</p>}
		</details>
	);
}
