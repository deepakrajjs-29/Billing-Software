from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel

ActivityCategory = Literal[
    "product",
    "inventory",
    "purchase",
    "supplier",
    "customer",
    "billing",
    "sales_return",
    "settings",
]


class ActivityLogRead(BaseModel):
    id: int
    created_at: datetime
    action_type: str
    category: str
    entity_type: str
    entity_id: str | None
    entity_reference: str | None
    summary: str
    operator_name: str | None
    operator_identity_note: str = (
        "Unverified workspace operator label (no authentication system)."
    )


class ActivityLogDetail(ActivityLogRead):
    before_data: dict[str, Any] | None
    after_data: dict[str, Any] | None
    metadata_json: dict[str, Any] | None


class ActivityLogListResponse(BaseModel):
    items: list[ActivityLogRead]
    total: int
    page: int
    page_size: int
    total_pages: int
