# Конфигуратор ночника

Концепт для вымышленного магазина «Лумека». Покупатель собирает ночник в 3D, видит цену и отправляет заявку.

## Что менять

- Цвета, дерево, цены и длина надписи: `core/config.mjs`. Страница подстроится сама.
- Приём заявок: адрес в `config.js` в корне репозитория (`leadEndpoint`). Пока он пустой, заявки попадают в учебную CRM в браузере.

## Сборка

Нужны Node.js и пакеты `three` и `esbuild`:

```
npm i three@0.170 esbuild
npx esbuild cases/configurator/app/main.mjs --bundle --minify --format=esm --outfile=cases/configurator/app/bundle.js
```

Модель `whale.bin` делает `studio/3d/export_web.py`.

## Проверки

`node --test cases/configurator/tests/config.test.mjs`: 10 проверок.
