"""
FastAPI backend for user authentication (register + login)
using a MySQL database.

Adjust the MYSQL_* configuration values below to match your local
MySQL instance before running.

Run with:
    cd backend
    myenv\Scripts\activate   # on Windows
    pip install -r requirements.txt
    uvicorn app:app --reload --port 5000

The frontend dashboard then talks to:
    POST /api/register
    POST /api/login
"""

from __future__ import annotations

import os
from datetime import datetime
from pathlib import Path
from typing import Optional

import joblib
import pandas as pd
import sqlite3
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, EmailStr
import hashlib
import secrets
from ml.train import forecast_next_years, load_data, save_forecast_csv, train_models, TARGET_COLUMNS


app = FastAPI(title="Climate Dashboard API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --- Database configuration (SQLite) ----------------------------------------

# SQLite database file lives next to this backend module
DB_PATH = Path(__file__).resolve().parent / "climate_dashboard.db"
DATASET_PATH = Path(__file__).resolve().parent.parent / "climate_100_countries_25years.csv"
MODEL_ARTIFACT_PATH = Path(__file__).resolve().parent / "ml" / "artifacts" / "climate_trend_models.joblib"

CLIMATE_DF: Optional[pd.DataFrame] = None
ML_ARTIFACT: Optional[dict] = None


def get_connection():
    """Create a new SQLite connection."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    """Create the users table if it doesn't already exist (SQLite)."""
    try:
        conn = get_connection()
        cur = conn.cursor()
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        conn.commit()
    except sqlite3.Error as exc:
        print(f"[DB] Failed to initialise schema: {exc}")
    finally:
        try:
            cur.close()
            conn.close()
        except Exception:
            pass


# --- Helper functions -------------------------------------------------------

def find_user_by_email(email: str) -> Optional[dict]:
    """Fetch a single user row by email."""
    try:
        conn = get_connection()
        cur = conn.cursor()
        cur.execute("SELECT id, name, email, password_hash FROM users WHERE email = ?", (email,))
        row = cur.fetchone()
        cur.close()
        conn.close()
    except sqlite3.Error as exc:
        print(f"[DB] Error fetching user: {exc}")
        return None
    return dict(row) if row else None


def create_user(name: str, email: str, password: str) -> Optional[int]:
    """Insert a new user. Returns the new user id on success."""
    password_hash = hash_password(password)
    try:
        conn = get_connection()
        cur = conn.cursor()
        cur.execute(
            "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
            (name, email, password_hash),
        )
        conn.commit()
        user_id = cur.lastrowid
        cur.close()
        conn.close()
        return user_id
    except sqlite3.Error as exc:
        print(f"[DB] Error creating user: {exc}")
        return None


# --- Very simple token handling (demo only) ---------------------------------

SECRET_TOKEN_PREFIX = "demo-token"


def issue_token(email: str) -> str:
    """Create a very simple signed token (demo only)."""
    issued_at = datetime.utcnow().strftime("%Y%m%d%H%M%S")
    return f"{SECRET_TOKEN_PREFIX}:{email}:{issued_at}"


def hash_password(password: str) -> str:
    """
    Very simple salted hash helper for demo purposes.
    Format: "<salt>$<hex_sha256_hash>"
    """
    salt = secrets.token_hex(16)
    digest = hashlib.sha256((salt + password).encode("utf-8")).hexdigest()
    return f"{salt}${digest}"


def check_password(password: str, stored_hash: str) -> bool:
    """
    Validate a password against the stored "<salt>$<hash>" format.
    """
    try:
        salt, digest = stored_hash.split("$", 1)
    except ValueError:
        return False
    candidate = hashlib.sha256((salt + password).encode("utf-8")).hexdigest()
    return secrets.compare_digest(candidate, digest)


def load_climate_dataset() -> pd.DataFrame:
    if not DATASET_PATH.exists():
        raise FileNotFoundError(f"Dataset not found: {DATASET_PATH}")

    df = pd.read_csv(DATASET_PATH)
    df["Country"] = df["Country"].astype(str).str.strip()
    df["Year"] = pd.to_numeric(df["Year"], errors="coerce").astype("Int64")
    df = df.dropna(subset=["Country", "Year"]).copy()
    df["Year"] = df["Year"].astype(int)
    return df


def load_ml_artifact() -> dict:
    if not MODEL_ARTIFACT_PATH.exists():
        raise FileNotFoundError(
            f"ML artifact not found: {MODEL_ARTIFACT_PATH}. Run `python -m ml.train` first."
        )
    return joblib.load(MODEL_ARTIFACT_PATH)


def rebuild_ml_artifact() -> dict:
    """
    Rebuild artifact from CSV if existing artifact is incompatible/corrupted.
    """
    df = load_data()
    models = train_models(df)
    artifact = {
        "version": "1.1",
        "dataset": str(DATASET_PATH),
        "trained_targets": TARGET_COLUMNS,
        "countries": sorted(models.keys()),
        "models": models,
    }
    MODEL_ARTIFACT_PATH.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(artifact, MODEL_ARTIFACT_PATH)
    try:
        save_forecast_csv(models)
    except Exception as exc:
        print(f"[ML] Could not write forecast CSV: {exc}")
    return artifact


# --- Pydantic models --------------------------------------------------------


class RegisterRequest(BaseModel):
    name: str
    email: EmailStr
    password: str


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


# --- Static file helpers ----------------------------------------------------

PROJECT_ROOT = Path(__file__).resolve().parent.parent


@app.get("/", include_in_schema=False)
async def serve_index():
    """Serve the dashboard index.html from the project root."""
    index_path = PROJECT_ROOT / "index.html"
    if index_path.exists():
        return FileResponse(index_path)
    raise HTTPException(status_code=404, detail="index.html not found")


# --- API routes -------------------------------------------------------------


@app.post("/api/register")
async def register(payload: RegisterRequest):
    name = payload.name.strip()
    email = payload.email.strip().lower()
    password = payload.password

    if not name or not email or not password:
        raise HTTPException(status_code=400, detail="Name, email and password are required.")

    if find_user_by_email(email):
        raise HTTPException(status_code=409, detail="A user with this email already exists.")

    user_id = create_user(name, email, password)
    if not user_id:
        raise HTTPException(status_code=500, detail="Could not create user (database error).")

    token = issue_token(email)
    return {
        "ok": True,
        "message": "Registration successful.",
        "token": token,
        "user": {"id": user_id, "name": name, "email": email},
    }


@app.post("/api/login")
async def login(payload: LoginRequest):
    email = payload.email.strip().lower()
    password = payload.password

    if not email or not password:
        raise HTTPException(status_code=400, detail="Email and password are required.")

    user = find_user_by_email(email)
    if not user or not check_password(password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    token = issue_token(email)
    return {
        "ok": True,
        "message": "Login successful.",
        "token": token,
        "user": {"id": user["id"], "name": user["name"], "email": user["email"]},
    }


@app.get("/api/countries")
async def countries():
    if CLIMATE_DF is None:
        raise HTTPException(status_code=500, detail="Climate dataset not loaded.")
    unique_countries = sorted(CLIMATE_DF["Country"].dropna().unique().tolist())
    return {"ok": True, "countries": unique_countries}


@app.get("/api/trends")
async def country_trends(country: str, years: int = 5):
    """
    Return country-wise historical 25-year values + forecast values.
    years defaults to 5 for UI next-5-year trend.
    """
    if CLIMATE_DF is None:
        raise HTTPException(status_code=500, detail="Climate dataset not loaded.")
    if ML_ARTIFACT is None:
        raise HTTPException(status_code=500, detail="ML artifact not loaded.")

    country_name = (country or "").strip()
    if not country_name:
        raise HTTPException(status_code=400, detail="country is required")

    # Case-insensitive country match from dataset
    available = CLIMATE_DF["Country"].unique().tolist()
    matched = next((c for c in available if c.lower() == country_name.lower()), None)
    if not matched:
        raise HTTPException(status_code=404, detail=f"Unknown country: {country_name}")

    country_df = CLIMATE_DF.loc[CLIMATE_DF["Country"] == matched].sort_values("Year")
    if country_df.empty:
        raise HTTPException(status_code=404, detail=f"No data for country: {matched}")

    models_map = ML_ARTIFACT.get("models", {})
    country_models = models_map.get(matched)
    if country_models is None:
        raise HTTPException(status_code=404, detail=f"No trained model for country: {matched}")

    forecast_df = forecast_next_years(country_models, years_ahead=max(1, min(years, 10)))

    metric_cols = [
        "Temperature_Anomaly_C",
        "Rainfall_mm",
        "Rainfall_Variability_%",
        "AQI",
        "CO2_Emissions_Gt",
        "Arctic_Ice_Extent",
    ]

    historical = {
        "years": country_df["Year"].astype(int).tolist(),
        "metrics": {col: pd.to_numeric(country_df[col], errors="coerce").round(4).tolist() for col in metric_cols},
    }
    forecast = {
        "years": forecast_df["Year"].astype(int).tolist(),
        "metrics": {col: pd.to_numeric(forecast_df[col], errors="coerce").round(4).tolist() for col in metric_cols},
    }

    return {"ok": True, "country": matched, "historical": historical, "forecast": forecast}


@app.get("/{path:path}", include_in_schema=False)
async def serve_static(path: str):
    """
    Serve other static assets (CSS, JS) from the project root.
    Keep this route AFTER /api/* routes so API endpoints are not shadowed.
    """
    target = (PROJECT_ROOT / path).resolve()
    if not target.exists():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(target)


@app.on_event("startup")
async def on_startup():
    init_db()
    global CLIMATE_DF, ML_ARTIFACT
    try:
        CLIMATE_DF = load_climate_dataset()
        print(f"[ML] Loaded dataset rows: {len(CLIMATE_DF)}")
    except Exception as exc:
        print(f"[ML] Failed to load dataset: {exc}")
        CLIMATE_DF = None

    try:
        ML_ARTIFACT = load_ml_artifact()
        print("[ML] Loaded model artifact successfully")
    except Exception as exc:
        print(f"[ML] Failed to load model artifact: {exc}")
        try:
            ML_ARTIFACT = rebuild_ml_artifact()
            print("[ML] Rebuilt model artifact from dataset successfully")
        except Exception as rebuild_exc:
            print(f"[ML] Failed to rebuild model artifact: {rebuild_exc}")
            ML_ARTIFACT = None


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", "5000"))
    print(f"Starting Climate Dashboard backend (FastAPI) on http://localhost:{port}")
    uvicorn.run("app:app", host="0.0.0.0", port=port, reload=True)


