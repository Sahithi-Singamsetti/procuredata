# Architecture

```text
Browser (React, frontend/)
   |  asks for numbers over HTTP
API (FastAPI, backend/app/)          one router per module
   |                    |
PostgreSQL           modules/0X_*/reports and src
(Module 1 only)      (results already worked out by each module's scripts)
```

- **Modules** hold the logic. Each has its own scripts, tests, data and README, and writes its results to CSV files.
- **The API** is a thin layer: it reads those results, or runs a module's code on text or a file the user sends.
- **The React app** only displays what the API returns.

How the modules use each other:

| Module | Uses |
|---|---|
| 4 Supplier Matching | Module 1's cleaned contracts |
| 5 Product Classification | Module 1's raw NASA file |
| 6 Savings (NASA view) | Module 4's master names and Module 5's categories |
| 7 Part Numbers | Module 4's master names, for its brand list |

Modules 2 and 3 use made-up files with answer keys. Module 6's price check uses UCI Online Retail II, because the NASA data has no unit prices.
