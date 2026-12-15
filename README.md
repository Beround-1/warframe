# Warframe Wiki (Astro + Starlight)

Статический русскоязычный вики-сайт по вселенной **Warframe**, созданный на базе **Astro** и темы **Starlight** с автоматической публикацией на **GitHub Pages**.

## Локальная разработка

```bash
npm install
npm run dev
```

Проверка типов и production-сборка:

```bash
npm run check
npm run build
npm run preview
```

## Настройка под ваш репозиторий GitHub

В файле `astro.config.mjs` заданы переменные `GITHUB_USERNAME` и `REPO_NAME`:

- Для проектного сайта (`https://<username>.github.io/<repo>/`) путь `base` выставляется как `/${REPO_NAME}`.
- Если репозиторий называется `<username>.github.io`, путь `base` автоматически устанавливается в `'/'`.
- При сборке через GitHub Actions значения также автоматически подхватываются из `GITHUB_REPOSITORY_OWNER` и `GITHUB_REPOSITORY`.

## Публикация на GitHub Pages

1. В настройках репозитория на GitHub перейдите в **Settings → Pages**.
2. В разделе **Build and deployment** в выпадающем списке **Source** выберите **GitHub Actions**.
3. Сделайте push в ветку `main` — запустится workflow `.github/workflows/deploy.yml`.
