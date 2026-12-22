"""
Steps 1 and 3-6: find overpriced purchases and work out the possible savings.

The calculation is one chain of small SQL steps run by DuckDB, so each step
can be read on its own. For every purchase:

    price each   = price paid / pack size
    units        = quantity ordered x pack size
    benchmark    = the median price each, for the same item, unit and year
    difference   = price each - benchmark
    savings      = difference x units          (only when difference > 0)

Prices are rounded to PRICE_DECIMALS BEFORE they are used, so the numbers in
the savings table are exactly the numbers in the calculation and any row can
be checked with a calculator.
"""

import duckdb


# --------------------------------------------------
# Rules (explained in the README)
# --------------------------------------------------

# A "middle price" needs at least three prices to have a middle.
MIN_PURCHASES = 3

# A price this many times above or below the usual price is treated as a typo.
OUTLIER_FACTOR = 10

# 0.50 = the median: half of the purchases cost this much or less.
BENCHMARK_QUANTILE = 0.50

PRICE_DECIMALS = 6
TOP_N = 20

# A price change: the item simply became cheaper (or dearer) during the year.
# Recognised when 95% of the fair purchases happened after (or before) one date,
# that date is at least a month from the item's first (or last) purchase, and at
# least half of the savings lie on the other side of it. Those buyers hardly had
# a chance to pay the normal price.
CHANGE_QUANTILE = 0.05
CHANGE_MIN_SHARE = 0.5
CHANGE_MIN_DAYS = 30

REQUIRED_COLUMNS = (
    "line_id",          # unique per purchase line
    "purchase_ref",     # invoice or order number
    "item_key",         # what makes two purchases "the same item"
    "item",             # name to show
    "base_unit",        # each, kg, litre ... never compared with each other
    "year",             # may be empty
    "purchase_date",
    "buyer",
    "supplier",
    "order_quantity",   # as ordered (boxes, singles ...)
    "pack_size",        # base units in one ordered unit
    "order_price",      # price of one ordered unit
)

PRICED_SQL = f"""
CREATE OR REPLACE TEMP TABLE priced AS
SELECT
    *,
    round(order_price / pack_size, {PRICE_DECIMALS})  AS price_each,
    round(order_quantity * pack_size, 6)              AS units
FROM purchases
"""

# STEP 1: keep items bought often enough to compare (same item, unit, year).
REPEATED_SQL = """
CREATE OR REPLACE TEMP TABLE repeated AS
SELECT
    *,
    median(price_each) OVER same_item  AS usual_price
FROM priced
WINDOW same_item AS (PARTITION BY item_key, base_unit, year)
QUALIFY count(*) OVER same_item >= $min_purchases
"""

# STEP 3: set aside prices that are clearly typos.
CHECKED_SQL = """
CREATE OR REPLACE TEMP TABLE checked AS
SELECT
    *,
    price_each > usual_price * $factor OR price_each < usual_price / $factor  AS is_outlier
FROM repeated
"""

# STEP 4: the benchmark, worked out again without the typos.
BENCHMARKED_SQL = f"""
CREATE OR REPLACE TEMP TABLE benchmarked AS
SELECT
    * EXCLUDE (is_outlier),
    round(quantile_cont(price_each, $quantile) OVER same_item, {PRICE_DECIMALS})  AS benchmark_each,
    count(*) OVER same_item                                                      AS purchases_compared
FROM checked
WHERE NOT is_outlier
WINDOW same_item AS (PARTITION BY item_key, base_unit, year)
QUALIFY count(*) OVER same_item >= $min_purchases
"""

# STEP 5: savings, counted only when the price paid is above the benchmark.
SAVINGS_SQL = f"""
CREATE OR REPLACE TEMP TABLE savings AS
SELECT
    *,
    round(price_each - benchmark_each, {PRICE_DECIMALS})                      AS difference_each,
    round(round(price_each - benchmark_each, {PRICE_DECIMALS}) * units, 2)    AS savings
FROM benchmarked
WHERE price_each > benchmark_each
"""

SAVINGS_TABLE_SQL = """
SELECT
    purchase_ref, purchase_date, year, item_key, item, buyer, supplier,
    order_quantity, pack_size, units, base_unit,
    order_price, price_each, benchmark_each, difference_each, savings,
    purchases_compared
FROM savings
ORDER BY savings DESC, item_key, line_id
"""

