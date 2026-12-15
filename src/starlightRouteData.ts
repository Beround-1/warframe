import { defineRouteMiddleware } from '@astrojs/starlight/route-data';
import { withBase } from './utils/url';

export const onRequest = defineRouteMiddleware((context) => {
	const { hero } = context.locals.starlightRoute.entry.data;

	if (hero?.actions?.length) {
		for (const action of hero.actions) {
			action.link = withBase(action.link);
		}
	}
});
