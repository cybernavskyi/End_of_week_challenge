// Every word a player sees. Three complete dictionaries of one shape; TypeScript checks that none has a hole.
import { type CharmId, type DoorKind, type Grade, type ThemeId, type UpgradeId } from '../contracts';
import { BOSS_PEARLS, CHARM, PEARL_PIN_PEARLS, THORNS_PEARLS, UPGRADE, type DepthRule } from '../core/tuning';

export type Lang = 'en' | 'ru' | 'uk';
export const LANGS: readonly { id: Lang; name: string }[] = [
  { id: 'en', name: 'English' },
  { id: 'ru', name: 'Русский' },
  { id: 'uk', name: 'Українська' },
];

type Forms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

const rules: Record<Lang, Intl.PluralRules> = {
  en: new Intl.PluralRules('en'),
  ru: new Intl.PluralRules('ru'),
  uk: new Intl.PluralRules('uk'),
};
const count = (lang: Lang) => (n: number, forms: Forms): string => `${n} ${forms[rules[lang].select(n)] ?? forms.other}`;

/** for numbers inside the texts below, which are made before a language is chosen */
const figure = (lang: Lang, n: number): string => new Intl.NumberFormat(lang, { maximumFractionDigits: 3 }).format(n);
const percent = (share: number): string => `${Math.round(share * 100)}%`;

interface Named {
  name: string;
  text: string;
}

export interface Dict {
  pageTitle: string;
  tagline: string;
  noWebgl: { title: string; text: string };
  crash: { title: string; text: string; reload: string };
  play: string;
  playSeed: (seed: number) => string;
  newRun: string;
  continueRun: string;
  continueAt: (n: number, of: number) => string;
  daily: {
    name: string;
    best: (n: number, of: number) => string;
    fresh: string;
    label: (date: string) => string;
    boards: (n: number, of: number) => string;
    stars: (n: number) => string;
    marks: string;
    lost: string;
    copy: string;
    copied: string;
    copyFail: string;
  };
  bath: Named;
  workshop: string;
  howTo: string;
  settings: string;
  close: string;
  back: string;
  toTitle: string;
  cancel: string;
  depth: { label: string; less: string; more: string; base: string; rules: Record<DepthRule, string>; opened: (d: number) => string };
  menu: { open: string; title: string; resume: string; giveUp: string; giveUpAsk: string; giveUpText: (pearls: string) => string; keep: string; seed: (n: number) => string; newAsk: string; newText: (pearls: string) => string; newStart: string; newKeep: string };
  sound: { on: string; off: string; label: string };
  hud: {
    tank: string;
    tankFull: (tank: string, max: string) => string;
    nextPop: string;
    /** in front of `free` */
    pop: string;
    bestHere: string;
    free: string;
    pearls: string;
    step: (n: number, of: number) => string;
    length: string;
    charms: string;
    lampOn: string;
    lampOff: string;
    junctions: (n: number) => string;
    tray: string;
  };
  set: { label: string; ready: string; dry: (n: number) => string; pieces: (n: number) => string; moving: string };
  loading: string;
  lessons: { three: string; four: string; oblong: string; done: string };
  tips: { ring: (price: string) => string; ringFree: string; ringDone: string; thorn: string; thornBurst: string; pearl: (n: number) => string; sameNet: string };
  refuse: { pop: string; ring: string; thorn: string };
  keys: { pin: (n: number, of: number) => string; pearl: string; film: string; started: string; cancelled: string; joined: string; burst: string };
  grade: Record<Grade, string>;
  gradeText: Record<Grade, string>;
  result: {
    yours: string;
    best: string;
    waste: string;
    paid: string;
    refund: string;
    pearls: string;
    saved: string;
    dry: string;
    next: string;
    seeRun: string;
    split: { net: string; boss: string; thorns: string; pins: string };
    announce: (grade: string, waste: string, pearls: string) => string;
    stars: (n: number) => string;
  };
  pearlCount: (n: number) => string;
  soapAmount: (n: string) => string;
  doors: { title: string; bossTitle: string; pins: (n: number) => string; thorns: (n: number) => string; pearls: (n: number) => string };
  door: Record<DoorKind, Named>;
  charmPick: { title: string; text: string; none: string };
  charm: Record<CharmId, Named>;
  compass: { use: string; none: string };
  shop: { title: string; text: string; soap: { name: string; text: (n: string) => string }; sold: string; buy: (what: string, price: string) => string; leave: string; poor: string; full: string; bought: (what: string) => string; empty: string };
  spring: { title: string; text: (n: string) => string; leave: string };
  end: {
    won: string;
    wonText: string;
    lost: string;
    lostText: string;
    gaveUp: string;
    gaveUpText: string;
    boards: string;
    perfects: string;
    streak: string;
    banked: string;
    again: string;
  };
  shopfront: {
    title: string;
    text: string;
    bank: string;
    upgrades: string;
    charms: string;
    themes: string;
    max: string;
    owned: string;
    use: string;
    using: string;
    level: (n: number, of: number) => string;
  };
  upgrade: Record<UpgradeId, Named>;
  theme: Record<ThemeId, string>;
  options: { language: string; sound: string; motion: string; motionText: string; on: string; off: string };
  help: { title: string; steps: string[]; mathsTitle: string; maths: string; proof: string; keysTitle: string; keys: string };
}

const c = { en: count('en'), ru: count('ru'), uk: count('uk') };

