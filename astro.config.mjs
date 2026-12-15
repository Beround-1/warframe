// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

// Укажите ваш логин GitHub и название репозитория для публикации на GitHub Pages.
// При деплое через GitHub Actions значения подставляются автоматически из окружения CI.
// При использовании пользовательского домена (public/CNAME) сайт публикуется в корне '/'.
const GITHUB_USERNAME = process.env.GITHUB_REPOSITORY_OWNER || 'iDominiqe';
const REPO_NAME = process.env.GITHUB_REPOSITORY?.split('/')[1] || 'warframe';

const site = 'https://warframe.idominiqe.com';
const base = '/';
const repoUrl = `https://github.com/${GITHUB_USERNAME}/${REPO_NAME}`;

// https://astro.build/config
export default defineConfig({
	site,
	base,
	integrations: [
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
				baseUrl: `${repoUrl}/edit/main/`,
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
							label: 'Главная витрина',
							link: '/',
						},
					{
						label: 'Сегодня',
						slug: 'today',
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