# STEP 6: one row per item and year, ranked by possible savings.
OPPORTUNITIES_SQL = """
SELECT
    row_number() OVER (ORDER BY savings DESC, item_key, year)  AS rank,
    *
FROM (
    SELECT
        item_key,
        arg_max(item, savings)                      AS item,
        base_unit,
        year,
        any_value(pack_size)                        AS pack_size,
        any_value(purchases_compared)               AS purchases_compared,
        count(*)                                    AS overpaid_purchases,
        count(DISTINCT buyer)                       AS buyers,
        sum(units)                                  AS overpaid_units,
        min(price_each)                             AS lowest_overpaid_price,
        max(price_each)                             AS highest_price,
        any_value(benchmark_each)                   AS benchmark_each,
        round(sum(price_each * units), 2)           AS paid,
        round(any_value(benchmark_each) * sum(units), 2)  AS cost_at_benchmark,
        round(round(sum(price_each * units), 2)
              - round(any_value(benchmark_each) * sum(units), 2), 2)  AS savings
    FROM savings
    GROUP BY item_key, base_unit, year
)
ORDER BY rank
"""

# Which items simply changed price during the year.
PRICE_CHANGES_SQL = """
WITH fair AS (
    SELECT
        item_key, base_unit, year,
        min(TRY_CAST(purchase_date AS DATE))  AS first_date,
        max(TRY_CAST(purchase_date AS DATE))  AS last_date,
        quantile_disc(TRY_CAST(purchase_date AS DATE), $change_quantile)
            FILTER (WHERE price_each <= benchmark_each)  AS fair_from,
        quantile_disc(TRY_CAST(purchase_date AS DATE), 1 - $change_quantile)
            FILTER (WHERE price_each <= benchmark_each)  AS fair_until
    FROM benchmarked
    GROUP BY item_key, base_unit, year
),
shares AS (
    SELECT
        s.item_key, s.base_unit, s.year,
        any_value(f.fair_from)   AS fair_from,
        any_value(f.fair_until)  AS fair_until,
        CASE WHEN any_value(f.fair_from - f.first_date) >= $min_days
             THEN coalesce(sum(s.savings) FILTER (WHERE TRY_CAST(s.purchase_date AS DATE) < f.fair_from), 0) / sum(s.savings)
             ELSE 0 END  AS before_share,
        CASE WHEN any_value(f.last_date - f.fair_until) >= $min_days
             THEN coalesce(sum(s.savings) FILTER (WHERE TRY_CAST(s.purchase_date AS DATE) > f.fair_until), 0) / sum(s.savings)
             ELSE 0 END  AS after_share
    FROM savings s
    JOIN fair f
      ON f.item_key = s.item_key AND f.base_unit = s.base_unit AND f.year IS NOT DISTINCT FROM s.year
    GROUP BY s.item_key, s.base_unit, s.year
)
SELECT
    item_key, base_unit, year,
    CASE WHEN before_share >= after_share THEN 'dropped' ELSE 'rose' END                   AS price_change,
    strftime(CASE WHEN before_share >= after_share THEN fair_from ELSE fair_until END, '%Y-%m-%d')  AS price_change_date,
    round(greatest(before_share, after_share), 4)                                          AS price_change_share
FROM shares
WHERE greatest(before_share, after_share) >= $min_share
"""

# Every compared purchase of the top items, fair ones included, for the price chart.
PRICE_POINTS_SQL = """
SELECT
    b.item_key, b.base_unit, b.year, b.purchase_date, b.price_each,
    count(*)      AS purchases,
    sum(b.units)  AS units,
    b.price_each > any_value(b.benchmark_each)  AS overpaid
FROM benchmarked b
JOIN top_items t
  ON t.item_key = b.item_key AND t.base_unit = b.base_unit AND t.year IS NOT DISTINCT FROM b.year
WHERE b.purchase_date IS NOT NULL
GROUP BY b.item_key, b.base_unit, b.year, b.purchase_date, b.price_each
ORDER BY b.item_key, b.year, b.purchase_date, b.price_each
"""

OUTLIERS_SQL = """
SELECT
    purchase_ref, purchase_date, year, item_key, item, buyer, supplier,
    order_quantity, order_price, price_each, usual_price,
    round(price_each / usual_price, 2)  AS times_usual
FROM checked
WHERE is_outlier
ORDER BY times_usual DESC, item_key, line_id
"""

