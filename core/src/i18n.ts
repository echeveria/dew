import type { Alert, Crop, KindId } from './alerts.ts'

// The words the server and the app share: the kinds of warning, the crops,
// and the sentence a notification carries. The app's own interface texts
// are in web/src/texts.ts.

export type Lang = 'bg' | 'en'
export const LANGS: readonly Lang[] = ['bg', 'en']

interface Shared {
  kinds: Record<KindId, { name: string; about: string }>
  crops: Record<Crop, string>
  levels: { 1: string; 2: string }
  alert(alert: Alert): string
}

const bg: Shared = {
  kinds: {
    blight: { name: 'Мана по картофите', about: 'Критерии на Хътън: два поредни дни с минимум ≥10 °C и поне 6 часа влажност ≥90 %.' },
    downy: { name: 'Мана по лозата', about: 'Правилото 3–10: средна температура ≥10 °C и ≥10 мм дъжд за денонощие-две (април–август).' },
    powdery: { name: 'Брашнеста мана по лозата', about: 'По индекса на Гублер–Томас: поредни дни с поне 6 часа подред при 21–30 °C. Вторият ден е внимание, третият – опасност (април–септември).' },
    botrytis: { name: 'Сиво гниене по лозата', about: 'Поне 15 часа мокри листа и гроздове при средно 15–25 °C; 24 часа е опасност (май–октомври).' },
    wintercold: { name: 'Зимен студ по лозата', about: 'Минимум до −15 °C е внимание, до −18 °C е опасност: измръзват зимуващите пъпки.' },
    scab: { name: 'Струпясване по ябълката и крушата', about: 'Таблицата на Милс: колко часа листата стоят мокри при каква температура, за да се заразят. Март–юли.' },
    codling: { name: 'Ябълков плодов червей', about: 'Сума на температурите над 10 °C от 1 януари: около 100 °C·дни започва летежът (време за капани), около 350, 960 и 1570 се излюпват гъсениците на всяко поколение (време за пръскане). Точността е ниска: без капан началото е предположение, а летежите се местят с мястото и годината. Нужни са данни от 1 март.' },
    irrigation: { name: 'Време за поливане', about: 'За последните 7 дни изпарението е надминало дъжда с над 25 мм (внимание) или 40 мм (опасност), а в следващите 3 дни не се очакват 10 мм. Април–септември. Точността е ниска: не знае културата, почвата и дали вече си поливал.' },
    fireblight: { name: 'Огнен пригор', about: 'Опростен модел Maryblyt за април и май: средно ≥15,6 °C, намокряне и натрупана топлина над 18,3 °C. Точността е ниска: Роса не знае кога точно цъфтят дърветата, а без цвят няма заразяване.' },
    rain: { name: 'Дъжд', about: 'Над 5 мм за деня; над 20 мм е силен дъжд.' },
    storm: { name: 'Буря', about: 'Гръмотевици или пориви на вятъра над 15 м/с.' },
    frost: { name: 'Слана', about: 'Минимална температура до 2 °C; до 0 °C е сигурна слана. При ясна и тиха нощ и до 4 °C, защото земята изстива повече от въздуха.' },
    heat: { name: 'Жега', about: 'Максимална температура над 32 °C.' },
    bees: { name: 'Пчелите летят отново', about: 'Ден, в който пчелите ще летят след поне два дни без полет: светло, над 12 °C, вятър под 7 м/с, без дъжд.' },
    spray: { name: 'Прозорец за пръскане', about: 'Най-дългият прозорец за утре: вятър 1–4 м/с, 8–25 °C, влажност над 40 %, без дъжд 4 часа след това.' },
    spraybees: { name: 'Пръскане без пчели', about: 'Същият прозорец, но само в часове, когато пчелите не летят.' }
  },
  crops: { potato: 'картофи', tomato: 'домати', grape: 'лозе', orchard: 'овощна градина', vegetables: 'зеленчуци', field: 'полски култури', apiary: 'пчелин' },
  levels: { 1: 'внимание', 2: 'опасност' },
  alert(alert) {
    const f = alert.facts
    switch (alert.kind) {
      case 'blight': return f.period
        ? `Период на Хътън: ${f.wetHours} ч. влажност ≥90 % при минимум ${f.tempMin.toFixed(0)} °C, втори пореден ден.`
        : `Ден с условия за мана: ${f.wetHours} ч. влажност ≥90 % при минимум ${f.tempMin.toFixed(0)} °C.`
      case 'downy': return `${f.rain} мм дъжд за денонощие-две при средно ${f.tempMean} °C: условия за първично заразяване.`
      case 'rain': return `${f.rain} мм дъжд.`
      case 'storm': return f.thunder ? `Гръмотевици, пориви до ${f.gust} м/с.` : `Пориви до ${f.gust} м/с.`
      case 'frost': return f.ground
        ? `Минимум ${f.tempMin.toFixed(0)} °C, но нощта е ясна и тиха: земята може да замръзне.`
        : `Минимум ${f.tempMin.toFixed(0)} °C.`
      case 'wintercold': return `Минимум ${f.tempMin.toFixed(0)} °C: опасност за зимуващите пъпки.`
      case 'scab': return `${f.hours} ч. мокри листа при средно ${f.temp} °C (нужни са около ${f.needed} ч.): условия за заразяване.`
      case 'powdery': return `${f.days} поредни дни с поне 6 часа при 21–30 °C.`
      case 'botrytis': return `${f.hours} ч. мокро при средно ${f.temp} °C.`
      case 'codling': return [
        `Сумата на температурите стига ${f.sum} °C·дни: вероятно започва летежът. Сложи капани, за да провериш.`,
        `Сумата на температурите стига ${f.sum} °C·дни: вероятно се излюпва първото поколение. Приблизително: провери с капан.`,
        `Сумата на температурите стига ${f.sum} °C·дни: вероятно се излюпва второто поколение. Приблизително: провери с капан.`,
        `Сумата на температурите стига ${f.sum} °C·дни: вероятно се излюпва третото поколение. Приблизително: провери с капан.`
      ][f.stage] ?? ''
      case 'irrigation': return `За 7 дни изпарението е надминало дъжда с ${f.deficit} мм, а в следващите 3 дни се очакват ${f.coming} мм. Приблизително: провери почвата.`
      case 'fireblight': return `Средно ${f.tempMean} °C, намокряне и ${f.heat} градусочаса над 18,3 °C за три дни. Приблизително: важи само ако дърветата цъфтят.`
      case 'heat': return `Максимум ${f.tempMax.toFixed(0)} °C.`
      case 'bees': return f.exact
        ? `След ${f.still} дни без полет пчелите ще летят ${f.hours} ч., от ${f.from} до ${f.to} ч.`
        : `След ${f.still} дни без полет пчелите вероятно ще летят.`
      case 'spray': return `Прозорец за пръскане от ${f.from} до ${f.to} ч. (${f.hours} ч.).`
      case 'spraybees': return `Може да пръскаш, докато пчелите не летят: от ${f.from} до ${f.to} ч. (${f.hours} ч.).`
    }
  }
}

