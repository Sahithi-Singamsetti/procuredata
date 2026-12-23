
import json
import sys
import tempfile
from pathlib import Path
from io import BytesIO

from fastapi.responses import FileResponse, StreamingResponse

import pandas as pd
from fastapi import APIRouter, File, HTTPException, UploadFile

from backend.app.schemas.column_mapper import (
    ReviewRequest,
    STANDARD_FIELDS,
)


# --------------------------------------------------
# Import existing Module 3 mapper
# --------------------------------------------------

PROJECT_ROOT = Path(__file__).resolve().parents[3]

MAPPER_SRC = (
    PROJECT_ROOT
    / "modules"
    / "03_column_mapper"
    / "src"
)

RESULTS_DIR = MAPPER_SRC.parent / "results"
SAMPLE_FILE = MAPPER_SRC.parent / "data" / "input" / "sample_export.csv"

sys.path.insert(0, str(MAPPER_SRC))

from map_columns_rule_based import map_columns_rule_based


# --------------------------------------------------
# Router configuration
# --------------------------------------------------

router = APIRouter(
    prefix="/api/column-mapper",
    tags=["Smart Column Mapper"],
)


# --------------------------------------------------
# 1. Automatic Column Mapping
# --------------------------------------------------

@router.post("/map")
async def map_uploaded_columns(
    file: UploadFile = File(...)
):
    """
    Upload a procurement CSV file and automatically
    map its headers to the standard procurement schema.
    """

    # Validate uploaded filename.
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=400,
            detail="Please upload a CSV file.",
        )

    temp_path = None

    try:
        # Read uploaded file.
        file_content = await file.read()

        if not file_content:
            raise HTTPException(
                status_code=400,
                detail="The uploaded CSV file is empty.",
            )

        # Save file temporarily.
        with tempfile.NamedTemporaryFile(
            delete=False,
            suffix=".csv",
        ) as temp_file:

            temp_file.write(file_content)
            temp_path = temp_file.name

        # Read dataset.
        df = pd.read_csv(temp_path)

        # Run existing Python mapping engine.
        results = map_columns_rule_based(temp_path)

        # Calculate mapping statistics.
        matched_count = int(
            (results["status"] == "matched").sum()
        )

        review_count = int(
            (results["status"] == "needs_review").sum()
        )

        # Convert preview to JSON-safe data.
        preview = json.loads(
            df.head(10).to_json(
                orient="records",
                date_format="iso",
            )
        )

        # Convert mappings to JSON-safe data.
        mappings = json.loads(
            results.to_json(
                orient="records",
            )
        )

        return {
            "filename": file.filename,
            "total_rows": int(df.shape[0]),
            "total_columns": int(df.shape[1]),
            "preview": preview,
            "summary": {
                "total_columns": int(len(results)),
                "automatically_mapped": matched_count,
                "needs_review": review_count,
            },
            "mappings": mappings,
        }

    except HTTPException:
        raise

    except pd.errors.EmptyDataError:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file does not contain a valid CSV dataset.",
        )

    except pd.errors.ParserError:
        raise HTTPException(
            status_code=400,
            detail="Unable to parse the uploaded CSV file.",
        )

    except UnicodeDecodeError:
        raise HTTPException(
            status_code=400,
            detail="The CSV encoding could not be read. Please upload a UTF-8 CSV file.",
        )

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="An unexpected error occurred while mapping the CSV file.",
        )

    finally:
        # Remove temporary file.
        if temp_path is not None:
            Path(temp_path).unlink(missing_ok=True)


# --------------------------------------------------
# 2. Manual Mapping Review
# --------------------------------------------------

