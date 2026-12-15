/**
 * Добавляет настроенный `base` из astro.config.mjs к внутренним корневым ссылкам,
 * чтобы переходы корректно работали как при `base: '/'`, так и при публикации
 * в подпапку вида `https://<username>.github.io/<repo>/`.
 */
export function withBase(path: string): string {
	if (/^(?:[a-z]+:)?\/\//i.test(path) || path.startsWith('#')) {
		return path;
	}

	const base = import.meta.env.BASE_URL.replace(/\/+$/, '');
	const normalized = path.startsWith('/') ? path : `/${path}`;

	if (base && (normalized === base || normalized.startsWith(`${base}/`))) {
		return normalized;
	}

	const cleanPath = normalized.replace(/^\/+/, '');
	return cleanPath ? `${base}/${cleanPath}` : `${base}/`;
}
