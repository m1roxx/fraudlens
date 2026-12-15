from fraudlens.modules.analytics.domain.summary import TIMELINE_DAYS, CallStatistics, Summary
from fraudlens.shared.domain.clock import utcnow


class GetSummary:
    def __init__(self, statistics: CallStatistics) -> None:
        self._statistics = statistics

    async def __call__(self) -> Summary:
        return await self._statistics.summary(now=utcnow(), days=TIMELINE_DAYS)
