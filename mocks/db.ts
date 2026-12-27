import type {
  AnalysisJob,
  Assignee,
  CallDetail,
  CallLanguage,
  Notification,
  Scenario,
  TranscriptSegment,
  User,
  Verdict,
} from '@/shared/api';

/**
 * In-memory database of the mock backend. Everything here is synthetic:
 * the calls are generated from a few scripted templates with a seeded
 * random generator, so every start of the app shows the same data.
 */

export interface StoredUser extends User {
  password: string;
}

export interface StoredCall extends CallDetail {
  groundTruth: Verdict;
  /** The user whose upload the mock attached to this call. */
  uploadedBy?: string;
  /** The uploaded file, for the calls the mock attached one to. */
  recording?: Blob;
}

export interface StoredAnalysis extends AnalysisJob {
  requestedBy: string;
  /** When the mock considers the job finished. */
  readyAt: number;
  file: Blob;
}

export interface StoredNotification extends Notification {
  /** The only user who gets it; without it everyone does. */
  userId?: string;
}

export interface MockDb {
  users: StoredUser[];
  calls: StoredCall[];
  analyses: StoredAnalysis[];
  notifications: StoredNotification[];
}

export const DEMO_EMAIL = 'researcher@fraudlens.dev';
export const DEMO_PASSWORD = 'demo1234';
/** The research lead and the administrator of the demo. The password is the same. */
export const DEMO_MANAGER_EMAIL = 'manager@fraudlens.dev';
export const DEMO_ADMIN_EMAIL = 'admin@fraudlens.dev';

/** The analysts of the demo. The first one is the demo account. */
const ANALYSTS: [Assignee, ...Assignee[]] = [
  { id: 'u-1', name: 'Demo Researcher' },
  { id: 'u-3', name: 'Aigerim Annotator' },
  { id: 'u-4', name: 'Daniyar Reviewer' },
];

type Line = [speaker: TranscriptSegment['speaker'], text: string, flagged?: boolean];

interface Template {
  scenario: Scenario;
  language: CallLanguage;
  lines: Line[];
}

const FRAUD_TEMPLATES: Template[] = [
  {
    scenario: 'bank',
    language: 'ru',
    lines: [
      ['caller', 'Здравствуйте, вас беспокоит служба безопасности банка.', true],
      ['callee', 'Здравствуйте, что случилось?'],
      ['caller', 'По вашей карте зафиксирована подозрительная операция. Чтобы её отменить, назовите код из SMS.', true],
      ['callee', 'Какой код? Я ничего не оформлял.'],
      ['caller', 'Не кладите трубку, иначе деньги будут списаны. Продиктуйте код прямо сейчас.', true],
    ],
  },
  {
    scenario: 'police',
    language: 'ru',
    lines: [
      ['caller', 'Это следователь управления полиции. На ваше имя мошенники оформляют кредит.', true],
      ['callee', 'Как это возможно?'],
      ['caller', 'Разговор конфиденциальный, никому о нём не сообщайте.', true],
      ['callee', 'Что мне делать?'],
      ['caller', 'Нужно срочно перевести средства на безопасный счёт.', true],
    ],
  },
  {
    scenario: 'operator',
    language: 'ru',
    lines: [
      ['caller', 'Вас приветствует оператор сотовой связи. Срок действия вашей SIM-карты истекает сегодня.', true],
      ['callee', 'Я не знал об этом.'],
      ['caller', 'Для продления назовите код, который придёт вам в сообщении.', true],
      ['callee', 'Сейчас посмотрю.'],
    ],
  },
  {
    scenario: 'government',
    language: 'kk',
    lines: [
      ['caller', 'Сәлеметсіз бе, сізге eGov порталынан хабарласып тұрмыз.', true],
      ['callee', 'Сәлеметсіз бе.'],
      ['caller', 'Сіздің атыңызға өтініш тіркелді. Растау үшін SMS-кодты айтыңыз.', true],
      ['callee', 'Қандай өтініш?'],
      ['caller', 'Кодты қазір айтпасаңыз, шотыңыз бұғатталады.', true],
    ],
  },
  {
    scenario: 'bank',
    language: 'kk',
    lines: [
      ['caller', 'Сәлеметсіз бе, мен банктің қауіпсіздік қызметіненмін.', true],
      ['caller', 'Сіздің шотыңыздан күдікті аударым жасалды.', true],
      ['callee', 'Мен ешқандай аударым жасаған жоқпын.'],
      ['caller', 'Ақшаңызды сақтау үшін оны қауіпсіз шотқа аудару керек.', true],
    ],
  },
  {
    scenario: 'police',
    language: 'mixed',
    lines: [
      ['caller', 'Сәлеметсіз бе, это следователь департамента полиции.', true],
      ['callee', 'Иә, тыңдап тұрмын.'],
      ['caller', 'На ваше имя оформлен кредит, қазір ешкімге айтпаңыз.', true],
      ['caller', 'Нужно перевести деньги на безопасный счёт.', true],
    ],
  },
];