@router.post("/review")
def review_column_mappings(
    request: ReviewRequest
):
    """
    Apply manual field assignments to columns
    that require human review.
    """

    # Convert Pydantic models into dictionaries.
    mappings = [
        mapping.model_dump()
        for mapping in request.mappings
    ]

    # Identify headers requiring review.
    review_headers = {
        mapping["original_header"]
        for mapping in mappings
        if mapping["status"] == "needs_review"
    }

    # Reject assignments for unknown or already mapped headers.
    invalid_headers = [
        header
        for header in request.assignments
        if header not in review_headers
    ]

    if invalid_headers:
        raise HTTPException(
            status_code=400,
            detail=(
                "These headers are not awaiting review: "
                f"{invalid_headers}"
            ),
        )

    # Validate selected standard fields.
    for header, field in request.assignments.items():

        if field is not None and field not in STANDARD_FIELDS:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Invalid standard field selected "
                    f"for '{header}'."
                ),
            )

    # Reserve fields already assigned automatically.
    assigned_fields = {
        mapping["standard_field"]
        for mapping in mappings
        if mapping["status"] == "matched"
        and mapping["standard_field"] is not None
    }

    # Apply manual assignments.
    for mapping in mappings:

        header = mapping["original_header"]

        if mapping["status"] != "needs_review":
            continue

        selected_field = request.assignments.get(header)

        if selected_field is None:
            continue

        # Prevent duplicate field assignments.
        if selected_field in assigned_fields:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"'{selected_field}' is already "
                    "assigned to another column."
                ),
            )

        mapping["standard_field"] = selected_field
        mapping["status"] = "manually_mapped"
        mapping["confidence"] = "Manual Review"

        assigned_fields.add(selected_field)

    # Calculate final mapping statistics.
    automatically_mapped = sum(
        mapping["status"] == "matched"
        for mapping in mappings
    )

    manually_mapped = sum(
        mapping["status"] == "manually_mapped"
        for mapping in mappings
    )

    needs_review = sum(
        mapping["status"] == "needs_review"
        for mapping in mappings
    )

    return {
        "summary": {
            "total_columns": len(mappings),
            "automatically_mapped": automatically_mapped,
            "manually_mapped": manually_mapped,
            "needs_review": needs_review,
        },
        "mappings": mappings,
    }


@router.post("/export")
def export_column_mappings(request: ReviewRequest):
    """
    Export final column mapping results as a CSV file.
    """

    mappings = [
        mapping.model_dump()
        for mapping in request.mappings
    ]

    results_df = pd.DataFrame(mappings)

    csv_buffer = BytesIO(
        results_df.to_csv(index=False).encode("utf-8")
    )

    return StreamingResponse(
        csv_buffer,
        media_type="text/csv",
        headers={
            "Content-Disposition": (
                'attachment; filename="column_mapping_results.csv"'
            )
        },
    )


# --------------------------------------------------
# 4. Sample file and test results
# --------------------------------------------------

@router.get("/sample-file")
def get_sample_file():
    """A small purchase export with unusual headers, to try the mapper with."""

    return FileResponse(SAMPLE_FILE, media_type="text/csv", filename="sample_export.csv")


def summarise(rows: pd.DataFrame) -> dict:
    matched = rows["status"] == "matched"

    return {
        "headers": len(rows),
        "right": int(rows["correct"].sum()),
        "wrong": int((matched & ~rows["correct"]).sum()),
        "review": int((~matched).sum()),
    }


@router.get("/results")
def get_results():
    """Both methods on the brief's 20 files and on 20 new files."""

    try:
        first = {
            "original": pd.read_csv(RESULTS_DIR / "evaluation_results.csv"),
            "rules": pd.read_csv(RESULTS_DIR / "rule_based_evaluation_results.csv"),
        }
        new = pd.read_csv(RESULTS_DIR / "new_test_results.csv", keep_default_na=False)
    except FileNotFoundError:
        raise HTTPException(
            status_code=503,
            detail="The test results are missing. Run the evaluation scripts in modules/03_column_mapper/src first.",
        )

    # Rows without a field are other columns, which must be left alone.
    others = new[new["actual_field"] == ""]
    fields = new[new["actual_field"] != ""]
    rules = fields[fields["method"] == "Rule-based"]
    asked = rules[rules["status"] != "matched"]

    return {
        "first": {method: summarise(rows) for method, rows in first.items()},
        "new": {
            "original": summarise(fields[fields["method"] == "Original"]),
            "rules": summarise(rules),
        },
        "other_columns": int((others["method"] == "Rule-based").sum()),
        "other_columns_mapped": int(((others["method"] == "Rule-based") & ~others["correct"]).sum()),
        "asked": [
            {"field": field, "headers": list(dict.fromkeys(part["original_header"]))}
            for field, part in asked.groupby("actual_field", sort=False)
        ],
    }
