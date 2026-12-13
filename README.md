# interior-generator

## Перевірки

Використовуйте Node.js 24. Після клонування виконайте `npm ci`, щоб встановити залежності й увімкнути Husky. Перед комітом lint-staged перевіряє підготовлені файли.

Команда `npm run check` запускає ESLint, Stylelint, Prettier і TypeScript для проєкту. Після додавання скриптів `test` і `build` вона запускатиме їх також. Для тестів використовуйте одноразовий запуск без watch.

GitHub Actions запускає завдання `check` для push, pull request і merge group. Адміністратор репозиторію має зробити його обов'язковим для злиття в main.