const LEGIT_TEMPLATES: Template[] = [
  {
    scenario: 'none',
    language: 'ru',
    lines: [
      ['caller', 'Добрый день, курьерская служба. Ваш заказ будет доставлен сегодня после трёх.'],
      ['callee', 'Хорошо, я буду дома.'],
      ['caller', 'Спасибо, до свидания.'],
    ],
  },
  {
    scenario: 'none',
    language: 'ru',
    lines: [
      ['caller', 'Здравствуйте, это клиника. Напоминаем о приёме завтра в десять утра.'],
      ['callee', 'Спасибо, я приду.'],
    ],
  },
  {
    scenario: 'none',
    language: 'kk',
    lines: [
      ['caller', 'Сәлем, кешке үйде боласың ба?'],
      ['callee', 'Иә, сағат жетіден кейін боламын.'],
      ['caller', 'Жақсы, сонда кездесеміз.'],
    ],
  },
  {
    scenario: 'none',
    language: 'mixed',
    lines: [
      ['caller', 'Сәлем, ты сегодня на работе?'],
      ['callee', 'Иә, до шести.'],
      ['caller', 'Жақсы, тогда вечером созвонимся.'],
    ],
  },
];

/** Small seeded generator (mulberry32) so the data set is reproducible. */
function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const round2 = (value: number) => Math.round(value * 100) / 100;

const DAY_MS = 24 * 60 * 60 * 1000;
export const TIMELINE_DAYS = 14;

function createCalls(count: number, now: number): StoredCall[] {
  const random = createRandom(2026);
  const between = (min: number, max: number) => min + random() * (max - min);
  const pick = <T>(items: T[]): T => items[Math.floor(random() * items.length)] as T;

  const calls: StoredCall[] = [];
  for (let index = 0; index < count; index += 1) {
    const isFraud = random() < 0.4;
    const template = pick(isFraud ? FRAUD_TEMPLATES : LEGIT_TEMPLATES);

    // A minority of fraud calls use a synthetic voice, which the spoof detector picks up.
    const synthetic = isFraud && random() < 0.3;
    const text = isFraud ? between(0.62, 0.98) : between(0.02, 0.38);
    const audio = isFraud ? between(0.45, 0.95) : between(0.03, 0.5);
    const spoof = synthetic ? between(0.7, 0.97) : between(0.02, 0.25);
    const fused = clamp01(0.5 * text + 0.3 * audio + 0.2 * spoof + between(-0.12, 0.16));
    const predicted: Verdict = fused >= 0.5 ? 'fraud' : 'legit';

    const transcript = template.lines.map<TranscriptSegment>(([speaker, line, flagged], lineIndex) => ({
      offsetSec: 2 + lineIndex * 6 + Math.floor(between(0, 3)),
      speaker,
      text: line,
      flagged: flagged ?? false,
      risk: null,
    }));
    const lastOffset = transcript.at(-1)?.offsetSec ?? 0;
    const reviewed = random() < 0.35;
    const groundTruth: Verdict = isFraud ? 'fraud' : 'legit';

    calls.push({
      id: `C-${1000 + index}`,
      startedAt: new Date(now - between(0, TIMELINE_DAYS - 0.2) * DAY_MS).toISOString(),
      durationSec: lastOffset + Math.floor(between(6, 40)),
      language: template.language,
      scenario: template.scenario,
      scores: {
        text: round2(text),
        audio: round2(audio),
        spoof: round2(spoof),
        fused: round2(fused),
      },
      predicted,
      detectionDelaySec: predicted === 'fraud' ? round2(between(6, Math.max(8, lastOffset))) : null,
      reviewStatus: reviewed ? (isFraud ? 'confirmed_fraud' : 'confirmed_legit') : 'pending',
      reviewedBy: reviewed ? ANALYSTS[0].name : null,
      // Reviewed calls stay with their reviewer. Of the others every second one waits
      // for the manager, and the rest are shared between the analysts.
      assignee: reviewed ? ANALYSTS[0] : index % 2 ? (ANALYSTS[Math.floor(index / 2) % ANALYSTS.length] ?? null) : null,
      hasRecording: false,
      transcript,
      groundTruth,
    });
  }
  return calls;
}

