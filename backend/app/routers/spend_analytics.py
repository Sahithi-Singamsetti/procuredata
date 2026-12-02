
from datetime import date
from decimal import Decimal
from io import StringIO

import csv

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import StreamingResponse

from shared.database.connection import get_connection


router = APIRouter(
    prefix="/api/spend-analytics",
    tags=["Spend Analytics"],
)


# --------------------------------------------------
# Helper: Build SQL filters
# --------------------------------------------------

def build_filters(
    start_date: date,
    end_date: date,
    supplier: str,
    category: str,
):
    conditions = [
        "action_date >= %s",
        "action_date <= %s",
    ]

    parameters = [start_date, end_date]

    if supplier != "All Suppliers":
        conditions.append("recipient_name = %s")
        parameters.append(supplier)

    if category != "All Categories":
        conditions.append("product_or_service_code = %s")
        parameters.append(category)

    where_clause = " AND ".join(conditions)

    return where_clause, parameters


# --------------------------------------------------
# Helper: Convert database values to JSON-safe values
# --------------------------------------------------

def serialize_value(value):
    if isinstance(value, Decimal):
        return float(value)

    if isinstance(value, (date,)):
        return value.isoformat()

    return value


def serialize_rows(rows):
    return [
        [serialize_value(value) for value in row]
        for row in rows
    ]


# --------------------------------------------------
# 1. Get available filters
# --------------------------------------------------

@router.get("/filters")
def get_filter_options():

    connection = None

    try:
        connection = get_connection()

        with connection.cursor() as cursor:

            cursor.execute("""
                SELECT
                    MIN(action_date),
                    MAX(action_date)
                FROM spend_transactions;
            """)

            date_range = cursor.fetchone()

            cursor.execute("""
                SELECT DISTINCT recipient_name
                FROM spend_transactions
                WHERE recipient_name IS NOT NULL
                ORDER BY recipient_name;
            """)

            suppliers = [row[0] for row in cursor.fetchall()]

            cursor.execute("""
                SELECT DISTINCT product_or_service_code
                FROM spend_transactions
                WHERE product_or_service_code IS NOT NULL
                ORDER BY product_or_service_code;
            """)

            categories = [row[0] for row in cursor.fetchall()]

        return {
            "date_range": {
                "start_date": date_range[0].isoformat() if date_range[0] else None,
                "end_date": date_range[1].isoformat() if date_range[1] else None,
            },
            "suppliers": ["All Suppliers"] + suppliers,
            "categories": ["All Categories"] + categories,
        }

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to retrieve filter options: {str(error)}",
        )

    finally:
        if connection:
            connection.close()


# --------------------------------------------------
# 2. Get dashboard analytics
# --------------------------------------------------

@router.get("/dashboard")
def get_dashboard_data(
    start_date: date = Query(...),
    end_date: date = Query(...),
    supplier: str = Query("All Suppliers"),
    category: str = Query("All Categories"),
):

    if start_date > end_date:
        raise HTTPException(
            status_code=400,
            detail="Start date cannot be later than end date.",
        )

    where_clause, parameters = build_filters(
        start_date,
        end_date,
        supplier,
        category,
    )

    connection = None

    try:
        connection = get_connection()

        with connection.cursor() as cursor:

            # KPI metrics
            cursor.execute(
                f"""
                SELECT
                    COALESCE(SUM(federal_action_obligation), 0),
                    COUNT(DISTINCT recipient_uei),
                    COUNT(DISTINCT award_id_piid),
                    COUNT(*)
                FROM spend_transactions
                WHERE {where_clause};
                """,
                parameters,
            )

            metrics = cursor.fetchone()

            # Monthly spending
            cursor.execute(
                f"""
                SELECT
                    DATE_TRUNC('month', action_date)::date,
                    SUM(federal_action_obligation)
                FROM spend_transactions
                WHERE {where_clause}
                GROUP BY DATE_TRUNC('month', action_date)
                ORDER BY DATE_TRUNC('month', action_date);
                """,
                parameters,
            )

            monthly_spending = cursor.fetchall()

            # Top 10 suppliers
            cursor.execute(
                f"""
                SELECT
                    recipient_name,
                    SUM(federal_action_obligation) AS total_spending
                FROM spend_transactions
                WHERE {where_clause}
                GROUP BY recipient_name
                ORDER BY total_spending DESC
                LIMIT 10;
                """,
                parameters,
            )

            top_suppliers = cursor.fetchall()

            # Top 10 categories
            cursor.execute(
                f"""
                SELECT
                    product_or_service_code,
                    product_or_service_code_description,
                    SUM(federal_action_obligation) AS total_spending
                FROM spend_transactions
                WHERE {where_clause}
                GROUP BY
                    product_or_service_code,
                    product_or_service_code_description
                ORDER BY total_spending DESC
                LIMIT 10;
                """,
                parameters,
            )

            top_categories = cursor.fetchall()

        return {
            "filters": {
                "start_date": start_date.isoformat(),
                "end_date": end_date.isoformat(),
                "supplier": supplier,
                "category": category,
            },
            "metrics": {
                "total_spending": serialize_value(metrics[0]),
                "unique_suppliers": metrics[1],
                "total_awards": metrics[2],
                "total_transactions": metrics[3],
            },
            "monthly_spending": [
                {
                    "month": row[0].isoformat(),
                    "total_spending": serialize_value(row[1]),
                }
                for row in monthly_spending
            ],
            "top_suppliers": [
                {
                    "supplier": row[0],
                    "total_spending": serialize_value(row[1]),
                }
                for row in top_suppliers
            ],
            "top_categories": [
                {
                    "category_code": row[0],
                    "category_description": row[1],
                    "total_spending": serialize_value(row[2]),
                }
                for row in top_categories
            ],
        }

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to retrieve dashboard data: {str(error)}",
        )

    finally:
        if connection:
            connection.close()


