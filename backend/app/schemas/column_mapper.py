
from typing import Literal

from pydantic import BaseModel


STANDARD_FIELDS = [
    "description",
    "quantity",
    "unit_price",
    "total_spend",
    "supplier",
    "manufacturer",
    "part_number",
    "date",
]


class MappingRow(BaseModel):
    original_header: str
    standard_field: str | None = None
    score: float
    status: Literal[
        "matched",
        "needs_review",
        "manually_mapped",
    ]
    confidence: str


class ReviewRequest(BaseModel):
    mappings: list[MappingRow]
    assignments: dict[str, str | None]
