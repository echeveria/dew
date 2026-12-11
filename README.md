# Роса · Rosa

Прогноза за мана по картофите и лозята, дъжд, буря, слана и жега за избрани точки на картата, с известия на телефона.
Forecasts of potato blight, grape downy mildew, rain, storms, frost and heat for chosen points on a map, with notifications on the phone.

<img src="docs/screenshot-phone.png" width="300" alt="Rosa on a phone"> <img src="docs/screenshot-desktop.png" width="520" alt="Rosa on a desktop">

## Какво прави

- **Карта с пинове.** Всеки пин показва времето сега, а цветът на рамката е най-сериозното предупреждение за следващите три дни.
- **Прогноза само за одобрени точки.** Влязъл потребител заявява точка, като посочи място и култури. Администраторът я одобрява.
- **Подробности при докосване.** Предупрежденията, обяснени с думи, часовете напред (температура, дъжд, влажност ≥90 %) и девет дни напред.
- **Известия.** Абонираш се за точка и избираш за какво (мана, дъжд, буря…). Известията са Web Push, а на iPhone работят, след като Роса е добавена на началния екран.
- **Вход само с имейл.** Без парола: получаваш връзка, която важи 30 минути.
- **Двуезично.** Български и английски, включително известията.
- **Инсталира се като приложение (PWA)** и се отваря и без връзка.

### Модели

| Вид | Правило |
|---|---|
| Мана по картофите | Критерии на Хътън: минимум ≥10 °C и ≥6 ч. влажност ≥90 %. Вторият пореден такъв ден е „опасност“. |
| Мана по лозата | Правило 3–10: средна температура ≥10 °C и ≥10 мм дъжд за денонощие-две, от април до август. |
| Дъжд | ≥5 мм е „внимание“, ≥20 мм е „опасност“. |
| Буря | Гръмотевици или пориви ≥15 м/с. Гръмотевици с дъжд или пориви ≥20 м/с са „опасност“. |
| Слана | Минимум ≤2 °C е „внимание“, ≤0 °C е „опасност“. |
| Жега | Максимум ≥32 °C е „внимание“, ≥35 °C е „опасност“. |

Правилата са в `core/src/alerts.ts`. Нов вид предупреждение е още един запис там.

## How it is built

- `core/`: the MET Norway parser, the daily summary in Sofia time, the warning rules, and the shared texts.
- `server/`: Fastify 5 with `node:sqlite`. It handles magic-link sign-in, points, subscriptions and Web Push (VAPID keys are made on first start and kept in the database). Every 10 minutes it refreshes the forecasts, honouring MET Norway's `Expires` header, and sends each warning once.
- `web/`: React 19, Vite, Tailwind 4 and MapLibre with OpenFreeMap tiles. A service worker handles push and offline use.

The forecast comes from [MET Norway Locationforecast 2.0](https://api.met.no/) under CC BY 4.0.

## Running it

```sh
npm install
npm test                       # core and server tests
ROSA_CONTACT="you@example.org" ROSA_ADMINS="you@example.org" npm run dev
```

The app opens at http://localhost:5174. In development the sign-in link is printed in the server log and also shown in the app.

In production, run `npm run build`, then `npm start`. A single process serves the API and the built app on port 3002. Push notifications need HTTPS.

| Variable | Meaning |
|---|---|
| `ROSA_CONTACT` | An email or URL. MET Norway and Web Push both require one. |
| `ROSA_ADMINS` | The emails that approve points, separated by commas. |
| `ROSA_PUBLIC_URL` | The public address, used for links in mail and notifications. |
| `ROSA_SMTP`, `ROSA_MAIL_FROM` | Outgoing mail, for example `smtp://user:pass@host:587`. Without them, mail is only logged. |
| `ROSA_DB`, `PORT`, `HOST` | The database file, and where the server listens. |

### Dokploy

1. Create a **Docker Compose** service from this repository. It builds the `Dockerfile` through `docker-compose.yml`.
2. In **Environment**, set `ROSA_PUBLIC_URL`, `ROSA_CONTACT`, `ROSA_ADMINS`, and for mail `ROSA_SMTP` and `ROSA_MAIL_FROM` (see `.env.example`).
3. In **Domains**, point your domain at service `rosa`, port `3002`, with HTTPS on. Push notifications need HTTPS.
4. Deploy. The database, including the push keys, lives in the `rosa-data` volume. Back it up: new keys would cut off every phone that is already subscribed.

## License

AGPL-3.0-or-later. Anyone who runs a changed copy for others must publish their changes.