const en: Dict = {
  pageTitle: 'Soapway: find the shortest net of soap',
  tagline: 'Join the pins with the shortest net of soap you can find.',
  noWebgl: {
    title: 'This browser cannot draw the soap',
    text: 'Soapway needs WebGL 2. Turn on hardware acceleration in the browser settings, or open the page in a recent Chrome, Edge, Firefox or Safari.',
  },
  crash: { title: 'Something burst that should not have', text: 'Your run is saved up to the start of this board.', reload: 'Reload' },
  play: 'Play',
  playSeed: (seed) => `Play run ${seed}`,
  newRun: 'New run',
  continueRun: 'Continue',
  continueAt: (n, of) => `Board ${n} of ${of}`,
  daily: {
    name: 'Run of the day',
    best: (n, of) => `Today: ${n} of ${of}`,
    fresh: 'The same for everyone',
    label: (date) => `Run of the day, ${date}`,
    boards: (n, of) => `${n} of ${of} boards`,
    stars: (n) => c.en(n, { one: 'star', other: 'stars' }),
    marks: 'Board by board',
    lost: 'Out of soap',
    copy: 'Copy result',
    copied: 'Copied',
    copyFail: 'The browser would not copy it. Select the text and copy it:',
  },
  bath: { name: 'The Bath', text: 'Your own tray' },
  workshop: 'Workshop',
  howTo: 'How to play',
  settings: 'Settings',
  close: 'Close',
  back: 'Back',
  toTitle: 'Title screen',
  cancel: 'Cancel',
  depth: {
    label: 'Depth',
    less: 'Shallower',
    more: 'Deeper',
    base: 'The shallows: a good place to start',
    rules: { gaps: 'trickier boards', pops: 'dearer bursts', springs: 'weaker springs', thorns: 'one more thorn', tank: 'less soap at the start' },
    opened: (d) => `Depth ${d} is open`,
  },
  menu: {
    open: 'Menu',
    title: 'Paused',
    resume: 'Keep playing',
    giveUp: 'Give up this run',
    giveUpAsk: 'Give up this run?',
    giveUpText: (pearls) => `The run ends here. What you have earned (${pearls}) goes to the bank.`,
    keep: 'Keep playing',
    seed: (n) => `Run number ${n}`,
    newAsk: 'Start a new run?',
    newText: (pearls) => `Your unfinished run ends here. What you earned in it (${pearls}) goes to the bank.`,
    newStart: 'Start new',
    newKeep: 'Keep the old one',
  },
  sound: { on: 'Sound is on', off: 'Sound is off', label: 'Sound' },
  hud: {
    tank: 'Tank',
    tankFull: (tank, max) => `${tank} of ${max} soap in the tank`,
    nextPop: 'Next burst',
    pop: 'Next burst',
    bestHere: 'Best here',
    free: 'free',
    pearls: 'Pearls',
    step: (n, of) => `Board ${n} of ${of}`,
    length: 'Length',
    charms: 'Charms',
    lampOn: `Within ${percent(CHARM.levelWithin)} of the best`,
    lampOff: `Not within ${percent(CHARM.levelWithin)} yet`,
    junctions: (n) => `Best net: ${c.en(n, { one: 'junction', other: 'junctions' })}`,
    tray: 'The tray. Arrow keys move between pins and films, Enter starts and ends a film, Backspace bursts one, S sets the net.',
  },
  set: {
    label: 'Set',
    ready: 'Finish the board',
    dry: (n) => `${c.en(n, { one: 'pin', other: 'pins' })} still dry`,
    pieces: (n) => `${n} pieces to join`,
    moving: 'The soap is still moving',
  },
  loading: 'Setting out the pins',
  lessons: {
    three: 'Drag from one pin to another. Join all three.',
    four: 'Films can start from films, too. Join all four pins.',
    oblong: 'Two nets can rest here, and one is shorter. Drag a new film across to change yours.',
    done: 'All joined. Press Set when you are happy with it.',
  },
  tips: {
    ring: (price) => `This closes a ring, and soap cannot hold one: the longest other film in it will burst. Cost: ${price}.`,
    ringFree: 'This closes a ring, and soap cannot hold one: the longest other film in it will burst.',
    ringDone: 'The ring burst at its longest film, so you have swapped one film for another.',
    thorn: 'Thorns are dry. Any film that touches one bursts, at no cost to you.',
    thornBurst: 'A thorn burst this film.',
    sameNet: 'same net',
    pearl: (n) => `The pearl pin is optional: joining it pays ${c.en(n, { one: 'pearl', other: 'pearls' })}, but its soap counts as waste.`,
  },
  refuse: {
    pop: 'Not enough soap in the tank to burst a film',
    ring: 'Not enough soap in the tank to swap a film',
    thorn: 'A thorn is in the way',
  },
  keys: {
    pin: (n, of) => `Pin ${n} of ${of}`,
    pearl: 'Pearl pin',
    film: 'Film',
    started: 'Film started. Choose where it ends.',
    cancelled: 'Film let go',
    joined: 'Film drawn',
    burst: 'Film burst',
  },
  grade: { perfect: 'Perfect!', great: 'Great', good: 'Good', rough: 'Rough' },
  gradeText: {
    perfect: 'There is no shorter net.',
    great: 'A whisker away from the best.',
    good: 'Close, but the gold net is shorter.',
    rough: 'The gold net takes quite another way.',
  },
  result: {
    yours: 'Your net',
    best: 'Shortest',
    waste: 'Waste',
    paid: 'Out of the tank',
    refund: 'Back into the tank',
    pearls: 'Pearls',
    saved: 'Second wind! The tank fills up again.',
    dry: 'This net wasted more soap than the tank had left.',
    next: 'Continue',
    seeRun: 'See the run',
    split: { net: 'net', boss: 'boss', thorns: 'thorns', pins: 'pearl pins' },
    announce: (grade, waste, pearls) => `${grade} Waste ${waste}. Earned: ${pearls}.`,
    stars: (n) => `${n} of 3 stars`,
  },
  pearlCount: (n) => c.en(n, { one: 'pearl', other: 'pearls' }),
  soapAmount: (n) => `${n} soap`,
  doors: {
    title: 'Where next?',
    bossTitle: 'Only one way on',
    pins: (n) => c.en(n, { one: 'pin', other: 'pins' }),
    thorns: (n) => c.en(n, { one: 'thorn', other: 'thorns' }),
    pearls: (n) => c.en(n, { one: 'pearl pin', other: 'pearl pins' }),
  },
  door: {
    plain: { name: 'Calm water', text: 'Just pins. Nothing in the way.' },
    thorns: { name: 'Thorns', text: `Dry thorns burst any film that touches them. Pays ${c.en(THORNS_PEARLS, { one: 'pearl', other: 'pearls' })} more.` },
    pearls: { name: 'Pearl bed', text: `Pearl pins you may join or skip. Each pays ${c.en(PEARL_PIN_PEARLS, { one: 'pearl', other: 'pearls' })} but uses up soap.` },
    boss: { name: 'Boss', text: `More pins, thorns and a pearl at once. Pays ${c.en(BOSS_PEARLS, { one: 'pearl', other: 'pearls' })} more and a charm.` },
    shop: { name: 'Shop', text: 'Spend pearls on charms and soap.' },
    spring: { name: 'Spring', text: 'Top up the tank.' },
  },
  charmPick: { title: 'Pick a charm', text: 'It stays with you until the run ends.', none: 'Take none' },
  charm: {
    glycerin: { name: 'Glycerin', text: `Every burst costs ${percent(1 - CHARM.glycerinFactor)} less.` },
    straw: { name: 'Straw', text: `The first ${c.en(CHARM.strawPops, { one: 'burst', other: 'bursts' })} on each board cost nothing.` },
    goggles: { name: 'Goggles', text: 'You see how many junctions the shortest net has.' },
    level: { name: 'Spirit level', text: `A lamp lights up when your net is within ${percent(CHARM.levelWithin)} of the shortest.` },
    barrel: { name: 'Barrel', text: `The tank holds ${figure('en', CHARM.barrelSoap)} more, and you get ${figure('en', CHARM.barrelSoap)} soap at once.` },
    duck: { name: 'Rubber duck', text: `${c.en(CHARM.duckThorns, { one: 'thorn', other: 'thorns' })} fewer on every board.` },
    compass: { name: 'Compass', text: 'Once per board, shows the place of one junction of the shortest net.' },
    ribbon: { name: 'Ribbon', text: `A perfect net gives ${figure('en', CHARM.ribbonSoap)} more soap back.` },
    diver: { name: 'Diver', text: `Every pearl pin pays ${c.en(CHARM.diverPearls, { one: 'pearl', other: 'pearls' })} more.` },
    sponge: { name: 'Sponge', text: `Soaks up ${percent(CHARM.spongeShare)} of your waste.` },
    cushion: { name: 'Cushion', text: `The first ${figure('en', CHARM.cushionSoap)} of waste on each board is free.` },
    wind: { name: 'Second wind', text: `Once per run, an empty tank comes back with ${figure('en', CHARM.windSoap)} soap.` },
    kettle: { name: 'Kettle', text: `Springs give ${figure('en', CHARM.kettleFactor)} times as much soap.` },
    penny: { name: 'Lucky penny', text: `Everything in a shop costs ${c.en(CHARM.pennyOff, { one: 'pearl', other: 'pearls' })} less.` },
  },
  compass: { use: 'Use the compass', none: 'The shortest net has no junctions here' },
  shop: {
    title: 'Shop',
    text: 'Pearls you spend here still count for the workshop.',
    soap: { name: 'Bar of soap', text: (n) => `${n} soap, straight into the tank.` },
    sold: 'Sold',
    buy: (what, price) => `Buy ${what} for ${price}`,
    leave: 'Leave the shop',
    poor: 'Not enough pearls',
    full: 'The tank is full',
    bought: (what) => `Bought: ${what}`,
    empty: 'Nothing left on the shelves.',
  },
  spring: { title: 'A spring', text: (n) => `The tank takes in ${n}.`, leave: 'Swim on' },
  end: {
    won: 'You made it!',
    wonText: 'Twelve boards, and still soap in the tank.',
    lost: 'Out of soap',
    lostText: 'The tank ran dry, but the pearls are yours to keep.',
    gaveUp: 'Run over',
    gaveUpText: 'The pearls you earned are yours to keep.',
    boards: 'Boards',
    perfects: 'Perfect nets',
    streak: 'Best streak',
    banked: 'Pearls banked',
    again: 'Play again',
  },
  shopfront: {
    title: 'Workshop',
    text: 'What you buy here is yours in every run.',
    bank: 'In the bank',
    upgrades: 'Upgrades',
    charms: 'New charms to find',
    themes: 'Colours',
    max: 'Full',
    owned: 'Yours',
    use: 'Use',
    using: 'In use',
    level: (n, of) => `Level ${n} of ${of}`,
  },
  upgrade: {
    tank: { name: 'Bigger tank', text: `Start with ${figure('en', UPGRADE.tankSoap)} more soap.` },
    pops: { name: 'Light hand', text: `${c.en(UPGRADE.freePops, { one: 'more free burst', other: 'more free bursts' })} on every board.` },
    head: { name: 'Head start', text: 'Begin each run by picking a charm.' },
    door: { name: 'Third door', text: 'Choose from three doors, not two.' },
    purse: { name: 'Purse', text: `Start with ${c.en(UPGRADE.pursePearls, { one: 'more pearl', other: 'more pearls' })}.` },
  },
  theme: { lagoon: 'Lagoon', sherbet: 'Sherbet', meadow: 'Meadow', dusk: 'Dusk' },
  options: {
    language: 'Language',
    sound: 'Sound effects',
    motion: 'Less motion',
    motionText: 'The soap comes to rest at once and nothing sways.',
    on: 'On',
    off: 'Off',
  },
  help: {
    title: 'How to play',
    steps: [
      'Drag from a pin or a film to another pin or film to stretch a new film. Join every pin.',
      'The soap pulls itself as short as it can, but only in the shape you gave it. Another shape may be shorter.',
      'A film that closes a ring bursts the longest other film in that ring. That is how you swap one film for another. Tap a film to burst it.',
      'Each swap or burst costs a little soap from the tank. So does every bit of length beyond the shortest net, once you press Set.',
      'A film pulled across another film or a pin stops there.',
      `Pins with a pearl are optional. Each one you join pays ${c.en(PEARL_PIN_PEARLS, { one: 'pearl', other: 'pearls' })}, but its soap counts as waste.`,
      'Twelve boards make a run. If the tank runs dry, the run is over, but your pearls go to the workshop.',
    ],
    proof: 'Is it really the shortest?',
    mathsTitle: 'For the curious',
    maths:
      'The shortest network joining a set of points is called a Steiner tree. It may add junctions of its own, and at each of them exactly three lines meet at 120 degrees. Soap films obey the same rule, because surface tension pulls equally along every film. But soap only finds a net that no small nudge can shorten, and the number of such nets grows explosively with the number of pins. Soapway works out the true shortest net for every board, so “perfect” really does mean perfect.',
    keysTitle: 'With a keyboard',
    keys: 'Arrows move between pins and films, Enter starts and ends a film, Esc lets it go, Backspace bursts a film, S sets the net.',
  },
};

