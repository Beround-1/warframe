// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import react from '@astrojs/react';

// Local preview by default. A deployed build must use the same origin as its data API.
const GITHUB_USERNAME = process.env.GITHUB_REPOSITORY_OWNER || 'Beround-1';
const REPO_NAME = process.env.GITHUB_REPOSITORY?.split('/')[1] || 'warframe';

const site = process.env.SITE_URL || 'http://127.0.0.1:' + (process.env.PORT || 4521);
const base = process.env.BASE_PATH || '/';
const repoUrl = `https://github.com/${GITHUB_USERNAME}/${REPO_NAME}`;

// https://astro.build/config
export default defineConfig({
	site,
	base,
	vite: { server: { proxy: { '/api/tenno': 'http://127.0.0.1:' + (process.env.PORT || 4521) } } },
	integrations: [
		react(),
		starlight({
			title: 'Warframe Wiki',
			description:
				'Русскоязычная энциклопедия Тэнно: гайды для новичков, разбор варфреймов, основы моддинга и карта Системы Источника.',
			defaultLocale: 'root',
			locales: {
				root: {
					label: 'Русский',
					lang: 'ru',
				},
			},
			logo: {
				src: './src/assets/logo-emblem.svg',
				alt: 'Warframe Wiki',
			},
			favicon: '/favicon.svg',
			social: [
				{
					icon: 'github',
					label: 'GitHub',
					href: repoUrl,
				},
			],
			editLink: {
				baseUrl: `${repoUrl}/edit/tenno-os/today/`,
			},
			lastUpdated: true,
			customCss: [
				'@fontsource-variable/exo-2',
				'@fontsource/orbitron/600.css',
				'@fontsource/orbitron/700.css',
				'@fontsource-variable/inter',
				'@fontsource-variable/jetbrains-mono',
				'./src/styles/warframe.css',
			],
			components: {
				ThemeProvider: './src/components/ThemeProvider.astro',
				ThemeSelect: './src/components/ThemeSelect.astro',
				Footer: './src/components/Footer.astro',
			},
			routeMiddleware: './src/starlightRouteData.ts',
			sidebar: [
				{
					label: 'Главная и Кодекс',
					items: [
						{
							label: 'Сегодня',
							link: '/',
						},
						{
							label: 'Звёздная карта',
							link: '/star-chart/',
						},
						{
							label: 'Арсенал',
							link: '/arsenal/',
						},
						{
							label: 'Кодекс Вики',
							slug: 'wiki',
							badge: { text: 'Обзор', variant: 'note' },
						},
					],
				},
				{
					label: 'Введение',
					items: [
						{
							label: 'Руководство для новичков',
							slug: 'intro/new-player-guide',
							badge: { text: 'Старт', variant: 'tip' },
						},
					],
				},
				{
					label: 'Варфреймы',
					items: [
						{
							label: 'Excalibur (Экскалибур)',
							link: '/warframes/excalibur/',
							badge: { text: 'Главный', variant: 'caution' },
						},
						{
							label: 'Mag (Мэг)',
							link: '/warframes/mag/',
						},
						{
							label: 'Volt (Вольт)',
							link: '/warframes/volt/',
						},
					],
				},
				{
					label: 'Оружие и моды',
					items: [
						{
							label: 'Основы моддинга и урона',
							slug: 'arsenal/modding-basics',
						},
					],
				},
				{
					label: 'Торговец, Ивенты и Ротации',
					items: [
						{
							label: "Торговец Бездны (Баро Ки'Тиир)",
							slug: 'trader/baro-ki-teer',
							badge: { text: 'Бездна', variant: 'tip' },
						},
						{
							label: 'Ивенты и Ночная Волна',
							slug: 'events/active-events',
						},
					],
				},
				{
					label: 'Миры и активности',
					items: [
						{
							label: 'Ротация планет и циклы',
							slug: 'worlds/planet-rotations',
						},
						{
							label: 'Звёздная карта и открытые миры',
							slug: 'worlds/star-chart-and-open-worlds',
						},
					],
				},
			],
		}),
	],
});
