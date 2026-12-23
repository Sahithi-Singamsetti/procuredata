# Module 6: Price Comparison and Savings

**In simple words:** like finding out your neighbour bought the same phone for less, and working out how much you overpaid.

**Goal:** find items bought at very different prices and estimate how much could be saved.

**Status:** done. Both parts, their checks and the **Savings** page in the React app are complete.

The module answers *"Where could we spend less?"* in two ways:

| | NASA contracts | Price check |
|---|---|---|
| Question | Where did suppliers not really compete? | Which items cost more than their normal price? |
| Data | The same NASA FY2025 file as Module 1 | UCI Online Retail II, or any uploaded purchase file |
| Answer | A list of contracts worth reviewing | An amount that could have been saved |

NASA publishes contract totals but no quantities or unit prices, so a price per item can't be compared on its data.

## NASA contracts worth reviewing

| | |
|---|---:|
| Contracts with money spent in FY2025 | 6,627 ($15.84 billion) |
| **Worth reviewing** | **2,750 ($3.55 billion, 22%)** |
| of which not competed | 2,224 ($2.54 billion) |
| of which only one offer | 526 ($1.01 billion) |
| Set apart for a special reason | 613 ($2.99 billion) |

**How it works** (`src/competition.py`):
1. Add up each contract's payments for the year. Contracts whose total is zero or negative are left out, so the spend is slightly higher than Module 1's net total.
2. Give the supplier its clean name from **Module 4**, so all of Boeing's records count as one supplier ($1.54 billion to review).
3. Give the contract its category from **Module 5** (`product_categories.py`).
4. Label how it was bought, using NASA's own recorded fields. The first rule that fits wins:

| Label | Meaning | Review? |
|---|---|---|
| Special reason | Not competed for a reason a buyer can't simply change: a law, a utility, a sponsored research centre such as JPL, national security, urgency | No |
| Not competed | One supplier was chosen directly, including orders under a shared contract that went to one supplier | **Yes** |
| One offer | Open to competition, but only one supplier made an offer | **Yes** |
| Not recorded | Open to competition, but the number of offers is blank | No |
| Competed | Two or more offers | No |

**Limits**
- This is a list of places to look, **not proven savings**. A contract with one offer can still have a fair price.
- Some listed work, such as rocket engines, may really have only one possible supplier. The recorded reason and a link to USAspending.gov are shown so a person can decide.
- $1.15 billion has no number of offers, so some one-offer contracts may be missing.
- For an order under a shared contract, the number of offers may describe the shared contract instead of the order.
- "Ends" is the current end date in the data; NASA may have extended a contract since.

## Price check: results at a glance

| | |
|---|---:|
| Purchases compared | 767,922 |
| Items compared | 4,303 |
| Overpaid purchases | 17,244 |
| **Possible savings** | **£106,704** (0.65% of £16.4 million) |
| of which from prices that changed during the year | £46,655 (44%) |
| Top 20 opportunities | £23,559 |
| Prices set aside as unusual | 58 |

**Done when** (from the brief):
- ✅ **Anyone can check any row of the savings table with a calculator.** Every number in the calculation is a column, and prices are rounded *before* they are used. A test repeats the calculation on all 17,244 rows.
- ✅ **No row compares different units.** Prices are compared only within the same item, unit and year, and every price is per single unit first. A test checks this too.