const ru: Dict = {
  pageTitle: 'Soapway: найди самую короткую мыльную сетку',
  tagline: 'Соедини колышки самой короткой мыльной сеткой.',
  noWebgl: {
    title: 'Этот браузер не может нарисовать мыло',
    text: 'Для игры нужен WebGL 2. Включи аппаратное ускорение в настройках браузера или открой страницу в свежей версии Chrome, Edge, Firefox или Safari.',
  },
  crash: { title: 'Лопнуло то, что не должно было', text: 'Забег сохранён на начале этого поля.', reload: 'Перезагрузить' },
  play: 'Играть',
  playSeed: (seed) => `Играть забег ${seed}`,
  newRun: 'Новый забег',
  continueRun: 'Продолжить',
  continueAt: (n, of) => `Поле ${n} из ${of}`,
  daily: {
    name: 'Забег дня',
    best: (n, of) => `Сегодня: ${n} из ${of}`,
    fresh: 'Один на всех',
    label: (date) => `Забег дня, ${date}`,
    boards: (n, of) => `Поля: ${n} из ${of}`,
    stars: (n) => c.ru(n, { one: 'звезда', few: 'звезды', many: 'звёзд', other: 'звезды' }),
    marks: 'Поле за полем',
    lost: 'Мыло кончилось',
    copy: 'Скопировать результат',
    copied: 'Скопировано',
    copyFail: 'Браузер не дал скопировать. Выдели текст и скопируй его:',
  },
  bath: { name: 'Ванна', text: 'Своё поле' },
  workshop: 'Мастерская',
  howTo: 'Как играть',
  settings: 'Настройки',
  close: 'Закрыть',
  back: 'Назад',
  toTitle: 'На главный экран',
  cancel: 'Отмена',
  depth: {
    label: 'Глубина',
    less: 'Мельче',
    more: 'Глубже',
    base: 'Мелководье: начинать лучше отсюда',
    rules: { gaps: 'поля хитрее', pops: 'проколы дороже', springs: 'источники слабее', thorns: 'на шип больше', tank: 'меньше мыла на старте' },
    opened: (d) => `Открыта глубина ${d}`,
  },
  menu: {
    open: 'Меню',
    title: 'Пауза',
    resume: 'Играть дальше',
    giveUp: 'Сдаться',
    giveUpAsk: 'Закончить этот забег?',
    giveUpText: (pearls) => `Забег на этом закончится. Всё заработанное (${pearls}) останется у тебя.`,
    keep: 'Играть дальше',
    seed: (n) => `Номер забега: ${n}`,
    newAsk: 'Начать новый забег?',
    newText: (pearls) => `Незаконченный забег на этом завершится. Заработанное в нём (${pearls}) останется у тебя.`,
    newStart: 'Начать новый',
    newKeep: 'Оставить старый',
  },
  sound: { on: 'Звук включён', off: 'Звук выключен', label: 'Звук' },
  hud: {
    tank: 'Бак',
    tankFull: (tank, max) => `Мыла в баке: ${tank} из ${max}`,
    nextPop: 'Цена прокола',
    pop: 'Прокол',
    bestHere: 'Рекорд',
    free: 'бесплатно',
    pearls: 'Жемчужины',
    step: (n, of) => `Поле ${n} из ${of}`,
    length: 'Длина',
    charms: 'Амулеты',
    lampOn: `До лучшей меньше ${percent(CHARM.levelWithin)}`,
    lampOff: `До лучшей больше ${percent(CHARM.levelWithin)}`,
    junctions: (n) => `В лучшей сетке ${c.ru(n, { one: 'узел', few: 'узла', many: 'узлов', other: 'узла' })}`,
    tray: 'Поле. Стрелки переводят между колышками и плёнками, Enter начинает и заканчивает плёнку, Backspace прокалывает её, S завершает поле.',
  },
  set: {
    label: 'Готово',
    ready: 'Завершить поле',
    dry: (n) => c.ru(n, { one: 'колышек ещё сухой', few: 'колышка ещё сухие', many: 'колышков ещё сухие', other: 'колышка ещё сухие' }),
    pieces: (n) => `Осталось соединить частей: ${n}`,
    moving: 'Мыло ещё движется',
  },
  loading: 'Расставляем колышки',
  lessons: {
    three: 'Потяни от одного колышка к другому. Соедини все три.',
    four: 'Тянуть можно и от плёнки. Соедини все четыре колышка.',
    oblong: 'Здесь мыло может застыть двумя способами, и один короче. Протяни новую плёнку поперёк, чтобы изменить сетку.',
    done: 'Всё соединено. Если сетка нравится, жми «Готово».',
  },
  tips: {
    ring: (price) => `Получится кольцо, а мыло его не держит: лопнет самая длинная из остальных плёнок кольца. Цена: ${price}.`,
    ringFree: 'Получится кольцо, а мыло его не держит: лопнет самая длинная из остальных плёнок кольца.',
    ringDone: 'Кольцо лопнуло в самом длинном месте. Так одна плёнка меняется на другую.',
    thorn: 'Плёнка лопается, если коснётся шипа. Мыло на это не тратится.',
    thornBurst: 'Плёнка коснулась шипа и лопнула.',
    sameNet: 'та же сетка',
    pearl: (n) => `Жемчужину можно не соединять. Соединишь, получишь ${c.ru(n, { one: 'жемчужину', few: 'жемчужины', many: 'жемчужин', other: 'жемчужины' })}, но плёнка к ней считается лишним мылом.`,
  },
  refuse: {
    pop: 'В баке не хватает мыла, чтобы проколоть плёнку',
    ring: 'В баке не хватает мыла, чтобы поменять плёнку',
    thorn: 'Мешает шип',
  },
  keys: {
    pin: (n, of) => `Колышек ${n} из ${of}`,
    pearl: 'Колышек с жемчужиной',
    film: 'Плёнка',
    started: 'Плёнка начата. Выбери, где она закончится.',
    cancelled: 'Плёнка отпущена',
    joined: 'Плёнка натянута',
    burst: 'Плёнка проколота',
  },
  grade: { perfect: 'Идеально!', great: 'Отлично', good: 'Хорошо', rough: 'Слабовато' },
  gradeText: {
    perfect: 'Сетки короче не существует.',
    great: 'До лучшей совсем чуть-чуть.',
    good: 'Близко, но золотая сетка короче.',
    rough: 'Золотая сетка идёт совсем иначе.',
  },
  result: {
    yours: 'Твоя сетка',
    best: 'Самая короткая',
    waste: 'Лишнее мыло',
    paid: 'Ушло из бака',
    refund: 'Вернулось в бак',
    pearls: 'Жемчужины',
    saved: 'Второе дыхание! Бак снова не пуст.',
    dry: 'Лишнего мыла ушло больше, чем оставалось в баке.',
    next: 'Дальше',
    seeRun: 'Итоги забега',
    split: { net: 'сетка', boss: 'босс', thorns: 'шипы', pins: 'жемчужные колышки' },
    announce: (grade, waste, pearls) => `${grade} Лишнего мыла: ${waste}. Заработано: ${pearls}.`,
    stars: (n) => `Звёзды: ${n} из 3`,
  },
  pearlCount: (n) => c.ru(n, { one: 'жемчужина', few: 'жемчужины', many: 'жемчужин', other: 'жемчужины' }),
  soapAmount: (n) => `${n} мыла`,
  doors: {
    title: 'Куда дальше?',
    bossTitle: 'Путь только один',
    pins: (n) => c.ru(n, { one: 'колышек', few: 'колышка', many: 'колышков', other: 'колышка' }),
    thorns: (n) => c.ru(n, { one: 'шип', few: 'шипа', many: 'шипов', other: 'шипа' }),
    pearls: (n) => c.ru(n, { one: 'жемчужина', few: 'жемчужины', many: 'жемчужин', other: 'жемчужины' }),
  },
  door: {
    plain: { name: 'Тихая вода', text: 'Только колышки, ничего не мешает.' },
    thorns: { name: 'Шипы', text: `Плёнка лопается, если коснётся шипа. На ${c.ru(THORNS_PEARLS, { one: 'жемчужину', few: 'жемчужины', many: 'жемчужин', other: 'жемчужины' })} больше.` },
    pearls: { name: 'Жемчуг', text: `Жемчужины на колышках можно не соединять. За каждую получишь ${c.ru(PEARL_PIN_PEARLS, { one: 'жемчужину', few: 'жемчужины', many: 'жемчужин', other: 'жемчужины' })}, но уйдёт мыло.` },
    boss: { name: 'Босс', text: `Много колышков, шипы и жемчужина сразу. На ${c.ru(BOSS_PEARLS, { one: 'жемчужину', few: 'жемчужины', many: 'жемчужин', other: 'жемчужины' })} больше и амулет в награду.` },
    shop: { name: 'Лавка', text: 'Амулеты и мыло за жемчужины.' },
    spring: { name: 'Источник', text: 'Пополнит бак.' },
  },
  charmPick: { title: 'Выбери амулет', text: 'Он останется с тобой до конца забега.', none: 'Не брать' },
  charm: {
    glycerin: { name: 'Глицерин', text: `Каждый прокол дешевле на ${percent(1 - CHARM.glycerinFactor)}.` },
    straw: { name: 'Соломинка', text: `Бесплатно на каждом поле: ${c.ru(CHARM.strawPops, { one: 'прокол', few: 'прокола', many: 'проколов', other: 'прокола' })}.` },
    goggles: { name: 'Очки', text: 'Видно, сколько узлов в самой короткой сетке.' },
    level: { name: 'Уровень', text: `Лампочка загорается, когда до самой короткой сетки меньше ${percent(CHARM.levelWithin)}.` },
    barrel: { name: 'Бочка', text: `Бак вмещает на ${figure('ru', CHARM.barrelSoap)} больше, и ты сразу получаешь ${figure('ru', CHARM.barrelSoap)} мыла.` },
    duck: { name: 'Резиновая уточка', text: `На каждом поле на ${c.ru(CHARM.duckThorns, { one: 'шип', few: 'шипа', many: 'шипов', other: 'шипа' })} меньше.` },
    compass: { name: 'Компас', text: 'Один раз на каждом поле показывает место одного узла самой короткой сетки.' },
    ribbon: { name: 'Ленточка', text: `За идеальную сетку возвращается ещё ${figure('ru', CHARM.ribbonSoap)} мыла.` },
    diver: { name: 'Ныряльщик', text: `Каждый колышек с жемчужиной приносит на ${c.ru(CHARM.diverPearls, { one: 'жемчужину', few: 'жемчужины', many: 'жемчужин', other: 'жемчужины' })} больше.` },
    sponge: { name: 'Губка', text: `Впитывает ${percent(CHARM.spongeShare)} лишнего мыла.` },
    cushion: { name: 'Подушка', text: `Первые ${figure('ru', CHARM.cushionSoap)} лишнего мыла на каждом поле не считаются.` },
    wind: { name: 'Второе дыхание', text: `Раз за забег в пустом баке снова появляется ${figure('ru', CHARM.windSoap)} мыла.` },
    kettle: { name: 'Чайник', text: `Источники дают в ${c.ru(CHARM.kettleFactor, { one: 'раз', few: 'раза', many: 'раз', other: 'раза' })} больше мыла.` },
    penny: { name: 'Счастливая монетка', text: `В лавке всё дешевле на ${c.ru(CHARM.pennyOff, { one: 'жемчужину', few: 'жемчужины', many: 'жемчужин', other: 'жемчужины' })}.` },
  },
  compass: { use: 'Включить компас', none: 'В самой короткой сетке здесь нет узлов' },
  shop: {
    title: 'Лавка',
    text: 'Потраченное здесь всё равно засчитается для мастерской.',
    soap: { name: 'Кусок мыла', text: (n) => `${n} мыла сразу в бак.` },
    sold: 'Продано',
    buy: (what, price) => `Купить: ${what}, цена: ${price}`,
    leave: 'Уйти из лавки',
    poor: 'Не хватает жемчужин',
    full: 'Бак полон',
    bought: (what) => `Куплено: ${what}`,
    empty: 'Полки пусты.',
  },
  spring: { title: 'Источник', text: (n) => `В баке прибавилось: ${n}.`, leave: 'Плыть дальше' },
  end: {
    won: 'Получилось!',
    wonText: 'Двенадцать полей позади, а в баке ещё есть мыло.',
    lost: 'Мыло кончилось',
    lostText: 'Бак опустел, но жемчужины остаются у тебя.',
    gaveUp: 'Забег окончен',
    gaveUpText: 'Заработанные жемчужины остаются у тебя.',
    boards: 'Поля',
    perfects: 'Идеальные сетки',
    streak: 'Идеальных подряд',
    banked: 'Жемчужин в копилку',
    again: 'Ещё раз',
  },
  shopfront: {
    title: 'Мастерская',
    text: 'Всё, что купишь здесь, останется с тобой во всех забегах.',
    bank: 'В копилке',
    upgrades: 'Улучшения',
    charms: 'Новые амулеты',
    themes: 'Цвета',
    max: 'Предел',
    owned: 'Есть',
    use: 'Выбрать',
    using: 'Выбрано',
    level: (n, of) => `Уровень ${n} из ${of}`,
  },
  upgrade: {
    tank: { name: 'Бак побольше', text: `На старте на ${figure('ru', UPGRADE.tankSoap)} мыла больше.` },
    pops: { name: 'Лёгкая рука', text: `На каждом поле ещё ${c.ru(UPGRADE.freePops, { one: 'бесплатный прокол', few: 'бесплатных прокола', many: 'бесплатных проколов', other: 'бесплатного прокола' })}.` },
    head: { name: 'Фора', text: 'Забег начинается с выбора амулета.' },
    door: { name: 'Третий путь', text: 'Выбор из трёх путей вместо двух.' },
    purse: { name: 'Кошелёк', text: `На старте на ${c.ru(UPGRADE.pursePearls, { one: 'жемчужину', few: 'жемчужины', many: 'жемчужин', other: 'жемчужины' })} больше.` },
  },
  theme: { lagoon: 'Лагуна', sherbet: 'Щербет', meadow: 'Луг', dusk: 'Сумерки' },
  options: {
    language: 'Язык',
    sound: 'Звуки',
    motion: 'Меньше движения',
    motionText: 'Мыло успокаивается сразу, и ничего не покачивается.',
    on: 'Вкл.',
    off: 'Выкл.',
  },
  help: {
    title: 'Как играть',
    steps: [
      'Потяни от колышка или плёнки к другому колышку или плёнке, и между ними натянется новая. Соедини все колышки.',
      'Мыло само стягивается как можно короче, но форму сетки задаёшь ты. Другая форма может оказаться короче.',
      'Если новая плёнка замыкает кольцо, в нём лопается самая длинная из остальных. Так одна плёнка меняется на другую. Чтобы проколоть плёнку, коснись её.',
      'Каждая замена и каждый прокол берут немного мыла из бака. Когда нажмёшь «Готово», из бака спишется и всё, чем твоя сетка длиннее самой короткой.',
      'Плёнка, протянутая через другую плёнку или колышек, там и остановится.',
      `Жемчужины можно не соединять. За каждую получишь ${c.ru(PEARL_PIN_PEARLS, { one: 'жемчужину', few: 'жемчужины', many: 'жемчужин', other: 'жемчужины' })}, но плёнка к ней считается лишним мылом.`,
      'В забеге двенадцать полей. Если бак опустеет, забег закончится, но жемчужины пригодятся в мастерской.',
    ],
    proof: 'А точно короче нельзя?',
    mathsTitle: 'Для любопытных',
    maths:
      'Кратчайшая сеть, соединяющая точки, называется деревом Штейнера. В ней могут появляться собственные узлы, и в каждом сходятся ровно три линии под углом 120 градусов. Мыльные плёнки подчиняются тому же правилу, потому что поверхностное натяжение тянет вдоль каждой плёнки одинаково. Но мыло находит лишь ту сеть, которую не укоротить небольшим сдвигом, а таких сетей с каждым новым колышком становится во много раз больше. Soapway вычисляет для каждого поля действительно кратчайшую сеть, поэтому «идеально» здесь значит именно идеально.',
    keysTitle: 'С клавиатуры',
    keys: 'Стрелки переводят между колышками и плёнками, Enter начинает и заканчивает плёнку, Esc отпускает её, Backspace прокалывает, S завершает поле.',
  },
};

