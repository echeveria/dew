# Dew (Rosa)

**Try it: https://dew.germanovy.eu**

Forecasts of potato late blight, grape downy mildew, rain, storms, frost and heat for chosen points on a map, with notifications on the phone. Made for Bulgaria. The app speaks Bulgarian and English, and is called Роса (Rosa, "dew") in Bulgarian.

<img src="docs/screenshot-phone.png" width="300" alt="Dew on a phone"> <img src="docs/screenshot-desktop.png" width="520" alt="Dew on a desktop">

## What it does

- **A map with pins.** Each pin shows the weather right now. Its ring has the colour of the most serious warning for the next three days.
- **Forecasts only for approved points.** A signed-in person requests a point by picking a place and its crops, and the admin approves it.
- **Details on tap.**
  - The warnings, explained in words.
  - The next hours: temperature, rain, and humidity of 90 % or more.
  - Nine days ahead.
- **Notifications.**
  - Subscribe to a point and choose what about: blight, rain, storm and so on.
  - They arrive by Web Push.
  - On iPhone they work once the app is added to the home screen.
- **Sign-in by email only.** No password: you get a link that works for 30 minutes.
- **Bilingual.** Bulgarian and English, notifications included.
- **Installable as an app (PWA).** It also opens without a connection.

### Models

| Kind | Rule |
|---|---|
| Potato blight | Hutton criteria: a minimum of at least 10 °C and at least 6 hours of humidity at 90 % or more. The second such day in a row is a warning. |
| Grape downy mildew | The 3-10 rule: a mean of at least 10 °C and at least 10 mm of rain over a day or two, April to August. |
| Rain | 5 mm or more is a watch; 20 mm or more is a warning. |
| Storm | Thunder, or gusts of 15 m/s or more, is a watch. Thunder with rain, or gusts of 20 m/s or more, is a warning. |
| Frost | A minimum of 2 °C or less is a watch; 0 °C or less is a warning. |
| Heat | A maximum of 32 °C or more is a watch; 35 °C or more is a warning. |

The rules live in `core/src/alerts.ts`. A new kind of warning is one more entry there.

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
| `RESEND_API_KEY` | A [Resend](https://resend.com) API key for the sign-in mail. Without it, mail is only logged. (`ROSA_SMTP=smtp://user:pass@host:587` works instead.) |
| `ROSA_MAIL_FROM` | The sender, on a domain verified in Resend, e.g. `Dew <noreply@example.org>`. |
| `ROSA_DB`, `PORT`, `HOST` | The database file, and where the server listens. |

### Dokploy

1. Create a **Docker Compose** service from this repository. It builds the `Dockerfile` through `docker-compose.yml`.
2. In **Environment**, set `ROSA_PUBLIC_URL`, `ROSA_CONTACT`, `ROSA_ADMINS`, `RESEND_API_KEY` and `ROSA_MAIL_FROM` (see `.env.example`).
3. In **Domains**, point your domain at service `rosa`, port `3002`, with HTTPS on. Push notifications need HTTPS.
4. Deploy. The database, including the push keys, lives in the `rosa-data` volume. Back it up: new keys would cut off every phone that is already subscribed.

## License

AGPL-3.0-or-later. Anyone who runs a changed copy for others must publish their changes.