**What to hand in:**
- The savings table: `reports/savings_table.csv` (every overpaid purchase) and `reports/top_20_savings.csv`
- The note on the benchmark and its limits: [below](#note-how-the-benchmark-was-chosen)

## Data

[UCI Online Retail II](https://archive.ics.uci.edu/dataset/502/online+retail+ii) (downloaded 22 December 2026): two years of sales (1 December 2009 – 9 December 2011) from a UK online gift wholesaler, many of whose buyers are other shops. 1,067,371 invoice lines, licence CC BY 4.0. Citation: Chen, D. (2012), https://doi.org/10.24432/C5CG6D.

Each invoice line is read as **one buyer's purchase**, so the question becomes: who paid more than others for the same item?

**Why not the NASA data from the other modules?** NASA publishes contract totals. None of the 297 columns holds a quantity or a unit price, so two prices for the same item can't be compared. The brief names this dataset as one of its two choices.

## How it works

### Cleaning (`src/retail_data.py`)

| Step | Removed | Why |
|---|---:|---|
| Repeated rows | 34,335 | The two Excel sheets overlap for 1–9 December 2010 |
| Not a product | 5,980 | Postage, bank charges, vouchers |
| Cancellation lines | 17,914 | Refunds, not purchases |
| Zero or negative quantity or price | 5,928 | Stock corrections and free items |
| No buyer | 226,637 | These sales are typically at about twice the trade price (probably website shoppers), so they are not like-for-like |
| Orders cancelled later | 6,609 | The buyer got the money back |
| **Left** | **769,968** | |

### Calculation (`src/savings.py`, SQL run by DuckDB)

| Step in the brief | What the code does |
|---|---|
| 1. Items bought more than once | Groups purchases by product code, unit and year. Keeps groups with **at least 3** purchases, because a middle price needs three prices |
| 2. Make the units equal | `price each = price paid ÷ pack size` and `units = quantity × pack size` (`src/units.py`) |
| 3. Remove outliers | Sets aside prices more than **10 times** above or below the group's median |
| 4. Benchmark | The **median** price each of the group, worked out again without the outliers |
| 5. Savings | `(price each − benchmark) × units`, only when the price is above the benchmark |
| 6. Top 20 | Adds up the savings per item and year, and ranks them |

**Check a row by hand** (invoice 508748, *Pack of 12 Suki tissues*, 5,000 packs at £0.50):

```
£0.50 ÷ 12              = £0.041667 each
£0.041667 − £0.024167   = £0.0175 overpaid each
£0.0175 × 60,000        = £1,050.00
```

### Pack sizes: one trap in this data

Names state the pack loosely. `36 DOILIES SPACEBOY DESIGN` and `SET OF 36 SPACEBOY PAPER DOILIES` are the same product code at the same price. Reading the size line by line would make identical purchases look 36 times apart, so the size is decided **once per product code**: the one most of its purchases state. One name is corrected by hand: `WOOD S/3 CABINET` is one cabinet with three drawers, not three cabinets.

Wording such as "60 PIECES" is ignored, because it describes the parts of one item (a picnic basket).

## Note: how the benchmark was chosen

**Choice: the median price each, for the same item in the same year.**

- **Why the median?** Half of the purchases cost that much or less, so it is a price buyers really got. One extreme price barely moves it, unlike an average.
- **Why the same year?** Prices rise and old stock is sold off. Without this rule, normal price changes would count as overpaying.
- **Why not the 25th percentile?** Only about a quarter of purchases were that cheap, often large orders. It is a good negotiating target but would overstate what is realistic.

| Benchmark | Possible savings | Of spend |
|---|---:|---:|
| **Median, same year (chosen)** | **£106,704** | **0.65%** |
| Median, all years together | £175,038 | 1.06% |
| 25th percentile, same year | £193,785 | 1.18% |
| 25th percentile, all years together | £335,528 | 2.04% |

The chosen rule gives the **lowest** total of the four, so the headline is a careful estimate.

**Limits**

1. **These are possible savings, not promised ones.** A higher price can have a good reason. About a third of the total (32%) is on orders smaller than the typical order at the normal price, and bulk discounts explain part of that.
2. **One seller.** The data shows different buyers paying one shop different prices. It can't show that another shop is cheaper.
3. **Two buyers make up 42% of the total:** 14096 (£25,464) and 17450 (£19,519). Buyer 14096 has thousands of overpaid lines at high prices, so it may be a sales channel rather than one customer.
4. **Prices change during a year, and that explains £46,655 (44%) of the total.** The program finds these items by itself (484 of the 1,786 opportunities, 9 of the top 20) and the page marks them with ↘ or ↗. The top item (*Fairy cake flannel*) cost £2.55 until September 2011 and £0.79 from October, so earlier buyers had almost no chance to pay less. The second (*Victorian glass T-light*) became dearer around the end of August. The other **£60,049** comes from buyers who paid more while the normal price was available, so start there.
5. **Partial refunds are not subtracted.** Only orders cancelled in full are removed.
6. **"Each" means one item as the shop sells it** when the name states no pack size.
7. **The 58 prices set aside are not all typos.** 10 are far too high; 48 are very low, mostly large clearance lots. Neither kind counts.

### How a price change is recognised

An item is marked when at least 95% of its fair purchases (at or below the normal price) lie on one side of a date, that date is at least 30 days from the item's first or last purchase, and at least half of its savings lie on the other side. The rule is in `src/savings.py` (`CHANGE_QUANTILE`, `CHANGE_MIN_DAYS`, `CHANGE_MIN_SHARE`).

## The page

**NASA** (opens first): bars by category or supplier (click one to see its contracts), a searchable and downloadable contract list, and every label with its money.

**Price check:**

- **Top 20 map:** a bigger block means bigger savings; a stronger colour means further above the normal price. A table view is one click away.
- **Price story:** click an item to see every purchase as a dot over time, with overpaid ones in red above the normal-price line, and a sentence that says whether the price simply changed. **Calculation** shows the same item step by step.
- **What if:** drag from the normal price (the median) to the best quarter's price (the 25th percentile) and watch the possible savings grow from £106,704 to £193,785.
- **All purchases, Benchmark, Data used:** the full table (search, download), the four benchmark options, and the cleaning steps with the prices set aside.

## Check your own file

The page's **Check a file** view runs the same calculation on any purchase CSV, so the modules can be used one after another on the same file: Column Mapper → Data Quality → Savings.

| Column | Needed? | Examples |
|---|---|---|
| Item name or product code | Yes | `item`, `description`, `part_number`, `sku` |
| Quantity | Yes | `quantity`, `qty` |
| Unit price | Yes | `unit_price`, `price` |
| Unit or pack size | No | `each`, `box of 12`, `12 pack`, `dozen`, `500 ml`, `kg` |
| Date, supplier, buyer, order number | No | `date`, `supplier`, `customer_id`, `order_id` |

- Kilograms, litres, metres and single items are never compared with each other. A "box" without a size is kept apart too.
- Limits: 5 MB and 50,000 rows. Uploaded files are not saved.
- `data/input/sample_purchases.csv` is a small invented example. It contains the brief's own case: $24 per box of 12 = $2.00 each, against $1.50.
- Module 2's sample files load, but their prices are random, so their savings mean nothing.

## Run it

1. Download *Online Retail II* from UCI and put `online_retail_II.xlsx` in `data/raw/price_benchmarking/` (not committed).
2. From the project root:

```powershell
python modules/06_price_benchmarking/find_savings.py
```

It takes about a minute the first time and about 30 seconds after that, because it keeps a quick copy in `data/interim/`.

For the NASA contracts, with Module 1's raw file in `data/raw/spend_analytics/`:

```powershell
python modules/06_price_benchmarking/find_contracts_to_review.py
```

```powershell
python -m pytest modules/06_price_benchmarking/tests/ -v
```

## API

| Endpoint | What it returns |
|---|---|
| `GET /api/price-benchmarking/nasa-summary` | NASA totals by label, category, supplier and reason |
| `GET /api/price-benchmarking/nasa-contracts` | Contracts to review. Filters: `category`, `how_bought`, `search`, `limit`, `offset` |
| `GET /api/price-benchmarking/nasa-contracts/download` | The full review list (CSV) |
| `GET /api/price-benchmarking/summary` | Headline numbers, top 20, slider totals, benchmark options, cleaning steps |
| `GET /api/price-benchmarking/price-points` | Every purchase of one top 20 item (`item_key`, `year`), for the price story |
| `GET /api/price-benchmarking/savings` | Overpaid purchases. Filters: `item_key`, `year`, `search`, `limit`, `offset` |
| `GET /api/price-benchmarking/savings/download` | The full savings table (CSV) |
| `GET /api/price-benchmarking/outliers` | The prices set aside |
| `GET /api/price-benchmarking/sample-file` | The sample purchase file |
| `POST /api/price-benchmarking/analyse-file` | The same calculation on an uploaded CSV |

## Files

```
06_price_benchmarking/
├── find_contracts_to_review.py  NASA view: writes the nasa_* reports
├── find_savings.py            Price check: writes the other reports
├── src/
│   ├── competition.py         How each NASA contract was bought
│   ├── retail_data.py         Reads and cleans the UCI data
│   ├── units.py               Pack sizes and units
│   ├── savings.py             The calculation (SQL steps) and its rules
│   └── purchase_file.py       Reads an uploaded purchase file
├── data/input/sample_purchases.csv
├── reports/
│   ├── nasa_contracts_to_review.csv  Most money first
│   ├── nasa_spend_by_category.csv, nasa_spend_by_supplier.csv, nasa_reasons.csv
│   ├── savings_table.csv      Every overpaid purchase, every step visible
│   ├── top_20_savings.csv
│   ├── top_20_price_points.csv  Every purchase of the top 20 items, for the price story
│   ├── savings_by_target.csv  Totals for the What if slider
│   ├── price_outliers.csv
│   ├── price_cleaning_steps.csv
│   ├── benchmark_comparison.csv
│   └── price_metrics.csv
└── tests/
```
