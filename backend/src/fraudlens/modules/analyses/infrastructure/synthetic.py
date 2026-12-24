"""Scripted synthetic calls: the data behind the stub analyser and the demo corpus.

Nothing here comes from a model. The same templates as in the frontend mock
(``mocks/db.ts``) are combined with a seeded random generator.
"""

from dataclasses import dataclass
from random import Random

from fraudlens.modules.analyses.domain.analysis import AnalysisResult
from fraudlens.modules.analyses.events import Segment

type Line = tuple[str, str, bool]


@dataclass(frozen=True, slots=True)
class Template:
    scenario: str
    language: str
    lines: tuple[Line, ...]


FRAUD_TEMPLATES = (
    Template(
        "bank",
        "ru",
        (
            ("caller", "Здравствуйте, вас беспокоит служба безопасности банка.", True),
            ("callee", "Здравствуйте, что случилось?", False),
            (
                "caller",
                "По вашей карте зафиксирована подозрительная операция. Чтобы её отменить, назовите код из SMS.",
                True,
            ),
            ("callee", "Какой код? Я ничего не оформлял.", False),
            ("caller", "Не кладите трубку, иначе деньги будут списаны. Продиктуйте код прямо сейчас.", True),
        ),
    ),
    Template(
        "police",
        "ru",
        (
            ("caller", "Это следователь управления полиции. На ваше имя мошенники оформляют кредит.", True),
            ("callee", "Как это возможно?", False),
            ("caller", "Разговор конфиденциальный, никому о нём не сообщайте.", True),
            ("callee", "Что мне делать?", False),
            ("caller", "Нужно срочно перевести средства на безопасный счёт.", True),
        ),
    ),
    Template(
        "operator",
        "ru",
        (
            (
                "caller",
                "Вас приветствует оператор сотовой связи. Срок действия вашей SIM-карты истекает сегодня.",
                True,
            ),
            ("callee", "Я не знал об этом.", False),
            ("caller", "Для продления назовите код, который придёт вам в сообщении.", True),
            ("callee", "Сейчас посмотрю.", False),
        ),
    ),
    Template(
        "government",
        "kk",
        (
            ("caller", "Сәлеметсіз бе, сізге eGov порталынан хабарласып тұрмыз.", True),
            ("callee", "Сәлеметсіз бе.", False),
            ("caller", "Сіздің атыңызға өтініш тіркелді. Растау үшін SMS-кодты айтыңыз.", True),
            ("callee", "Қандай өтініш?", False),
            ("caller", "Кодты қазір айтпасаңыз, шотыңыз бұғатталады.", True),
        ),
    ),
    Template(
        "bank",
        "kk",
        (
            ("caller", "Сәлеметсіз бе, мен банктің қауіпсіздік қызметіненмін.", True),
            ("caller", "Сіздің шотыңыздан күдікті аударым жасалды.", True),
            ("callee", "Мен ешқандай аударым жасаған жоқпын.", False),
            ("caller", "Ақшаңызды сақтау үшін оны қауіпсіз шотқа аудару керек.", True),
        ),
    ),
    Template(
        "police",
        "mixed",
        (
            ("caller", "Сәлеметсіз бе, это следователь департамента полиции.", True),
            ("callee", "Иә, тыңдап тұрмын.", False),
            ("caller", "На ваше имя оформлен кредит, қазір ешкімге айтпаңыз.", True),
            ("caller", "Нужно перевести деньги на безопасный счёт.", True),
        ),
    ),
)

LEGIT_TEMPLATES = (
    Template(
        "none",
        "ru",
        (
            (
                "caller",
                "Добрый день, курьерская служба. Ваш заказ будет доставлен сегодня после трёх.",
                False,
            ),
            ("callee", "Хорошо, я буду дома.", False),
            ("caller", "Спасибо, до свидания.", False),
        ),
    ),
    Template(
        "none",
        "ru",
        (
            ("caller", "Здравствуйте, это клиника. Напоминаем о приёме завтра в десять утра.", False),
            ("callee", "Спасибо, я приду.", False),
        ),
    ),
    Template(
        "none",
        "kk",
        (
            ("caller", "Сәлем, кешке үйде боласың ба?", False),
            ("callee", "Иә, сағат жетіден кейін боламын.", False),
            ("caller", "Жақсы, сонда кездесеміз.", False),
        ),
    ),
    Template(
        "none",
        "mixed",
        (
            ("caller", "Сәлем, ты сегодня на работе?", False),
            ("callee", "Иә, до шести.", False),
            ("caller", "Жақсы, тогда вечером созвонимся.", False),
        ),
    ),
)


def _clamp01(value: float) -> float:
    return min(1.0, max(0.0, value))


def synthesize(
    rng: Random, *, language: str | None = None, duration_sec: int | None = None
) -> tuple[AnalysisResult, bool]:
    """One scripted call and whether it is fraud by construction.

    ``language`` narrows the choice of the template; ``duration_sec`` (the real
    length of a recording) stretches the transcript over it.
    """
    is_fraud = rng.random() < 0.4
    templates = FRAUD_TEMPLATES if is_fraud else LEGIT_TEMPLATES
    template = rng.choice([t for t in templates if language in (None, t.language)] or templates)

    # A minority of fraud calls use a synthetic voice, which the spoof detector picks up.
    synthetic_voice = is_fraud and rng.random() < 0.3
    text = rng.uniform(0.62, 0.98) if is_fraud else rng.uniform(0.02, 0.38)
    audio = rng.uniform(0.45, 0.95) if is_fraud else rng.uniform(0.03, 0.5)
    spoof = rng.uniform(0.7, 0.97) if synthetic_voice else rng.uniform(0.02, 0.25)
    fused = _clamp01(0.5 * text + 0.3 * audio + 0.2 * spoof + rng.uniform(-0.12, 0.16))

    offsets = [2.0 + index * 6 + rng.randrange(3) for index in range(len(template.lines))]
    scripted_duration = int(offsets[-1]) + rng.randrange(6, 40)
    if duration_sec is not None and duration_sec > 0:
        scale = duration_sec / scripted_duration
        offsets = [round(offset * scale, 1) for offset in offsets]
    else:
        duration_sec = scripted_duration

    transcript = tuple(
        Segment(offset_sec=offset, speaker=speaker, text=line, flagged=flagged)
        for offset, (speaker, line, flagged) in zip(offsets, template.lines, strict=True)
    )
    delay = round(rng.uniform(min(6.0, offsets[-1]), max(8.0, offsets[-1])), 2) if fused >= 0.5 else None
    result = AnalysisResult(
        duration_sec=duration_sec,
        language=template.language,
        scenario=template.scenario,
        text_score=round(text, 2),
        audio_score=round(audio, 2),
        spoof_score=round(spoof, 2),
        fused_score=round(fused, 2),
        detection_delay_sec=delay,
        transcript=transcript,
    )
    return result, is_fraud
