# SWTOR · GTN Planner

Калькулятор прибыльности профессий спутников для [GTN](https://swtor.jedipedia.net/en/galactic-trade-network). Данные и иконки предоставляет [Jedipedia](https://swtor.jedipedia.net/en/crew-skills). Неофициальное приложение.

Для локальной разработки нужны Node.js 24 и pnpm 11.25.0.

```sh
pnpm install --frozen-lockfile
node catalog.mjs
pnpm dev
```

Команды `pnpm test` и `pnpm build` проверяют расчёты и собирают статический сайт в dist. В Settings → Pages выберите GitHub Actions. Каталог пересобирается при публикации. Основу сборки и кэширования предоставил [предыдущий проект](https://github.com/Xisray/swtor-crew-calculator).
