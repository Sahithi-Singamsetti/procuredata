from typing import Literal

from pydantic import BaseModel, Field


class ReviewDecisionRequest(BaseModel):
    """A reviewer's decision on one supplier pair."""

    pair_type: Literal["candidate", "collision"]
    uei_1: str = Field(min_length=1)
    uei_2: str = Field(min_length=1)
    # "pending" clears an earlier decision (undo).
    decision: Literal["same", "different", "pending"]
    note: str = Field(default="", max_length=500)