COUNTS_SQL = """
SELECT
    (SELECT count(*) FROM priced)                          AS purchases,
    (SELECT count(*) FROM repeated)                        AS repeated,
    (SELECT count(*) FROM checked WHERE is_outlier)        AS outliers,
    (SELECT count(*) FROM benchmarked)                     AS compared,
    (SELECT count(DISTINCT item_key) FROM benchmarked)     AS items_compared,
    (SELECT round(coalesce(sum(price_each * units), 0), 2) FROM benchmarked)  AS spend_compared,
    (SELECT count(*) FROM savings)                         AS overpaid_purchases,
    (SELECT count(DISTINCT item_key) FROM savings)         AS items_overpaid,
    (SELECT round(coalesce(sum(savings), 0), 2) FROM savings)                 AS savings
"""


# The total savings for many targets at once (one benchmark per target).
TARGETS_SQL = f"""
WITH targets AS (
    SELECT unnest($quantiles) AS quantile
),
benchmarks AS (
    SELECT
        item_key, base_unit, year, quantile,
        round(quantiles[list_position($quantiles, quantile)], {PRICE_DECIMALS})  AS target_each
    FROM (
        SELECT item_key, base_unit, year, quantile_cont(price_each, $quantiles) AS quantiles
        FROM checked
        WHERE NOT is_outlier
        GROUP BY item_key, base_unit, year
        HAVING count(*) >= $min_purchases
    ), targets
)
SELECT
    b.quantile,
    round(sum(round(round(c.price_each - b.target_each, {PRICE_DECIMALS}) * c.units, 2)), 2)  AS savings,
    count(*)                                                                                 AS overpaid_purchases
FROM checked c
JOIN benchmarks b
  ON b.item_key = c.item_key AND b.base_unit = c.base_unit AND b.year IS NOT DISTINCT FROM c.year
WHERE NOT c.is_outlier AND c.price_each > b.target_each
GROUP BY b.quantile
ORDER BY b.quantile DESC
"""


def savings_by_target(purchases, quantiles):
    """Total savings when aiming for each price level (0.50 = median, 0.25 = best quarter)."""

    with duckdb.connect() as connection:
        connection.register("purchases", purchases)
        connection.execute(PRICED_SQL)
        connection.execute(REPEATED_SQL, {"min_purchases": MIN_PURCHASES})
        connection.execute(CHECKED_SQL, {"factor": OUTLIER_FACTOR})
        return connection.execute(
            TARGETS_SQL, {"quantiles": [float(q) for q in quantiles], "min_purchases": MIN_PURCHASES}
        ).df()


def calculate_savings(
    purchases,
    quantile=BENCHMARK_QUANTILE,
    min_purchases=MIN_PURCHASES,
    outlier_factor=OUTLIER_FACTOR,
):
    """
    Run every step on a table of purchases (see REQUIRED_COLUMNS).

    Returns a dict: ``savings`` (one row per overpaid purchase),
    ``opportunities`` (one row per item and year, ranked), ``outliers``
    (prices set aside), ``price_points`` (purchases of the top items by day and
    price) and ``counts``.
    """

    missing = [column for column in REQUIRED_COLUMNS if column not in purchases.columns]

    if missing:
        raise ValueError(f"Missing columns: {', '.join(missing)}")

    if ((purchases["order_quantity"] <= 0) | (purchases["order_price"] <= 0) | (purchases["pack_size"] <= 0)).any():
        raise ValueError("Quantities, prices and pack sizes must be above zero: clean the purchases first.")

    with duckdb.connect() as connection:
        connection.register("purchases", purchases)
        connection.execute(PRICED_SQL)
        connection.execute(REPEATED_SQL, {"min_purchases": min_purchases})
        connection.execute(CHECKED_SQL, {"factor": outlier_factor})
        connection.execute(BENCHMARKED_SQL, {"quantile": quantile, "min_purchases": min_purchases})
        connection.execute(SAVINGS_SQL)

        opportunities = connection.execute(OPPORTUNITIES_SQL).df()
        changes = connection.execute(
            PRICE_CHANGES_SQL,
            {"change_quantile": CHANGE_QUANTILE, "min_days": CHANGE_MIN_DAYS, "min_share": CHANGE_MIN_SHARE},
        ).df()
        opportunities = opportunities.merge(changes, on=["item_key", "base_unit", "year"], how="left")
        connection.register("top_items", opportunities.head(TOP_N))

        return {
            "savings": connection.execute(SAVINGS_TABLE_SQL).df(),
            "opportunities": opportunities,
            "price_points": connection.execute(PRICE_POINTS_SQL).df(),
            "outliers": connection.execute(OUTLIERS_SQL).df(),
            "counts": connection.execute(COUNTS_SQL).df().iloc[0].to_dict(),
        }
