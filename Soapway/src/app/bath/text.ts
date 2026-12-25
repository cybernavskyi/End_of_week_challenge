// Every word of the Bath, in three complete dictionaries of one shape.
import type { PresetId } from './tray';

export type Lang = 'en' | 'ru' | 'uk';
export type Tool = 'soap' | 'pins' | 'thorns';
type Thing = 'pin' | 'thorn';

export interface BathText {
  title: string;
  close: string;
  tools: string;
  tool: Record<Tool, string>;
  hint: Record<Tool, string>;
  empty: string;
  broken: string;
  letGo: string;
  full: Record<Thing, string>;
  crowded: string;
  thornInWay: string;
  trays: string;
  tray: Record<PresetId, string>;
  hasty: string;
  noHasty: string;
  show: string;
  hide: string;
  counting: string;
  tooLong: string;
  noNet: string;
  fewPins: string;
  yours: string;
  best: string;
  more: string;
  same: string;
  notJoined: string;
  copy: string;
  copied: string;
  notCopied: string;
  keys: string;
  say: {
    pin: (n: number, of: number) => string;
    film: string;
    started: string;
    dropped: string;
    spot: (what: Thing | 'water', x: string, y: string) => string;
    held: Record<Thing, string>;
    added: Record<Thing, string>;
    removed: Record<Thing, string>;
    length: (length: string, joined: boolean) => string;
    compare: (length: string, best: string, more: string) => string;
    compareSame: (best: string) => string;
    compareLoose: (best: string) => string;
  };
}

const en: BathText = {
  title: 'The Bath',
  close: 'Leave the Bath',
  tools: 'Tools',
  tool: { soap: 'Soap', pins: 'Pins', thorns: 'Thorns' },
  hint: {
    soap: 'Drag from pin to pin to draw a film. Tap a film to burst it.',
    pins: 'Tap the water to add a pin. Drag a pin to move it, tap it to remove it.',
    thorns: 'Tap to add or remove a thorn. A film that touches one bursts.',
  },
  empty: 'The tray is empty. Tap the water to add pins, or pick a ready-made tray.',
  broken: 'This link is broken, so here is an empty tray.',
  letGo: 'Let go here to take it off the tray.',
  full: { pin: 'Ten pins are the most.', thorn: 'Four thorns are the most.' },
  crowded: 'Too crowded here.',
  thornInWay: 'A thorn is in the way.',
  trays: 'Ready-made trays',
  tray: { empty: 'Empty', square: 'Square', pentagon: 'Pentagon', hexagon: 'Hexagon with a centre', ladder: 'Ladder', triangle: 'Triangle of ten pins', random: 'Random' },
  hasty: 'Let the soap find a net',
  noHasty: 'Thorns block every straight film that is left.',
  show: 'Show the shortest',
  hide: 'Hide the shortest',
  counting: 'Counting…',
  tooLong: 'This one takes too long to count. Try fewer pins or thorns.',
  noNet: 'With these thorns no net can join all the pins.',
  fewPins: 'Put at least two pins on the tray first.',
  yours: 'Your net',
  best: 'Shortest',
  more: 'Longer by',
  same: 'No net is shorter!',
  notJoined: 'Join all the pins to compare.',
  copy: 'Copy a link to this tray',
  copied: 'Link copied',
  notCopied: 'Could not copy. The link is in the address bar.',
  keys: 'With the keyboard: arrows move, Enter takes hold and lets go, Backspace bursts or removes, Escape lets go or leaves the Bath.',
  say: {
    pin: (n, of) => `Pin ${n} of ${of}`,
    film: 'Film',
    started: 'Film started',
    dropped: 'Let go',
    spot: (what, x, y) => `${{ pin: 'Pin', thorn: 'Thorn', water: 'Water' }[what]}, ${x}, ${y}`,
    held: { pin: 'Holding the pin', thorn: 'Holding the thorn' },
    added: { pin: 'Pin added', thorn: 'Thorn added' },
    removed: { pin: 'Pin removed', thorn: 'Thorn removed' },
    length: (l, joined) => `Your net: ${l}.${joined ? '' : ' Not all the pins are joined.'}`,
    compare: (l, b, more) => `Your net: ${l}. The shortest: ${b}. Yours is longer by ${more}.`,
    compareSame: (b) => `Your net is the shortest: ${b}.`,
    compareLoose: (b) => `The shortest net: ${b}. Yours does not join all the pins yet.`,
  },
};

