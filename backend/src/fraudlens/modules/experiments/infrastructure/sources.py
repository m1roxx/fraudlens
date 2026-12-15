import asyncio
import json
from pathlib import Path

from fraudlens.modules.experiments.domain.report import ExperimentsReport, ModelResult, StreamingPoint

# Placeholder numbers for the interface. They are NOT experimental results.
PLACEHOLDER = ExperimentsReport(
    synthetic=True,
    models=(
        ModelResult("text_only", f1=0.87, roc_auc=0.93, eer=0.13, delay_sec=21),
        ModelResult("audio_only", f1=0.79, roc_auc=0.86, eer=0.21, delay_sec=17),
        ModelResult("early_fusion", f1=0.89, roc_auc=0.94, eer=0.115, delay_sec=19),
        ModelResult("late_fusion", f1=0.905, roc_auc=0.952, eer=0.1, delay_sec=18),
        ModelResult("attention_fusion", f1=0.931, roc_auc=0.971, eer=0.074, delay_sec=14),
    ),
    streaming=(
        StreamingPoint(window_sec=5, f1=0.78, delay_sec=7),
        StreamingPoint(window_sec=10, f1=0.86, delay_sec=11),
        StreamingPoint(window_sec=15, f1=0.905, delay_sec=14),
        StreamingPoint(window_sec=20, f1=0.925, delay_sec=19),
        StreamingPoint(window_sec=30, f1=0.935, delay_sec=27),
    ),
)


class PlaceholderExperiments:
    async def load(self) -> ExperimentsReport:
        return PLACEHOLDER


class JsonFileExperiments:
    """Real results exported by the training code, in the JSON shape of the API response."""

    def __init__(self, path: Path) -> None:
        self._path = path

    async def load(self) -> ExperimentsReport:
        data = json.loads(await asyncio.to_thread(self._path.read_text, encoding="utf-8"))
        return ExperimentsReport(
            synthetic=bool(data.get("synthetic", False)),
            models=tuple(
                ModelResult(m["id"], f1=m["f1"], roc_auc=m["rocAuc"], eer=m["eer"], delay_sec=m["delaySec"])
                for m in data["models"]
            ),
            streaming=tuple(
                StreamingPoint(window_sec=p["windowSec"], f1=p["f1"], delay_sec=p["delaySec"])
                for p in data["streaming"]
            ),
        )
