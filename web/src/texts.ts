import { useSyncExternalStore } from 'react'
import { SHARED, isLang, type Lang } from '../../core/src/i18n.ts'

// Every word of the interface, per language. The warnings' names and
// sentences are in core/src/i18n.ts, shared with the server.

const bg = {
  appName: 'Роса',
  tagline: 'Прогноза за мана, дъжд и слана за твоите ниви и лозя',
  signIn: 'Вход',
  account: 'Профил',
  close: 'Затвори',
  cancel: 'Отказ',
  save: 'Запази',
  loading: 'Зарежда…',
  offline: 'Няма връзка със сървъра.',
  // map
  addPoint: 'Заяви точка',
  addPointAdmin: 'Добави точка',
  pickHint: 'Премести картата така, че мерникът да е върху мястото',
  pickHere: 'Тук',
  pending: 'чака одобрение',
  rejected: 'отказана',
  noRisk: 'Без предупреждения в следващите дни',
  // point
  today: 'Днес',
  tomorrow: 'Утре',
  nextHours: 'Следващите часове',
  nextDays: 'Следващите дни',
  warnings: 'Предупреждения',
  noWarnings: 'Няма предупреждения за следващите дни.',
  rain: 'Дъжд',
  wind: 'Вятър',
  humidity: 'Влажност',
  wetHours: 'ч. влажно',
  mm: 'мм',
  ms: 'м/с',
  crops: 'Култури',
  noForecast: 'Прогнозата още се изтегля. Опитай след малко.',
  pendingInfo: 'Точката чака одобрение. Щом я одобрят, ще има прогноза за нея.',
  withdraw: 'Оттегли заявката',
  forecastBy: 'Прогноза:',
  sourceCode: 'Отворен код в GitHub',
  updated: 'обновена',
  // subscriptions
  notifyMe: 'Известия за тази точка',
  notifyAbout: 'Изпращай ми известие за:',
  myCrops: 'Какво отглеждаш тук?',
  myCropsHint: 'Отбележи всичко, което имаш тук: ще видиш предупрежденията за него и сам ще избереш за кои да получаваш известия. Тези с отметка ✓ са отбелязани на самата точка.',
  bees: 'Полет на пчелите',
  beesNone: 'не летят',
  beesLikely: 'вероятно летят',
  beesLikelyNot: 'вероятно не летят',
  beesHint: 'Светло, над 12 °C, вятър под 7 м/с, без дъжд. По часове за първите 2–3 дни, след това приблизително.',
  spraying: 'Пръскане',
  sprayAny: 'по времето',
  sprayNoBees: 'без пчели',
  sprayNone: 'няма прозорец',
  sprayHint: 'Най-дългият прозорец за деня: вятър 1–4 м/с, 8–25 °C, влажност над 40 %, без дъжд 4 часа след това. „Без пчели“: само в часове, когато пчелите не летят.',
  hoursShort: 'ч.',
  season: 'Сезонът досега',
  seasonDegreeDays: 'Сума на температурите над 10 °C от 1 януари',
  seasonDegreeUnit: '°C·дни',
  codlingStage: { before: 'преди летежа на ябълковия плодов червей', flight: 'летеж на ябълковия плодов червей', hatch1: 'излюпване, 1-во поколение', hatch2: 'излюпване, 2-ро поколение', hatch3: 'излюпване, 3-то поколение' } as Record<string, string>,
  seasonBalance: 'Воден баланс за 7 дни (дъжд минус изпарение)',
  seasonNote: 'Приблизително: дневни данни от Open-Meteo от %1. Не знае почвата, сорта и капаните ти, затова точността е ниска.',
  rough: 'приблизително',
  subscribed: 'Абониран си',
  subscribe: 'Абонирай се',
  signInToSubscribe: 'Влез с имейла си, за да получаваш известия.',
  pushOff: 'Известията на това устройство са изключени.',
  pushOn: 'Включи известията',
  pushBlocked: 'Браузърът е спрял известията за Роса. Разреши ги от настройките на сайта.',
  pushIos: 'На iPhone известията работят, след като добавиш Роса на началния екран: Сподели → „Добави към началния екран“.',
  pushUnsupported: 'Този браузър не поддържа известия.',
  pushReady: 'Известията на това устройство са включени.',
  pushTest: 'Изпрати пробно',
  // account
  emailLabel: 'Имейл',
  emailHint: 'Ще ти пратим код за вход. Без парола.',
  sendLink: 'Изпрати връзка',
  linkSent: 'Провери пощата си: изпратихме връзка за вход.',
  codeSent: 'Изпратихме ти писмо с 6-цифрен код.',
  codeLabel: 'Код от писмото',
  otherEmail: 'Друг имейл или ново писмо',
  devLink: 'Влез сега',
  devNoMail: 'Режим за разработка: писмо не се праща. Кодът е',
  signedInAs: 'Влязъл си като',
  signOut: 'Изход',
  language: 'Език',
  mySubscriptions: 'Моите абонаменти',
  noSubscriptions: 'Още нямаш абонаменти. Отвори точка на картата и се абонирай.',
  myRequests: 'Моите заявки',
  install: 'Инсталирай приложението',
  signingIn: 'Влизане…',
  signedIn: 'Влезе успешно.',
  noCookie: 'Входът мина, но браузърът не запази сесията. Отвори връзката в Chrome или Safari, не във вградения браузър на пощата.',
  badLink: 'Връзката е изтекла или вече е използвана. Поискай нова.',
  // request form
  newPoint: 'Нова точка',
  editPoint: 'Промени точката',
  edit: 'Промени',
  saved: 'Запазено.',
  cropsHint: 'Културите решават какви предупреждения има: картофи и домати носят мана по картофите; лозето – мана, брашнеста мана, сиво гниене и зимен студ; овощната градина – струпясване и огнен пригор; пчелинът – полета на пчелите.',
  name: 'Име',
  namePlaceholder: 'напр. Лозето в Брестник',
  note: 'Бележка (по желание)',
  send: 'Изпрати',
  requestSent: 'Заявката е изпратена. Ще се появи на картата, щом я одобрят.',
  pointAdded: 'Точката е добавена.',
  // admin
  admin: 'Администрация',
  adminOnly: 'Това е само за администратора. Влез с имейла, който е в ROSA_ADMINS.',
  pendingPoints: 'Чакат одобрение',
  allPoints: 'Всички точки',
  approve: 'Одобри',
  reject: 'Откажи',
  remove: 'Изтрий',
  showOnMap: 'На картата',
  requestedBy: 'Заявена от',
  confirmRemove: 'Да изтрия ли точката и абонаментите за нея?',
  nothingPending: 'Няма чакащи заявки.',
  about: {
    title: 'Какво е Роса',
    help: 'Как работи',
    notForecast: 'Роса не е прогноза за времето.',
    intro: 'Тя е указател за земеделци и градинари: следи времето в избраните точки и казва кога то може да навреди на културите. Най-вече предупреждава за мана по картофите и по лозата, двете болести на топлото и влажно време, а също за силен дъжд, буря, слана и жега до три дни напред. Освен това подсказва кога времето е подходящо за пръскане и колко часа ще летят пчелите.',
    caution: 'Предупреждението значи, че условията са благоприятни за болестта, а не че тя със сигурност ще дойде. Ползвай го, за да планираш оглед или пръскане, заедно със собствените си наблюдения и съвета на агроном.',
    mapTitle: 'Какво има на картата',
    green: 'Без предупреждения в следващите три дни',
    amber: 'Внимание: нещо, което си струва да следиш',
    red: 'Опасност: условията са налице. Точката пулсира.',
    pending: 'Заявена точка, която чака одобрение',
    pinNote: 'В средата е времето в момента и температурата. Цветът на рамката идва от най-сериозното предупреждение за следващите три дни; прозорците за пръскане и полетът на пчелите не го променят. Имената на точките се виждат, щом приближиш картата, а бутонът долу вдясно показва къде си ти.',
    howTitle: 'Как се ползва',
    steps: [
      ['Разгледай картата', 'Влачи я, приближавай с два пръста или с колелцето. Докосни точка, за да видиш предупрежденията, обяснени с думи, следващите часове и деветте дни напред.'],
      ['Влез с имейла си', 'Бутонът „Вход“ горе вдясно. Пращаме ти писмо с код, без парола.'],
      ['Заяви своя точка', 'Натисни „＋ Заяви точка“ долу, премести картата така, че мерникът да е върху нивата или лозето, дай име и избери културите.'],
      ['Изчакай одобрение', 'Администраторът преглежда заявката. Щом я одобри, Роса започва да следи времето там.'],
      ['Абонирай се за известия', 'Отвори точката и отметни какво отглеждаш там, например пчелин, зеленчуци и лозе: ще видиш всичко за тях. После избери за какво да идват известия: мана, слана, прозорец за пръскане, полет на пчелите. За всяко ново идва едно известие.'],
      ['Сложи я на телефона', 'От „Профил“ или менюто на браузъра добави Роса като приложение. На iPhone известията работят само така: Сподели → „Добави към началния екран“.']
    ] as [string, string][],
    kindsTitle: 'За какво предупреждава',
    helpsTitle: 'Кога е добре за работа',
    helpsIntro: 'Тук няма опасност, а възможност. В точката виждаш за всеки ден най-дългия прозорец за пръскане, по часове за първите 2–3 дни, когато прогнозата е най-точна. Ако отметнеш пчелин, виждаш и колко часа и в кои часове ще летят пчелите.',
    helpsNote: 'Прозорецът „без пчели“ е за препарати, опасни за пчелите: пръскай, докато те са в кошера, обикновено рано сутрин или вечер. Всички прагове са ориентир: етикетът на препарата е с предимство.',
    onlyFor: 'само за',
    rough: 'приблизително',
    everyPoint: 'за всяка точка',
    start: 'Към картата'
  },
  errors: {
    'bad-email': 'Това не прилича на имейл.',
    'wait-a-minute': 'Току-що пратихме връзка. Изчакай минута.',
    'mail-failed': 'Писмото не можа да тръгне. Опитай пак след малко.',
    'bad-code': 'Кодът не е верен. Опитай пак.',
    'code-expired': 'Кодът е изтекъл или е въведен грешно твърде много пъти. Поискай ново писмо.',
    'bad-name': 'Дай име на точката.',
    'too-many-requests': 'Имаш твърде много чакащи заявки.',
    'not-signed-in': 'Първо влез.',
    'not-yours': 'Можеш да променяш само точки, които ти си заявил.',
    default: 'Нещо се обърка. Опитай пак.'
  } as Record<string, string>
}