const uk: Dict = {
  pageTitle: 'Soapway: знайди найкоротшу мильну сітку',
  tagline: 'З’єднай кілочки найкоротшою мильною сіткою.',
  noWebgl: {
    title: 'Цей браузер не може намалювати мило',
    text: 'Для гри потрібен WebGL 2. Увімкни апаратне прискорення в налаштуваннях браузера або відкрий сторінку в новішій версії Chrome, Edge, Firefox чи Safari.',
  },
  crash: { title: 'Луснуло те, що не мало лускати', text: 'Забіг збережено на початку цього поля.', reload: 'Перезавантажити' },
  play: 'Грати',
  playSeed: (seed) => `Грати забіг ${seed}`,
  newRun: 'Новий забіг',
  continueRun: 'Продовжити',
  continueAt: (n, of) => `Поле ${n} з ${of}`,
  daily: {
    name: 'Забіг дня',
    best: (n, of) => `Сьогодні: ${n} з ${of}`,
    fresh: 'Один на всіх',
    label: (date) => `Забіг дня, ${date}`,
    boards: (n, of) => `Поля: ${n} з ${of}`,
    stars: (n) => c.uk(n, { one: 'зірка', few: 'зірки', many: 'зірок', other: 'зірки' }),
    marks: 'Поле за полем',
    lost: 'Мило скінчилося',
    copy: 'Скопіювати результат',
    copied: 'Скопійовано',
    copyFail: 'Браузер не дав скопіювати. Виділи текст і скопіюй його:',
  },
  bath: { name: 'Ванна', text: 'Власне поле' },
  workshop: 'Майстерня',
  howTo: 'Як грати',
  settings: 'Налаштування',
  close: 'Закрити',
  back: 'Назад',
  toTitle: 'На головний екран',
  cancel: 'Скасувати',
  depth: {
    label: 'Глибина',
    less: 'Мілкіше',
    more: 'Глибше',
    base: 'Мілина: починати краще звідси',
    rules: { gaps: 'хитріші поля', pops: 'дорожчі проколи', springs: 'слабші джерела', thorns: 'на шип більше', tank: 'менше мила на старті' },
    opened: (d) => `Відкрито глибину ${d}`,
  },
  menu: {
    open: 'Меню',
    title: 'Пауза',
    resume: 'Грати далі',
    giveUp: 'Здатися',
    giveUpAsk: 'Закінчити цей забіг?',
    giveUpText: (pearls) => `Забіг на цьому закінчиться. Усе зароблене (${pearls}) залишиться в тебе.`,
    keep: 'Грати далі',
    seed: (n) => `Номер забігу: ${n}`,
    newAsk: 'Почати новий забіг?',
    newText: (pearls) => `Незавершений забіг на цьому закінчиться. Зароблене в ньому (${pearls}) залишиться в тебе.`,
    newStart: 'Почати новий',
    newKeep: 'Залишити старий',
  },
  sound: { on: 'Звук увімкнено', off: 'Звук вимкнено', label: 'Звук' },
  hud: {
    tank: 'Бак',
    tankFull: (tank, max) => `Мила в баку: ${tank} з ${max}`,
    nextPop: 'Ціна проколу',
    pop: 'Прокол',
    bestHere: 'Рекорд',
    free: 'безкоштовно',
    pearls: 'Перлини',
    step: (n, of) => `Поле ${n} з ${of}`,
    length: 'Довжина',
    charms: 'Амулети',
    lampOn: `До найкращої менш ніж ${percent(CHARM.levelWithin)}`,
    lampOff: `До найкращої понад ${percent(CHARM.levelWithin)}`,
    junctions: (n) => `У найкращій сітці ${c.uk(n, { one: 'вузол', few: 'вузли', many: 'вузлів', other: 'вузла' })}`,
    tray: 'Поле. Стрілки переводять між кілочками й плівками, Enter починає та закінчує плівку, Backspace проколює її, S завершує поле.',
  },
  set: {
    label: 'Готово',
    ready: 'Завершити поле',
    dry: (n) => c.uk(n, { one: 'кілочок ще сухий', few: 'кілочки ще сухі', many: 'кілочків ще сухі', other: 'кілочка ще сухі' }),
    pieces: (n) => `Залишилося з’єднати частин: ${n}`,
    moving: 'Мило ще рухається',
  },
  loading: 'Розставляємо кілочки',
  lessons: {
    three: 'Потягни від одного кілочка до іншого. З’єднай усі три.',
    four: 'Тягнути можна й від плівки. З’єднай усі чотири кілочки.',
    oblong: 'Тут мило може завмерти двома способами, і один коротший. Протягни нову плівку впоперек, щоб змінити сітку.',
    done: 'Усе з’єднано. Якщо сітка подобається, тисни «Готово».',
  },
  tips: {
    ring: (price) => `Вийде кільце, а мило його не тримає: лусне найдовша з решти плівок кільця. Ціна: ${price}.`,
    ringFree: 'Вийде кільце, а мило його не тримає: лусне найдовша з решти плівок кільця.',
    ringDone: 'Кільце луснуло в найдовшому місці. Так одна плівка міняється на іншу.',
    thorn: 'Плівка лускає, якщо торкнеться шипа. Мило на це не витрачається.',
    thornBurst: 'Плівка торкнулася шипа й луснула.',
    sameNet: 'та сама сітка',
    pearl: (n) => `Перлину можна не з’єднувати. З’єднаєш, отримаєш ${c.uk(n, { one: 'перлину', few: 'перлини', many: 'перлин', other: 'перлини' })}, але плівка до неї вважається зайвим милом.`,
  },
  refuse: {
    pop: 'У баку бракує мила, щоб проколоти плівку',
    ring: 'У баку бракує мила, щоб поміняти плівку',
    thorn: 'Заважає шип',
  },
  keys: {
    pin: (n, of) => `Кілочок ${n} з ${of}`,
    pearl: 'Кілочок із перлиною',
    film: 'Плівка',
    started: 'Плівку розпочато. Вибери, де вона закінчиться.',
    cancelled: 'Плівку відпущено',
    joined: 'Плівку натягнуто',
    burst: 'Плівку проколото',
  },
  grade: { perfect: 'Ідеально!', great: 'Чудово', good: 'Добре', rough: 'Слабенько' },
  gradeText: {
    perfect: 'Коротшої сітки не існує.',
    great: 'До найкращої зовсім трішки.',
    good: 'Близько, але золота сітка коротша.',
    rough: 'Золота сітка йде зовсім інакше.',
  },
  result: {
    yours: 'Твоя сітка',
    best: 'Найкоротша',
    waste: 'Зайве мило',
    paid: 'Пішло з бака',
    refund: 'Повернулося в бак',
    pearls: 'Перлини',
    saved: 'Друге дихання! Бак знову не порожній.',
    dry: 'Зайвого мила пішло більше, ніж залишалося в баку.',
    next: 'Далі',
    seeRun: 'Підсумки забігу',
    split: { net: 'сітка', boss: 'бос', thorns: 'шипи', pins: 'перлинні кілочки' },
    announce: (grade, waste, pearls) => `${grade} Зайвого мила: ${waste}. Зароблено: ${pearls}.`,
    stars: (n) => `Зірки: ${n} з 3`,
  },
  pearlCount: (n) => c.uk(n, { one: 'перлина', few: 'перлини', many: 'перлин', other: 'перлини' }),
  soapAmount: (n) => `${n} мила`,
  doors: {
    title: 'Куди далі?',
    bossTitle: 'Шлях лише один',
    pins: (n) => c.uk(n, { one: 'кілочок', few: 'кілочки', many: 'кілочків', other: 'кілочка' }),
    thorns: (n) => c.uk(n, { one: 'шип', few: 'шипи', many: 'шипів', other: 'шипа' }),
    pearls: (n) => c.uk(n, { one: 'перлина', few: 'перлини', many: 'перлин', other: 'перлини' }),
  },
  door: {
    plain: { name: 'Тиха вода', text: 'Лише кілочки, нічого не заважає.' },
    thorns: { name: 'Шипи', text: `Плівка лускає, якщо торкнеться шипа. На ${c.uk(THORNS_PEARLS, { one: 'перлину', few: 'перлини', many: 'перлин', other: 'перлини' })} більше.` },
    pearls: { name: 'Перли', text: `Перлини на кілочках можна не з’єднувати. За кожну отримаєш ${c.uk(PEARL_PIN_PEARLS, { one: 'перлину', few: 'перлини', many: 'перлин', other: 'перлини' })}, але піде мило.` },
    boss: { name: 'Бос', text: `Багато кілочків, шипи й перлина водночас. На ${c.uk(BOSS_PEARLS, { one: 'перлину', few: 'перлини', many: 'перлин', other: 'перлини' })} більше й амулет у нагороду.` },
    shop: { name: 'Крамниця', text: 'Амулети й мило за перлини.' },
    spring: { name: 'Джерело', text: 'Поповнить бак.' },
  },
  charmPick: { title: 'Вибери амулет', text: 'Він залишиться з тобою до кінця забігу.', none: 'Не брати' },
  charm: {
    glycerin: { name: 'Гліцерин', text: `Кожен прокол дешевший на ${percent(1 - CHARM.glycerinFactor)}.` },
    straw: { name: 'Соломинка', text: `Безкоштовно на кожному полі: ${c.uk(CHARM.strawPops, { one: 'прокол', few: 'проколи', many: 'проколів', other: 'проколу' })}.` },
    goggles: { name: 'Окуляри', text: 'Видно, скільки вузлів у найкоротшій сітці.' },
    level: { name: 'Рівень', text: `Лампочка засвічується, коли до найкоротшої сітки менш ніж ${percent(CHARM.levelWithin)}.` },
    barrel: { name: 'Діжка', text: `Бак вміщує на ${figure('uk', CHARM.barrelSoap)} більше, і ти одразу отримуєш ${figure('uk', CHARM.barrelSoap)} мила.` },
    duck: { name: 'Гумова качечка', text: `На кожному полі на ${c.uk(CHARM.duckThorns, { one: 'шип', few: 'шипи', many: 'шипів', other: 'шипа' })} менше.` },
    compass: { name: 'Компас', text: 'Один раз на кожному полі показує місце одного вузла найкоротшої сітки.' },
    ribbon: { name: 'Стрічка', text: `За ідеальну сітку повертається ще ${figure('uk', CHARM.ribbonSoap)} мила.` },
    diver: { name: 'Нирець', text: `Кожен кілочок із перлиною приносить на ${c.uk(CHARM.diverPearls, { one: 'перлину', few: 'перлини', many: 'перлин', other: 'перлини' })} більше.` },
    sponge: { name: 'Губка', text: `Вбирає ${percent(CHARM.spongeShare)} зайвого мила.` },
    cushion: { name: 'Подушка', text: `Перші ${figure('uk', CHARM.cushionSoap)} зайвого мила на кожному полі не рахуються.` },
    wind: { name: 'Друге дихання', text: `Раз за забіг у порожньому баку знову з’являється ${figure('uk', CHARM.windSoap)} мила.` },
    kettle: { name: 'Чайник', text: `Джерела дають у ${c.uk(CHARM.kettleFactor, { one: 'раз', few: 'рази', many: 'разів', other: 'раза' })} більше мила.` },
    penny: { name: 'Щаслива монетка', text: `У крамниці все дешевше на ${c.uk(CHARM.pennyOff, { one: 'перлину', few: 'перлини', many: 'перлин', other: 'перлини' })}.` },
  },
  compass: { use: 'Увімкнути компас', none: 'У найкоротшій сітці тут немає вузлів' },
  shop: {
    title: 'Крамниця',
    text: 'Витрачене тут однаково зарахується для майстерні.',
    soap: { name: 'Брусок мила', text: (n) => `${n} мила одразу в бак.` },
    sold: 'Продано',
    buy: (what, price) => `Купити: ${what}, ціна: ${price}`,
    leave: 'Вийти з крамниці',
    poor: 'Бракує перлин',
    full: 'Бак повний',
    bought: (what) => `Куплено: ${what}`,
    empty: 'Полиці порожні.',
  },
  spring: { title: 'Джерело', text: (n) => `Бак поповнено: +${n}.`, leave: 'Пливти далі' },
  end: {
    won: 'Вийшло!',
    wonText: 'Дванадцять полів позаду, а в баку ще є мило.',
    lost: 'Мило скінчилося',
    lostText: 'Бак спорожнів, але перлини залишаються в тебе.',
    gaveUp: 'Забіг закінчено',
    gaveUpText: 'Зароблені перлини залишаються в тебе.',
    boards: 'Поля',
    perfects: 'Ідеальні сітки',
    streak: 'Ідеальних поспіль',
    banked: 'Перлин у скарбничку',
    again: 'Ще раз',
  },
  shopfront: {
    title: 'Майстерня',
    text: 'Усе, що купиш тут, залишиться з тобою в кожному забігу.',
    bank: 'У скарбничці',
    upgrades: 'Покращення',
    charms: 'Нові амулети',
    themes: 'Кольори',
    max: 'Межа',
    owned: 'Є',
    use: 'Вибрати',
    using: 'Вибрано',
    level: (n, of) => `Рівень ${n} з ${of}`,
  },
  upgrade: {
    tank: { name: 'Більший бак', text: `На старті на ${figure('uk', UPGRADE.tankSoap)} мила більше.` },
    pops: { name: 'Легка рука', text: `На кожному полі ще ${c.uk(UPGRADE.freePops, { one: 'безкоштовний прокол', few: 'безкоштовні проколи', many: 'безкоштовних проколів', other: 'безкоштовного проколу' })}.` },
    head: { name: 'Фора', text: 'Забіг починається з вибору амулета.' },
    door: { name: 'Третій шлях', text: 'Вибір із трьох шляхів замість двох.' },
    purse: { name: 'Гаманець', text: `На старті на ${c.uk(UPGRADE.pursePearls, { one: 'перлину', few: 'перлини', many: 'перлин', other: 'перлини' })} більше.` },
  },
  theme: { lagoon: 'Лагуна', sherbet: 'Щербет', meadow: 'Лука', dusk: 'Сутінки' },
  options: {
    language: 'Мова',
    sound: 'Звуки',
    motion: 'Менше руху',
    motionText: 'Мило заспокоюється одразу, і ніщо не гойдається.',
    on: 'Увімк.',
    off: 'Вимк.',
  },
  help: {
    title: 'Як грати',
    steps: [
      'Потягни від кілочка чи плівки до іншого кілочка чи плівки, і між ними натягнеться нова. З’єднай усі кілочки.',
      'Мило саме стягується якнайкоротше, але форму сітки задаєш ти. Інша форма може виявитися коротшою.',
      'Якщо нова плівка замикає кільце, у ньому лускає найдовша з решти. Так одна плівка міняється на іншу. Щоб проколоти плівку, торкнися її.',
      'Кожна заміна і кожен прокол беруть трохи мила з бака. Коли натиснеш «Готово», з бака спишеться й усе, на що твоя сітка довша за найкоротшу.',
      'Плівка, протягнута через іншу плівку або кілочок, там і зупиниться.',
      `Перлини можна не з’єднувати. За кожну отримаєш ${c.uk(PEARL_PIN_PEARLS, { one: 'перлину', few: 'перлини', many: 'перлин', other: 'перлини' })}, але плівка до неї вважається зайвим милом.`,
      'У забігу дванадцять полів. Якщо бак спорожніє, забіг закінчиться, але перлини знадобляться в майстерні.',
    ],
    proof: 'А точно коротше не можна?',
    mathsTitle: 'Для допитливих',
    maths:
      'Найкоротша мережа, що з’єднує точки, називається деревом Штейнера. У ній можуть з’являтися власні вузли, і в кожному сходяться рівно три лінії під кутом 120 градусів. Мильні плівки підкоряються тому самому правилу, бо поверхневий натяг тягне вздовж кожної плівки однаково. Але мило знаходить лише ту мережу, яку не вкоротити невеликим зсувом, а таких мереж із кожним новим кілочком стає в багато разів більше. Soapway обчислює для кожного поля справді найкоротшу мережу, тому «ідеально» тут означає саме ідеально.',
    keysTitle: 'З клавіатури',
    keys: 'Стрілки переводять між кілочками й плівками, Enter починає та закінчує плівку, Esc відпускає її, Backspace проколює, S завершує поле.',
  },
};