const en: Shared = {
  kinds: {
    blight: { name: 'Potato blight', about: 'Hutton criteria: two days in a row with a minimum of 10 °C or more and at least 6 hours of humidity at 90 % or more.' },
    downy: { name: 'Grape downy mildew', about: 'The 3-10 rule: a mean of 10 °C or more and 10 mm of rain or more over a day or two (April to August).' },
    powdery: { name: 'Grape powdery mildew', about: 'After the Gubler-Thomas index: days in a row with at least 6 hours on end at 21–30 °C. The second day is a watch, the third a warning (April to September).' },
    botrytis: { name: 'Grey mould on grapes', about: 'At least 15 hours of wet leaves and bunches at a mean of 15–25 °C; 24 hours is a warning (May to October).' },
    wintercold: { name: 'Winter cold in the vineyard', about: 'A minimum of −15 °C or less is a watch, −18 °C a warning: the dormant buds freeze.' },
    scab: { name: 'Apple and pear scab', about: "Mills' table: how long leaves must stay wet at a given temperature to be infected. March to July." },
    codling: { name: 'Codling moth', about: 'Degree-days above 10 °C since 1 January: around 100 the moths fly (time for traps), around 350, 960 and 1570 each generation hatches (time to spray). Accuracy is low: without a trap the start is a guess, and flights shift with the place and the year. Needs data from 1 March.' },
    irrigation: { name: 'Time to water', about: 'Over the past 7 days evapotranspiration has outrun the rain by more than 25 mm (a watch) or 40 mm (a warning), and the next 3 days bring less than 10 mm. April to September. Accuracy is low: it knows neither the crop, the soil, nor whether you have watered.' },
    fireblight: { name: 'Fire blight', about: 'A simplified Maryblyt for April and May: a mean of 15.6 °C or more, a wetting, and heat gathered above 18.3 °C. Accuracy is low: Rosa does not know when the trees bloom, and without blossoms there is no infection.' },
    rain: { name: 'Rain', about: 'Over 5 mm in a day; over 20 mm is heavy rain.' },
    storm: { name: 'Storm', about: 'Thunder, or gusts over 15 m/s.' },
    frost: { name: 'Frost', about: 'A minimum of 2 °C or less; 0 °C or less is certain frost. On a clear, calm night 4 °C already, as the ground cools more than the air.' },
    heat: { name: 'Heat', about: 'A maximum over 32 °C.' },
    bees: { name: 'Bees fly again', about: 'A day bees will fly after at least two days without: daylight, over 12 °C, wind below 7 m/s, no rain.' },
    spray: { name: 'Spraying window', about: "Tomorrow's longest window: wind 1–4 m/s, 8–25 °C, humidity over 40 %, no rain for 4 hours after." },
    spraybees: { name: 'Spraying without bees', about: 'The same window, in hours bees are not flying only.' }
  },
  crops: { potato: 'potatoes', tomato: 'tomatoes', grape: 'vineyard', orchard: 'orchard', vegetables: 'vegetables', field: 'field crops', apiary: 'apiary' },
  levels: { 1: 'watch', 2: 'warning' },
  alert(alert) {
    const f = alert.facts
    switch (alert.kind) {
      case 'blight': return f.period
        ? `Hutton period: ${f.wetHours} h of humidity at 90 % or more with a minimum of ${f.tempMin.toFixed(0)} °C, the second day in a row.`
        : `A blight day: ${f.wetHours} h of humidity at 90 % or more with a minimum of ${f.tempMin.toFixed(0)} °C.`
      case 'downy': return `${f.rain} mm of rain over a day or two at a mean of ${f.tempMean} °C: conditions for primary infection.`
      case 'rain': return `${f.rain} mm of rain.`
      case 'storm': return f.thunder ? `Thunder, gusts up to ${f.gust} m/s.` : `Gusts up to ${f.gust} m/s.`
      case 'frost': return f.ground
        ? `A minimum of ${f.tempMin.toFixed(0)} °C, but the night is clear and calm: the ground may freeze.`
        : `A minimum of ${f.tempMin.toFixed(0)} °C.`
      case 'wintercold': return `A minimum of ${f.tempMin.toFixed(0)} °C: a danger to the dormant buds.`
      case 'scab': return `${f.hours} h of wet leaves at a mean of ${f.temp} °C (about ${f.needed} h are needed): conditions for infection.`
      case 'powdery': return `${f.days} days in a row with at least 6 hours at 21–30 °C.`
      case 'botrytis': return `${f.hours} h wet at a mean of ${f.temp} °C.`
      case 'codling': return [
        `Degree-days reach ${f.sum}: the moths probably start to fly. Hang traps to check.`,
        `Degree-days reach ${f.sum}: the first generation probably hatches. Rough: check with a trap.`,
        `Degree-days reach ${f.sum}: the second generation probably hatches. Rough: check with a trap.`,
        `Degree-days reach ${f.sum}: the third generation probably hatches. Rough: check with a trap.`
      ][f.stage] ?? ''
      case 'irrigation': return `Over 7 days evapotranspiration has outrun the rain by ${f.deficit} mm, and the next 3 days bring ${f.coming} mm. Rough: check the soil.`
      case 'fireblight': return `A mean of ${f.tempMean} °C, a wetting and ${f.heat} degree-hours above 18.3 °C over three days. Rough: it holds only if the trees are in bloom.`
      case 'heat': return `A maximum of ${f.tempMax.toFixed(0)} °C.`
      case 'bees': return f.exact
        ? `After ${f.still} days without flight, bees will fly ${f.hours} h, from ${f.from}:00 to ${f.to}:00.`
        : `After ${f.still} days without flight, bees will probably fly.`
      case 'spray': return `A window for spraying from ${f.from}:00 to ${f.to}:00 (${f.hours} h).`
      case 'spraybees': return `You can spray while bees stay home: from ${f.from}:00 to ${f.to}:00 (${f.hours} h).`
    }
  }
}

export const SHARED: Record<Lang, Shared> = { bg, en }

export function isLang(value: unknown): value is Lang {
  return value === 'bg' || value === 'en'
}

const locales: Record<Lang, string> = { bg: 'bg-BG', en: 'en-GB' }

/** "Thursday 12 June" in the language, for a YYYY-MM-DD date. */
export function dayName(date: string, lang: Lang, style: 'long' | 'short' = 'long'): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Intl.DateTimeFormat(locales[lang], { weekday: style, day: 'numeric', month: style === 'long' ? 'long' : 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(y, m - 1, d)))
}

export function locale(lang: Lang): string {
  return locales[lang]
}