/** What the analyser `text` returns: no scenario, no scores without a model, a risk after every utterance. */
function createTextOnlyCall(now: number): StoredCall {
  const lines: [offsetSec: number, risk: number, ...Line][] = [
    [1.2, 0.45, 'caller', 'Вас приветствует оператор сотовой связи. Срок действия вашей SIM-карты истекает сегодня.'],
    [7.9, 0.47, 'callee', 'Я не знал об этом.'],
    [10.6, 0.85, 'caller', 'Для продления назовите код, который придёт вам в сообщении.'],
    [17.8, 0.87, 'callee', 'Сейчас посмотрю.'],
  ];
  return {
    id: 'C-1120',
    startedAt: new Date(now - DAY_MS).toISOString(),
    durationSec: 27,
    language: 'ru',
    scenario: null,
    scores: { text: 0.87, audio: null, spoof: null, fused: 0.87 },
    predicted: 'fraud',
    detectionDelaySec: 16.4,
    reviewStatus: 'pending',
    reviewedBy: null,
    assignee: ANALYSTS[0],
    hasRecording: false,
    transcript: lines.map(([offsetSec, risk, speaker, text]) => ({ offsetSec, speaker, text, flagged: false, risk })),
    groundTruth: 'fraud',
  };
}

export function createDb(now: number = Date.now()): MockDb {
  return {
    users: [
      {
        id: 'u-1',
        email: DEMO_EMAIL,
        password: DEMO_PASSWORD,
        name: 'Demo Researcher',
        organization: 'Astana IT University',
        role: 'analyst',
      },
      {
        id: 'u-2',
        email: DEMO_ADMIN_EMAIL,
        password: DEMO_PASSWORD,
        name: 'Demo Administrator',
        organization: 'Astana IT University',
        role: 'admin',
      },
      {
        id: 'u-5',
        email: DEMO_MANAGER_EMAIL,
        password: DEMO_PASSWORD,
        name: 'Demo Research Lead',
        organization: 'Astana IT University',
        role: 'manager',
      },
      {
        id: 'u-3',
        email: 'annotator@fraudlens.dev',
        password: DEMO_PASSWORD,
        name: 'Aigerim Annotator',
        organization: 'Astana IT University',
        role: 'analyst',
      },
      {
        id: 'u-4',
        email: 'reviewer@fraudlens.dev',
        password: DEMO_PASSWORD,
        name: 'Daniyar Reviewer',
        organization: 'Partner bank, anti-fraud unit',
        role: 'analyst',
      },
    ],
    calls: [...createCalls(120, now), createTextOnlyCall(now)].sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    analyses: [],
    notifications: [
      {
        id: 'n-2',
        kind: 'warning',
        title: 'High-risk calls are waiting',
        body: 'Several calls with a fused score above 0.8 have not been reviewed yet.',
        createdAt: new Date(now - 35 * 60 * 1000).toISOString(),
        read: false,
      },
      {
        id: 'n-1',
        kind: 'info',
        title: 'Corpus updated',
        body: 'New synthetic calls were added to the demo corpus.',
        createdAt: new Date(now - 5 * 60 * 60 * 1000).toISOString(),
        read: true,
      },
    ],
  };
}
