from pydantic import BaseModel, Field


class ClassifyRequest(BaseModel):
    """Descriptions to put into categories (one purchase per item)."""

    descriptions: list[str] = Field(min_length=1, max_length=200)