# --------------------------------------------------
# 3. Get transaction details
# --------------------------------------------------

@router.get("/transactions")
def get_transaction_details(
    start_date: date = Query(...),
    end_date: date = Query(...),
    supplier: str = Query("All Suppliers"),
    category: str = Query("All Categories"),
):

    if start_date > end_date:
        raise HTTPException(
            status_code=400,
            detail="Start date cannot be later than end date.",
        )

    where_clause, parameters = build_filters(
        start_date,
        end_date,
        supplier,
        category,
    )

    connection = None

    try:
        connection = get_connection()

        with connection.cursor() as cursor:

            cursor.execute(
                f"""
                SELECT
                    action_date,
                    award_id_piid,
                    recipient_name,
                    product_or_service_code,
                    product_or_service_code_description,
                    federal_action_obligation
                FROM spend_transactions
                WHERE {where_clause}
                ORDER BY action_date DESC
                LIMIT 500;
                """,
                parameters,
            )

            rows = cursor.fetchall()

        return {
            "total_returned": len(rows),
            "transactions": [
                {
                    "action_date": serialize_value(row[0]),
                    "award_id": row[1],
                    "supplier": row[2],
                    "category_code": row[3],
                    "category_description": row[4],
                    "obligation": serialize_value(row[5]),
                }
                for row in rows
            ],
        }

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to retrieve transactions: {str(error)}",
        )

    finally:
        if connection:
            connection.close()


# --------------------------------------------------
# 4. Export transactions as CSV
# --------------------------------------------------

@router.get("/export")
def export_transactions(
    start_date: date = Query(...),
    end_date: date = Query(...),
    supplier: str = Query("All Suppliers"),
    category: str = Query("All Categories"),
):

    if start_date > end_date:
        raise HTTPException(
            status_code=400,
            detail="Start date cannot be later than end date.",
        )

    where_clause, parameters = build_filters(
        start_date,
        end_date,
        supplier,
        category,
    )

    connection = None

    try:
        connection = get_connection()

        with connection.cursor() as cursor:

            cursor.execute(
                f"""
                SELECT
                    action_date,
                    award_id_piid,
                    recipient_name,
                    product_or_service_code,
                    product_or_service_code_description,
                    federal_action_obligation
                FROM spend_transactions
                WHERE {where_clause}
                ORDER BY action_date DESC
                LIMIT 500;
                """,
                parameters,
            )

            rows = cursor.fetchall()

        output = StringIO()
        writer = csv.writer(output)

        writer.writerow([
            "Action Date",
            "Award ID",
            "Supplier",
            "Category Code",
            "Category Description",
            "Obligation",
        ])

        for row in rows:
            writer.writerow(row)

        output.seek(0)

        return StreamingResponse(
            iter([output.getvalue()]),
            media_type="text/csv",
            headers={
                "Content-Disposition": "attachment; filename=spend_transactions.csv"
            },
        )

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to export transactions: {str(error)}",
        )

    finally:
        if connection:
            connection.close()
