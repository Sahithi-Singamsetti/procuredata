
import sys
import tempfile
from pathlib import Path

import pandas as pd
import streamlit as st


# --------------------------------------------------
# Page configuration
# --------------------------------------------------

st.title("Smart Column Mapper")
st.caption("Module 3 | Procurement Analytics Platform")

st.write(
    "Upload a procurement CSV file to automatically map "
    "its column names to a standardized procurement schema."
)


# --------------------------------------------------
# Import mapper
# --------------------------------------------------

PROJECT_ROOT = Path(__file__).resolve().parents[1]

MAPPER_SRC = (
    PROJECT_ROOT
    / "modules"
    / "03_column_mapper"
    / "src"
)

sys.path.insert(0, str(MAPPER_SRC))

from map_columns_rule_based import map_columns_rule_based


# --------------------------------------------------
# Standard procurement fields
# --------------------------------------------------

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


# --------------------------------------------------
# File upload
# --------------------------------------------------

uploaded_file = st.file_uploader(
    "Upload your procurement CSV file",
    type=["csv"]
)


if uploaded_file is not None:

    temp_path = None

    try:

        # --------------------------------------------------
        # Read uploaded dataset
        # --------------------------------------------------

        with tempfile.NamedTemporaryFile(
            delete=False,
            suffix=".csv"
        ) as temp_file:

            temp_file.write(uploaded_file.getvalue())
            temp_path = temp_file.name

        df = pd.read_csv(temp_path)

        st.subheader("Uploaded Dataset")

        st.write(
            f"Rows: {df.shape[0]} | "
            f"Columns: {df.shape[1]}"
        )

        st.dataframe(
            df.head(10),
            use_container_width=True
        )

        # --------------------------------------------------
        # Run automatic mapper
        # --------------------------------------------------

        results = map_columns_rule_based(temp_path)

        st.subheader("Automatic Mapping Results")

        matched_count = (
            results["status"] == "matched"
        ).sum()

        review_count = (
            results["status"] == "needs_review"
        ).sum()

        col1, col2, col3 = st.columns(3)

        col1.metric(
            "Total Columns",
            len(results)
        )

        col2.metric(
            "Automatically Mapped",
            matched_count
        )

        col3.metric(
            "Needs Review",
            review_count
        )

        st.dataframe(
            results,
            use_container_width=True,
            hide_index=True
        )

        # --------------------------------------------------
        # Manual review
        # --------------------------------------------------

        st.subheader("Human Review")

        reviewed_results = results.copy()

        # Keep track of fields already assigned automatically
        assigned_fields = set(
            reviewed_results.loc[
                reviewed_results["status"] == "matched",
                "standard_field"
            ].dropna()
        )

        review_rows = reviewed_results[
            reviewed_results["status"] == "needs_review"
        ]

        if review_rows.empty:

            st.success(
                "All columns have been automatically mapped. "
                "No manual review is required."
            )

        else:

            st.caption(
                "Select a standard field for each uncertain column. "
                "Fields already assigned to another column are unavailable."
            )

            for index, row in reviewed_results.iterrows():

                if row["status"] == "needs_review":

                    # Only show fields that have not been assigned
                    available_fields = [
                        field
                        for field in STANDARD_FIELDS
                        if field not in assigned_fields
                    ]

                    selected_field = st.selectbox(
                        f"Select a field for '{row['original_header']}'",
                        options=["Needs Review"] + available_fields,
                        key=f"mapping_{index}"
                    )

                    if selected_field != "Needs Review":

                        reviewed_results.at[
                            index, "standard_field"
                        ] = selected_field

                        reviewed_results.at[
                            index, "status"
                        ] = "manually_mapped"

                        reviewed_results.at[
                            index, "confidence"
                        ] = "Manual Review"

                        # Reserve the selected field for subsequent rows
                        assigned_fields.add(selected_field)

        # --------------------------------------------------
        # Final mapping
        # --------------------------------------------------

        st.subheader("Final Mapping")

        st.dataframe(
            reviewed_results,
            use_container_width=True,
            hide_index=True
        )

        # --------------------------------------------------
        # Download results
        # --------------------------------------------------

        csv_data = reviewed_results.to_csv(
            index=False
        ).encode("utf-8")

        st.download_button(
            label="Download Mapping Results",
            data=csv_data,
            file_name="column_mapping_results.csv",
            mime="text/csv"
        )

    except Exception as error:

        st.error(
            f"An error occurred while processing the file: {error}"
        )

    finally:

        # Remove temporary uploaded file
        if temp_path is not None:

            Path(temp_path).unlink(missing_ok=True)


else:

    st.info(
        "Upload a CSV file to begin column mapping."
    )
