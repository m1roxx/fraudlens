from datetime import datetime

from fraudlens.modules.analyses.domain.analysis import AnalysisStatus
from fraudlens.shared.api.schemas import ApiModel


class AnalysisOut(ApiModel):
    id: str
    file_name: str
    status: AnalysisStatus
    analyzer: str
    created_at: datetime
    finished_at: datetime | None
    call_id: str | None
    error: str | None
