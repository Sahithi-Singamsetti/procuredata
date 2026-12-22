from pydantic import BaseModel, Field


class ExtractRequest(BaseModel):
    """Descriptions to pull a brand and part number out of (one purchase per item)."""

    descriptions: list[str] = Field(min_length=1, max_length=200)
