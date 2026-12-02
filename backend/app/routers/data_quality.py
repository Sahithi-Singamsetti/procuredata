
from pathlib import Path
import importlib
import tempfile

import pandas as pd

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse


# Project paths
PROJECT_ROOT = Path(__file__).resolve().parents[3]
MODULE_DIR = PROJECT_ROOT / "modules" / "02_data_quality"

# Import existing Python modules
validate_data = importlib.import_module(
    "modules.02_data_quality.src.validate_data"
)

generate_report = importlib.import_module(
    "modules.02_data_quality.src.generate_report"
)

# Router configuration
router = APIRouter(
    prefix="/api/data-quality",
    tags=["Data Quality Checker"],
)


def get_available_datasets():
    """Return the predefined datasets available for validation."""

    datasets = []

    clean_file = validate_data.CLEAN_FILE

    if clean_file.exists():
        datasets.append({
            "id": "clean",
            "name": "Clean Dataset",
            "filename": clean_file.name,
        })

    for file_path in sorted(
        validate_data.INPUT_DIR.glob("purchases_*.csv")
    ):
        datasets.append({
            "id": file_path.stem,
            "name": file_path.stem.replace("_", " ").title(),
            "filename": file_path.name,
        })

    return datasets


def get_dataset_path(dataset_id):
    """Resolve a predefined dataset ID to its file path."""

    if dataset_id == "clean":
        file_path = validate_data.CLEAN_FILE

    elif dataset_id.startswith("purchases_"):
        file_path = validate_data.INPUT_DIR / f"{dataset_id}.csv"

    else:
        raise HTTPException(
            status_code=404,
            detail="Dataset not found.",
        )

    if not file_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Dataset file does not exist.",
        )

    return file_path


def run_quality_checks(file_path):
    """Run the existing validation logic on a purchase dataset."""

    data = validate_data.load_purchase_file(file_path)

    issues = validate_data.validate_purchase_file(file_path)

    total_records = len(data)
    total_issues = len(issues)

    quality_score = validate_data.calculate_quality_score(
        total_records,
        total_issues,
    )

    return {
        "filename": file_path.name,
        "total_records": total_records,
        "total_issues": total_issues,
        "quality_score": quality_score,
        "issues": issues,
    }


@router.get("/datasets")
def list_datasets():
    """List all available predefined datasets."""

    return {
        "datasets": get_available_datasets()
    }


@router.post("/validate")
async def validate_dataset(
    dataset_id: str | None = Form(default=None),
    file: UploadFile | None = File(default=None),
):
    """
    Validate either a predefined dataset or an uploaded CSV.

    Provide either:
    - dataset_id for a predefined dataset
    - file for a user-uploaded CSV
    """

    if (dataset_id is None and file is None) or (
        dataset_id is not None and file is not None
    ):
        raise HTTPException(
            status_code=400,
            detail="Provide either a dataset ID or a CSV file, not both.",
        )

    temporary_path = None

    try:
        if file is not None:

            if not file.filename or not file.filename.lower().endswith(".csv"):
                raise HTTPException(
                    status_code=400,
                    detail="Only CSV files are supported.",
                )

            contents = await file.read()

            if not contents:
                raise HTTPException(
                    status_code=400,
                    detail="The uploaded CSV file is empty.",
                )

            with tempfile.NamedTemporaryFile(
                mode="wb",
                suffix=".csv",
                delete=False,
            ) as temp_file:

                temp_file.write(contents)
                temporary_path = Path(temp_file.name)

            file_path = temporary_path

        else:
            file_path = get_dataset_path(dataset_id)

        results = run_quality_checks(file_path)

        results["dataset_id"] = dataset_id
        results["source"] = (
            "uploaded_file" if file is not None else "predefined_dataset"
        )

        return {
            "message": "Quality check completed successfully.",
            "results": results,
        }

    except HTTPException:
        raise

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        )

    except (
        pd.errors.EmptyDataError,
        pd.errors.ParserError,
        UnicodeDecodeError,
    ) as error:
        raise HTTPException(
            status_code=400,
            detail=f"Unable to read the CSV file: {error}",
        )

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="An unexpected error occurred during data validation.",
        )

    finally:
        if temporary_path is not None and temporary_path.exists():
            temporary_path.unlink()

        if file is not None:
            await file.close()


@router.post("/report")
def download_quality_report():
    """Generate and return the predefined-dataset Excel report."""

    try:
        generate_report.generate_excel_report()

        report_path = generate_report.REPORT_FILE

        if not report_path.exists():
            raise HTTPException(
                status_code=500,
                detail="Excel report could not be generated.",
            )

        return FileResponse(
            path=report_path,
            filename="data_quality_report.xlsx",
            media_type=(
                "application/vnd.openxmlformats-officedocument."
                "spreadsheetml.sheet"
            ),
        )

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="An error occurred while generating the Excel report.",
        )