type Texts = typeof bg

const en: Texts = {
  appName: 'Rosa',
  tagline: 'Blight, rain and frost forecasts for your fields and vineyards',
  signIn: 'Sign in',
  account: 'Account',
  close: 'Close',
  cancel: 'Cancel',
  save: 'Save',
  loading: 'Loading…',
  offline: 'Cannot reach the server.',
  addPoint: 'Request a point',
  addPointAdmin: 'Add a point',
  pickHint: 'Move the map so the crosshair is on the place',
  pickHere: 'Here',
  pending: 'awaiting approval',
  rejected: 'declined',
  noRisk: 'No warnings in the next days',
  today: 'Today',
  tomorrow: 'Tomorrow',
  nextHours: 'Next hours',
  nextDays: 'Next days',
  warnings: 'Warnings',
  noWarnings: 'No warnings for the next days.',
  rain: 'Rain',
  wind: 'Wind',
  humidity: 'Humidity',
  wetHours: 'h humid',
  mm: 'mm',
  ms: 'm/s',
  crops: 'Crops',
  noForecast: 'The forecast is still on its way. Try again in a moment.',
  pendingInfo: 'This point is awaiting approval. Once approved, it gets a forecast.',
  withdraw: 'Withdraw the request',
  forecastBy: 'Forecast:',
  sourceCode: 'Open source on GitHub',
  updated: 'updated',
  notifyMe: 'Notifications for this point',
  notifyAbout: 'Notify me about:',
  myCrops: 'What do you grow here?',
  myCropsHint: "Mark everything you have here: you'll see its warnings and choose which to be notified about. Those with ✓ are marked on the point itself.",
  bees: 'Bee flight',
  beesNone: 'stay home',
  beesLikely: 'probably fly',
  beesLikelyNot: 'probably stay home',
  beesHint: 'Daylight, over 12 °C, wind below 7 m/s, no rain. Hour by hour for the first 2–3 days, roughly after that.',
  spraying: 'Spraying',
  sprayAny: 'by the weather',
  sprayNoBees: 'without bees',
  sprayNone: 'no window',
  sprayHint: "The day's longest window: wind 1–4 m/s, 8–25 °C, humidity over 40 %, no rain for 4 hours after. 'Without bees': only hours bees are not flying.",
  hoursShort: 'h',
  season: 'The season so far',
  seasonDegreeDays: 'Degree-days above 10 °C since 1 January',
  seasonDegreeUnit: '°C·days',
  codlingStage: { before: 'before codling moth flight', flight: 'codling moth flight', hatch1: 'hatch, 1st generation', hatch2: 'hatch, 2nd generation', hatch3: 'hatch, 3rd generation' } as Record<string, string>,
  seasonBalance: 'Water balance over 7 days (rain minus evapotranspiration)',
  seasonNote: 'Rough: daily data from Open-Meteo since %1. It knows neither your soil, your variety nor your traps, so accuracy is low.',
  rough: 'rough',
  subscribed: 'Subscribed',
  subscribe: 'Subscribe',
  signInToSubscribe: 'Sign in with your email to get notifications.',
  pushOff: 'Notifications are off on this device.',
  pushOn: 'Turn on notifications',
  pushBlocked: 'The browser has blocked notifications for Rosa. Allow them in the site settings.',
  pushIos: 'On iPhone, notifications work once Rosa is on the home screen: Share → "Add to Home Screen".',
  pushUnsupported: 'This browser does not support notifications.',
  pushReady: 'Notifications are on for this device.',
  pushTest: 'Send a test',
  emailLabel: 'Email',
  emailHint: 'We will send you a sign-in code. No password.',
  sendLink: 'Send link',
  linkSent: 'Check your mail: we sent a sign-in link.',
  codeSent: 'We sent you a mail with a 6-digit code.',
  codeLabel: 'Code from the mail',
  otherEmail: 'Another email, or a new mail',
  devLink: 'Sign in now',
  devNoMail: 'Development mode: no mail is sent. The code is',
  signedInAs: 'Signed in as',
  signOut: 'Sign out',
  language: 'Language',
  mySubscriptions: 'My subscriptions',
  noSubscriptions: 'No subscriptions yet. Open a point on the map and subscribe.',
  myRequests: 'My requests',
  install: 'Install the app',
  signingIn: 'Signing in…',
  signedIn: 'Signed in.',
  noCookie: 'Signed in, but the browser did not keep the session. Open the link in Chrome or Safari, not in the mail app’s own browser.',
  badLink: 'The link has expired or was already used. Ask for a new one.',
  newPoint: 'New point',
  editPoint: 'Edit the point',
  edit: 'Edit',
  saved: 'Saved.',
  cropsHint: 'The crops decide the warnings: potatoes and tomatoes bring potato blight; a vineyard downy and powdery mildew, grey mould and winter cold; an orchard scab and fire blight; an apiary bee flight.',
  name: 'Name',
  namePlaceholder: 'e.g. The vineyard by the river',
  note: 'Note (optional)',
  send: 'Send',
  requestSent: 'Request sent. It appears on the map once approved.',
  pointAdded: 'Point added.',
  admin: 'Admin',
  adminOnly: 'This is for the admin only. Sign in with an email listed in ROSA_ADMINS.',
  pendingPoints: 'Awaiting approval',
  allPoints: 'All points',
  approve: 'Approve',
  reject: 'Decline',
  remove: 'Delete',
  showOnMap: 'On the map',
  requestedBy: 'Requested by',
  confirmRemove: 'Delete this point and its subscriptions?',
  nothingPending: 'No requests waiting.',
  about: {
    title: 'What Rosa is',
    help: 'How it works',
    notForecast: 'Rosa is not a weather forecast.',
    intro: 'It is a guide for farmers and gardeners: it watches the weather at the chosen points and tells you when it may harm the crops. Above all it warns of potato late blight and grape downy mildew, the two diseases of warm, wet spells, and also of heavy rain, storms, frost and heat, up to three days ahead. It also points out when the weather suits spraying and how many hours bees will fly.',
    caution: 'A warning means conditions favour the disease, not that it will surely come. Use it to plan a look at the field or a spray, alongside your own eyes and local advice.',
    mapTitle: 'What is on the map',
    green: 'No warnings in the next three days',
    amber: 'Watch: something worth keeping an eye on',
    red: 'Warning: the conditions are there. The pin pulses.',
    pending: 'A requested point awaiting approval',
    pinNote: 'In the middle are the weather and temperature right now. The colour of the ring comes from the most serious warning for the next three days; spraying windows and bee flight do not change it. Point names show once you zoom in, and the button at the bottom right shows where you are.',
    howTitle: 'How to use it',
    steps: [
      ['Look around the map', 'Drag it, and zoom with two fingers or the wheel. Tap a point to see its warnings explained in words, the next hours and nine days ahead.'],
      ['Sign in with your email', 'The "Sign in" button at the top right. We send you a mail with a code, no password.'],
      ['Request your own point', 'Tap "＋ Request a point" at the bottom, move the map so the crosshair is on the field or vineyard, give it a name and pick the crops.'],
      ['Wait for approval', 'The admin looks at the request. Once approved, Rosa starts watching the weather there.'],
      ['Subscribe to notifications', 'Open the point and mark what you grow there, say an apiary, vegetables and a vineyard: you will see everything for them. Then pick what to be notified about: blight, frost, a spraying window, bee flight. Each new one brings one notification.'],
      ['Put it on your phone', 'From "Account" or the browser menu, add Rosa as an app. On iPhone notifications work only that way: Share → "Add to Home Screen".']
    ] as [string, string][],
    kindsTitle: 'What it warns about',
    helpsTitle: 'When to work',
    helpsIntro: 'No danger here, but a chance. A point shows the longest spraying window for each day, hour by hour for the first 2–3 days, when the forecast is best. Mark an apiary and you also see how many hours, and which, the bees will fly.',
    helpsNote: "The 'without bees' window is for products harmful to bees: spray while they are in the hive, usually early morning or evening. Every threshold is a guide: the product's label comes first.",
    onlyFor: 'only for',
    rough: 'rough',
    everyPoint: 'every point',
    start: 'To the map'
  },
  errors: {
    'bad-email': 'That does not look like an email.',
    'wait-a-minute': 'We just sent a link. Wait a minute.',
    'mail-failed': 'The mail could not be sent. Try again in a moment.',
    'bad-code': 'That code is not right. Try again.',
    'code-expired': 'The code has expired or was mistyped too often. Ask for a new mail.',
    'bad-name': 'Give the point a name.',
    'too-many-requests': 'You have too many requests waiting.',
    'not-signed-in': 'Sign in first.',
    'not-yours': 'You can only change points you asked for.',
    default: 'Something went wrong. Try again.'
  }
}

const catalogs: Record<Lang, Texts> = { bg, en }
const KEY = 'rosa-lang'

function initial(): Lang {
  const saved = localStorage.getItem(KEY)
  if (isLang(saved)) return saved
  // Rosa is made for Bulgaria: Bulgarian unless someone picks English
  return 'bg'
}

let current: Lang = initial()
const listeners = new Set<() => void>()
document.documentElement.lang = current

export function setLang(lang: Lang): void {
  current = lang
  localStorage.setItem(KEY, lang)
  document.documentElement.lang = lang
  listeners.forEach(listener => listener())
}

export function lang(): Lang { return current }

/** Whether someone on this device has picked a language themselves. */
export function langPicked(): boolean { return isLang(localStorage.getItem(KEY)) }

export function useLang(): Lang {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => listeners.delete(listener) }, () => current)
}

export function useT(): Texts & { shared: typeof SHARED.bg; lang: Lang } {
  const l = useLang()
  return { ...catalogs[l], shared: SHARED[l], lang: l }
}

export function errorText(code: string): string {
  const errors = catalogs[current].errors
  return errors[code] ?? errors.default
}