const dicts: Record<Lang, Dict> = { en, ru, uk };
let current: Lang = 'en';
let decimals = new Intl.NumberFormat('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
let exact = new Intl.NumberFormat('en', { maximumFractionDigits: 3 });
let loose = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });

export const isLang = (x: unknown): x is Lang => x === 'en' || x === 'ru' || x === 'uk';

export function browserLang(): Lang {
  for (const tag of navigator.languages?.length ? navigator.languages : [navigator.language]) {
    const base = tag?.toLowerCase().split('-')[0];
    if (isLang(base)) return base;
  }
  return 'en';
}

export function setLang(lang: Lang): void {
  current = lang;
  decimals = new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  exact = new Intl.NumberFormat(lang, { maximumFractionDigits: 3 });
  loose = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
  document.documentElement.lang = lang;
  document.title = dicts[lang].pageTitle;
}

export const lang = (): Lang => current;
export const dictOf = (lang: Lang): Dict => dicts[lang];
/** the dictionary in use */
export const t = (): Dict => dicts[current];
/** 8.25, or 8,25 */
export const num = (n: number): string => decimals.format(Math.abs(n) < 0.005 ? 0 : n);
/** as short as it can be: 4, 1.5, 0.25 */
export const short = (n: number): string => loose.format(n);
/** a price, exact to the eighth: 0.25, 0.125 */
export const cost = (n: number): string => exact.format(n);
