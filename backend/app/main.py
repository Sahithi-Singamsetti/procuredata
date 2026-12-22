
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.app.routers import (
    column_mapper,
    data_quality,
    part_number_extraction,
    price_benchmarking,
    product_classification,
    spend_analytics,
    supplier_matching,
)


app = FastAPI(
    title="ProcureData API",
    description="Backend API for the ProcureData Procurement Analytics Platform",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Register API routers
app.include_router(column_mapper.router)
app.include_router(data_quality.router)
app.include_router(part_number_extraction.router)
app.include_router(price_benchmarking.router)
app.include_router(product_classification.router)
app.include_router(spend_analytics.router)
app.include_router(supplier_matching.router)


@app.get("/")
def root():
    return {
        "message": "Welcome to ProcureData API",
        "status": "running",
        "version": "1.0.0",
    }


@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "application": "ProcureData",
    }
