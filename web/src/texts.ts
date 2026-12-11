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
  cropsHint: 'Културите решават какви предупреждения има: картофи и домати носят мана по картофите, лозе носи мана по лозата.',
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
  cropsHint: 'The crops decide the warnings: potatoes and tomatoes bring potato blight, a vineyard brings downy mildew.',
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
  return navigator.languages.some(l => l.startsWith('bg')) || !navigator.languages.some(l => l.startsWith('en')) ? 'bg' : 'en'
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