const ru: BathText = {
  title: 'Ванна',
  close: 'Выйти из ванны',
  tools: 'Инструменты',
  tool: { soap: 'Мыло', pins: 'Колышки', thorns: 'Шипы' },
  hint: {
    soap: 'Потяни от колышка к колышку, чтобы натянуть плёнку. Нажми на плёнку, чтобы проколоть её.',
    pins: 'Нажми на воду, чтобы поставить колышек. Потяни его, чтобы сдвинуть, нажми, чтобы убрать.',
    thorns: 'Нажатие кладёт и убирает шип. Плёнка лопается, если коснётся шипа.',
  },
  empty: 'Поле пустое. Нажми на воду, чтобы поставить колышки, или выбери готовое поле.',
  broken: 'Ссылка испорчена, поэтому поле пустое.',
  letGo: 'Отпусти здесь, чтобы убрать с поля.',
  full: { pin: 'Больше десяти колышков не поставить.', thorn: 'Больше четырёх шипов не положить.' },
  crowded: 'Здесь слишком тесно.',
  thornInWay: 'Мешает шип.',
  trays: 'Готовые поля',
  tray: { empty: 'Пустое', square: 'Квадрат', pentagon: 'Пятиугольник', hexagon: 'Шестиугольник с центром', ladder: 'Лесенка', triangle: 'Треугольник из десяти колышков', random: 'Случайное' },
  hasty: 'Пусть мыло найдёт сетку',
  noHasty: 'Все оставшиеся прямые плёнки задевают шипы.',
  show: 'Показать кратчайшую',
  hide: 'Скрыть кратчайшую',
  counting: 'Считаем…',
  tooLong: 'Считать слишком долго. Убери часть колышков или шипов.',
  noNet: 'С такими шипами все колышки не соединить.',
  fewPins: 'Сначала поставь хотя бы два колышка.',
  yours: 'Твоя сетка',
  best: 'Кратчайшая',
  more: 'Длиннее на',
  same: 'Короче не бывает!',
  notJoined: 'Соедини все колышки, чтобы сравнить.',
  copy: 'Скопировать ссылку на поле',
  copied: 'Ссылка скопирована',
  notCopied: 'Не получилось скопировать. Ссылка есть в адресной строке.',
  keys: 'С клавиатуры: стрелки двигают, Enter берёт и отпускает, Backspace прокалывает плёнку или убирает колышек и шип, Escape отпускает или закрывает ванну.',
  say: {
    pin: (n, of) => `Колышек ${n} из ${of}`,
    film: 'Плёнка',
    started: 'Плёнка начата',
    dropped: 'Отпущено',
    spot: (what, x, y) => `${{ pin: 'Колышек', thorn: 'Шип', water: 'Вода' }[what]}, ${x}, ${y}`,
    held: { pin: 'Колышек в руке', thorn: 'Шип в руке' },
    added: { pin: 'Колышек поставлен', thorn: 'Шип положен' },
    removed: { pin: 'Колышек убран', thorn: 'Шип убран' },
    length: (l, joined) => `Твоя сетка: ${l}.${joined ? '' : ' Соединены не все колышки.'}`,
    compare: (l, b, more) => `Твоя сетка: ${l}. Кратчайшая: ${b}. Твоя длиннее на ${more}.`,
    compareSame: (b) => `Твоя сетка самая короткая: ${b}.`,
    compareLoose: (b) => `Кратчайшая сетка: ${b}. Твоя пока соединяет не все колышки.`,
  },
};

const uk: BathText = {
  title: 'Ванна',
  close: 'Вийти з ванни',
  tools: 'Інструменти',
  tool: { soap: 'Мило', pins: 'Кілочки', thorns: 'Шипи' },
  hint: {
    soap: 'Потягни від кілочка до кілочка, щоб натягнути плівку. Натисни на плівку, щоб проколоти її.',
    pins: 'Натисни на воду, щоб поставити кілочок. Потягни його, щоб посунути, натисни, щоб прибрати.',
    thorns: 'Натискання кладе й прибирає шип. Плівка лускає, якщо торкнеться шипа.',
  },
  empty: 'Поле порожнє. Натисни на воду, щоб поставити кілочки, або вибери готове поле.',
  broken: 'Посилання зіпсоване, тому поле порожнє.',
  letGo: 'Відпусти тут, щоб прибрати з поля.',
  full: { pin: 'Більше десяти кілочків не поставити.', thorn: 'Більше чотирьох шипів не покласти.' },
  crowded: 'Тут надто тісно.',
  thornInWay: 'Заважає шип.',
  trays: 'Готові поля',
  tray: { empty: 'Порожнє', square: 'Квадрат', pentagon: 'П’ятикутник', hexagon: 'Шестикутник із центром', ladder: 'Драбинка', triangle: 'Трикутник із десяти кілочків', random: 'Випадкове' },
  hasty: 'Хай мило знайде сітку',
  noHasty: 'Усі прямі плівки, що лишилися, зачіпають шипи.',
  show: 'Показати найкоротшу',
  hide: 'Сховати найкоротшу',
  counting: 'Рахуємо…',
  tooLong: 'Рахувати надто довго. Прибери частину кілочків або шипів.',
  noNet: 'З такими шипами всі кілочки не з’єднати.',
  fewPins: 'Спершу постав хоча б два кілочки.',
  yours: 'Твоя сітка',
  best: 'Найкоротша',
  more: 'Довша на',
  same: 'Коротшої не буває!',
  notJoined: 'З’єднай усі кілочки, щоб порівняти.',
  copy: 'Скопіювати посилання на поле',
  copied: 'Посилання скопійовано',
  notCopied: 'Не вдалося скопіювати. Посилання є в адресному рядку.',
  keys: 'З клавіатури: стрілки рухають, Enter бере й відпускає, Backspace проколює плівку або прибирає кілочок чи шип, Escape відпускає або закриває ванну.',
  say: {
    pin: (n, of) => `Кілочок ${n} з ${of}`,
    film: 'Плівка',
    started: 'Плівку розпочато',
    dropped: 'Відпущено',
    spot: (what, x, y) => `${{ pin: 'Кілочок', thorn: 'Шип', water: 'Вода' }[what]}, ${x}, ${y}`,
    held: { pin: 'Кілочок у руці', thorn: 'Шип у руці' },
    added: { pin: 'Кілочок поставлено', thorn: 'Шип покладено' },
    removed: { pin: 'Кілочок прибрано', thorn: 'Шип прибрано' },
    length: (l, joined) => `Твоя сітка: ${l}.${joined ? '' : ' З’єднано не всі кілочки.'}`,
    compare: (l, b, more) => `Твоя сітка: ${l}. Найкоротша: ${b}. Твоя довша на ${more}.`,
    compareSame: (b) => `Твоя сітка найкоротша: ${b}.`,
    compareLoose: (b) => `Найкоротша сітка: ${b}. Твоя поки з’єднує не всі кілочки.`,
  },
};

export const TEXT: Record<Lang, BathText> = { en, ru, uk };
