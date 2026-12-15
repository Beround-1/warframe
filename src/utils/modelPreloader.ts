export interface PreloadProgress {
	status: 'idle' | 'loading' | 'ready' | 'error';
	loadedBytes: number;
	totalBytes: number;
	percent: number;
	error?: string;
}

type ProgressListener = (progress: PreloadProgress) => void;

const bufferCache = new Map<string, ArrayBuffer>();
const inflightRequests = new Map<string, Promise<ArrayBuffer>>();
const progressState = new Map<string, PreloadProgress>();
const listeners = new Map<string, Set<ProgressListener>>();

function emitProgress(url: string, state: PreloadProgress): void {
	progressState.set(url, state);
	listeners.get(url)?.forEach((cb) => cb(state));
}

export function getPreloadStatus(url: string): PreloadProgress {
	if (bufferCache.has(url)) {
		const size = bufferCache.get(url)!.byteLength;
		return {
			status: 'ready',
			loadedBytes: size,
			totalBytes: size,
			percent: 100,
		};
	}
	return (
		progressState.get(url) ?? {
			status: 'idle',
			loadedBytes: 0,
			totalBytes: 0,
			percent: 0,
		}
	);
}

export function subscribePreloadProgress(url: string, cb: ProgressListener): () => void {
	let set = listeners.get(url);
	if (!set) {
		set = new Set();
		listeners.set(url, set);
	}
	set.add(cb);
	cb(getPreloadStatus(url));
	return () => {
		set?.delete(cb);
	};
}

/**
 * Потоково загружает и кэширует бинарную 3D-модель (.glb) в память браузера,
 * не блокируя первичный рендер страницы и без повторной загрузки при открытии просмотра.
 */
export async function preloadGlb(url: string): Promise<ArrayBuffer> {
	const cached = bufferCache.get(url);
	if (cached) {
		emitProgress(url, {
			status: 'ready',
			loadedBytes: cached.byteLength,
			totalBytes: cached.byteLength,
			percent: 100,
		});
		return cached;
	}

	const existing = inflightRequests.get(url);
	if (existing) {
		return existing;
	}

	const task = (async () => {
		emitProgress(url, {
			status: 'loading',
			loadedBytes: 0,
			totalBytes: 0,
			percent: 0,
		});

		try {
			const response = await fetch(url, { cache: 'force-cache' });
			if (!response.ok) {
				throw new Error(`HTTP ${response.status}`);
			}

			const contentLengthHeader = response.headers.get('content-length');
			const totalBytes = contentLengthHeader ? Number.parseInt(contentLengthHeader, 10) : 0;

			if (!response.body) {
				const buf = await response.arrayBuffer();
				bufferCache.set(url, buf);
				emitProgress(url, {
					status: 'ready',
					loadedBytes: buf.byteLength,
					totalBytes: buf.byteLength,
					percent: 100,
				});
				return buf;
			}

			const reader = response.body.getReader();
			const chunks: Uint8Array[] = [];
			let loadedBytes = 0;

			while (true) {
				const { done, value } = await reader.read();
				if (done) break;
				if (value) {
					chunks.push(value);
					loadedBytes += value.byteLength;
					const percent = totalBytes > 0 ? Math.min(99, Math.round((loadedBytes / totalBytes) * 100)) : 50;
					emitProgress(url, {
						status: 'loading',
						loadedBytes,
						totalBytes,
						percent,
					});
				}
			}

			const merged = new Uint8Array(loadedBytes);
			let offset = 0;
			for (const chunk of chunks) {
				merged.set(chunk, offset);
				offset += chunk.byteLength;
			}

			const buffer = merged.buffer;
			bufferCache.set(url, buffer);
			emitProgress(url, {
				status: 'ready',
				loadedBytes: buffer.byteLength,
				totalBytes: buffer.byteLength,
				percent: 100,
			});
			return buffer;
		} catch (error) {
			const message = error instanceof Error ? error.message : 'Не удалось загрузить 3D-модель';
			emitProgress(url, {
				status: 'error',
				loadedBytes: 0,
				totalBytes: 0,
				percent: 0,
				error: message,
			});
			throw error;
		} finally {
			inflightRequests.delete(url);
		}
	})();

	inflightRequests.set(url, task);
	return task;
}

/**
 * Откладывает фоновую предзагрузку тяжёлой .glb модели до простоя браузера,
 * чтобы первый экран и анимации работали плавно без лагов.
 */
export function scheduleIdlePreload(url: string, delayMs = 1800): void {
	if (typeof window === 'undefined' || bufferCache.has(url) || inflightRequests.has(url)) {
		return;
	}

	const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
	if (conn?.saveData) {
		return;
	}

	const run = () => {
		void preloadGlb(url).catch(() => {
			/* Тихий фоновый прогрев — при открытии модалки ошибка покажется пользователю явно */
		});
	};

	const win = window as Window & {
		requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
	};

	if (typeof win.requestIdleCallback === 'function') {
		window.setTimeout(() => {
			win.requestIdleCallback(run, { timeout: 3500 });
		}, delayMs);
	} else {
		window.setTimeout(run, delayMs + 400);
	}
}
