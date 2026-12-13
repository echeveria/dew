# Dew (Rosa)

**Try it: https://dew.germanovy.eu**

Forecasts of potato late blight, grape downy mildew, rain, storms, frost and heat for chosen points on a map, plus windows for spraying and bee flight for beekeepers, with notifications on the phone. Made for Bulgaria. The app speaks Bulgarian and English, and is called Роса (Rosa, "dew") in Bulgarian.

<img src="docs/screenshot-phone.png" width="300" alt="Dew on a phone"> <img src="docs/screenshot-desktop.png" width="520" alt="Dew on a desktop">

**Dew is not a weather forecast.** It is a guide for farmers and gardeners: it watches the weather at the points on the map and tells you when it may harm the crops. Above all it warns of **potato late blight** and **grape downy mildew**, the two diseases of warm, wet spells, and also of heavy rain, storms, frost and heat, up to three days ahead. It also points out when the weather suits spraying, with or without bees in the air, and how many hours bees will fly.

A warning means conditions favour the disease, not that it will surely come. Use it to plan a look at the field or a spray, alongside your own eyes and local advice.

The app explains all of this itself: tap **Rosa ?** at the top left. It also opens by itself on the first visit.

## How to use it

1. **Look around the map.** Drag it, and zoom with two fingers or the wheel. Tap a point to see its warnings explained in words, the next hours and nine days ahead.
2. **Sign in with your email.** The **Sign in** button at the top right. You get a mail with a code, no password.
3. **Request your own point.** Tap **＋ Request a point**, move the map so the crosshair is on the field or vineyard, give it a name and pick the crops.
   - Potatoes and tomatoes bring potato blight warnings.
   - A vineyard brings downy and powdery mildew, grey mould and winter cold.
   - An orchard brings scab, fire blight and codling moth.
   - Potatoes, tomatoes, vegetables, an orchard and field crops bring time to water.
   - An apiary brings bee flight.
   - Rain, storm, frost, heat and the spraying windows apply to every point.
4. **Wait for approval.** The admin looks at the request. Once approved, Dew starts watching the weather there.
5. **Subscribe to notifications.** Open the point and mark what you grow there, say an apiary, vegetables and a vineyard, even if the point does not list them: you see everything for them. Then pick what to be notified about. Each new warning brings one notification.
6. **Put it on your phone.** From **Account** or the browser menu, add Dew as an app. On iPhone notifications work only that way: Share → *Add to Home Screen*.

### What is on the map

Each pin shows the weather and temperature right now. Its ring takes the colour of the most serious warning for the next three days:

| Pin | Meaning |
|---|---|
| 🟢 Green ring | No warnings in the next three days. |
| 🟠 Amber ring | Watch: something worth keeping an eye on. |
| 🔴 Red ring, pulsing | Warning: the conditions are there. |
| ⏳ Grey dashed ring | A requested point awaiting approval. |

Point names show once you zoom in. The button at the bottom right shows where you are.

## What it does

- **A map with pins.** Each pin shows the weather right now. Its ring has the colour of the most serious warning for the next three days.
- **Forecasts only for approved points.** A signed-in person requests a point by picking a place and its crops, and the admin approves it.
- **Details on tap.**
  - The warnings, explained in words.
  - Spraying windows for the days forecast hour by hour, by the weather alone and while bees stay home.
  - For an apiary, how many hours, and which, bees will fly over five days.
  - The next hours: temperature, rain, and humidity of 90 % or more.
  - Nine days ahead.
- **Notifications.**
  - Subscribe to a point, mark what you grow there yourself, and choose what about: blight, frost, a spraying window, bees flying again and so on.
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
| Frost | A minimum of 2 °C or less is a watch; 0 °C or less is a warning. Under a clear (cloud ≤ 30 %), calm (wind ≤ 2 m/s) night sky, 4 °C is a watch and 2 °C a warning, as the ground cools more than the air. |
| Grape powdery mildew | After the Gubler-Thomas index: days in a row with at least 6 hours on end at 21–30 °C. The second is a watch, the third a warning. April to September. |
| Grey mould (grapes) | A wet spell of 15 hours or more at a mean of 15–25 °C; 24 hours is a warning. May to October. |
| Winter cold (grapes) | A minimum of −15 °C or less is a watch, −18 °C a warning: dormant buds freeze. |
| Apple and pear scab | Mills' table, as revised by MacHardy and Gadoury: hours of wet leaves enough for a light infection at the spell's mean temperature are a watch, half as long again a warning. March to July. |
| Fire blight · *rough* | A simplified Maryblyt for April and May, taken as bloom: a mean of 15.6 °C or more, a wetting, and over three days 55 (watch) or 110 (warning) degree-hours above 18.3 °C. Accuracy is low: Dew does not know when the trees bloom. |
| Codling moth · *rough* | Degree-days above 10 °C (up to 31 °C) since 1 January: about 100 is first flight (a watch: hang traps), about 350, 960 and 1570 each generation's egg hatch (a warning). Accuracy is low: without a trap the start is a guess. Needs the year from 1 March. |
| Time to water · *rough* | Over the past 7 days evapotranspiration (FAO-56) outran the rain that counts (2 mm a day or more) by 25 mm (watch) or 40 mm (warning), and the next 3 days bring under 10 mm. April to September. Accuracy is low: it knows neither the crop, the soil, nor your watering. |

Wet leaves are hours with rain or humidity of 90 % or more; one dry hour does not end a spell. The kinds marked *rough* say so in the app too.
| Heat | A maximum of 32 °C or more is a watch; 35 °C or more is a warning. |

These are not warnings but chances, so they never colour a pin:

| Kind | Rule |
|---|---|
| Spraying window | The day's longest stretch of two hours or more between 5:00 and 22:00 with wind of 1 to 4 m/s, 8 to 25 °C, humidity of 40 % or more, no rain in the hour and under 0.2 mm in the four after it. Only for days forecast hour by hour; notified for tomorrow. |
| Spraying without bees | The same, in hours bees are not flying: for products harmful to them. |
| Bees fly again (apiary) | An hour of flight is daylight (sun 5° up), 12 °C or more, wind under 7 m/s, no rain or thunder. Notified on a day they fly after two whole days at home. |

The rules live in `core/src/alerts.ts`. A new kind of warning is one more entry there.

## How it is built

- `core/`: the MET Norway parser, the daily summary in Sofia time, the warning rules, and the shared texts.
- `server/`: Fastify 5 with `node:sqlite`. It handles magic-link sign-in, points, subscriptions and Web Push (VAPID keys are made on first start and kept in the database). Every 10 minutes it refreshes the forecasts, honouring MET Norway's `Expires` header, and sends each warning once.
- `web/`: React 19, Vite, Tailwind 4 and MapLibre with OpenFreeMap tiles. A service worker handles push and offline use.

The forecast comes from [MET Norway Locationforecast 2.0](https://api.met.no/) under CC BY 4.0. The season so far (daily temperatures, rain and evapotranspiration since 1 January, for codling moth and watering) comes from [Open-Meteo](https://open-meteo.com/) under CC BY 4.0, fetched twice a day per point.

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
