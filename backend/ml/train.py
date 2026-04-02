"""
Train simple per-country climate trend models from:
    ../climate_100_countries_25years.csv

Outputs:
    backend/ml/artifacts/climate_trend_models.joblib
    climate_forecast_next_5_years.csv (project root; ML predictions for all trained countries)

Why per-country?
- It extrapolates cleanly for "next 5 years" forecasts using the country's own history.
- It's simple, stable, and demo-friendly for UI integration.
"""

from __future__ import annotations

import argparse
from pathlib import Path
from typing import Dict, List, Mapping, Any

import joblib
import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler


PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATA_PATH = PROJECT_ROOT / "climate_100_countries_25years.csv"
FORECAST_CSV_PATH = PROJECT_ROOT / "climate_forecast_next_5_years.csv"
ARTIFACT_DIR = Path(__file__).resolve().parent / "artifacts"
ARTIFACT_PATH = ARTIFACT_DIR / "climate_trend_models.joblib"
DEFAULT_FORECAST_YEARS = 5


TARGET_COLUMNS = [
    "Temperature_Anomaly_C",
    "Rainfall_mm",
    "Rainfall_Variability_%",
    "AQI",
    "CO2_Emissions_Gt",
    "Arctic_Ice_Extent",
]


def _make_model() -> Pipeline:
    # Scaled ridge works well for numeric trend extrapolation and is fast.
    return Pipeline(
        steps=[
            ("scaler", StandardScaler()),
            ("ridge", Ridge(alpha=1.0, random_state=42)),
        ]
    )


def load_data() -> pd.DataFrame:
    if not DATA_PATH.exists():
        raise FileNotFoundError(f"Dataset not found at: {DATA_PATH}")

    df = pd.read_csv(DATA_PATH)
    # Basic cleaning
    df["Country"] = df["Country"].astype(str).str.strip()
    df["Year"] = pd.to_numeric(df["Year"], errors="coerce").astype("Int64")
    df = df.dropna(subset=["Country", "Year"])
    df["Year"] = df["Year"].astype(int)

    missing_targets = [c for c in TARGET_COLUMNS if c not in df.columns]
    if missing_targets:
        raise ValueError(f"Missing required columns: {missing_targets}")

    for c in TARGET_COLUMNS:
        df[c] = pd.to_numeric(df[c], errors="coerce")

    # Drop rows with any missing target values for training stability
    df = df.dropna(subset=TARGET_COLUMNS)
    return df


def train_models(df: pd.DataFrame) -> Dict[str, dict]:
    all_models: Dict[str, dict] = {}

    for country, group in df.groupby("Country"):
        group = group.sort_values("Year")
        X = group[["Year"]].to_numpy(dtype=float)

        models: Dict[str, Pipeline] = {}
        for target in TARGET_COLUMNS:
            y = group[target].to_numpy(dtype=float)
            if len(y) < 8:
                # Not enough signal; skip in extreme edge cases.
                continue

            model = _make_model()
            model.fit(X, y)
            models[target] = model

        if not models:
            continue

        all_models[country] = {
            "country": country,
            "year_min": int(group["Year"].min()),
            "year_max": int(group["Year"].max()),
            "targets": list(models.keys()),
            "models": models,
        }

    return all_models


def forecast_next_years(country_models: Mapping[str, Any], years_ahead: int = 5) -> pd.DataFrame:
    start_year = int(country_models["year_max"]) + 1
    years = np.arange(start_year, start_year + years_ahead, dtype=float).reshape(-1, 1)

    rows = []
    for i in range(years_ahead):
        row = {"Country": country_models["country"], "Year": int(years[i, 0])}
        for target, model in country_models["models"].items():
            row[target] = float(model.predict(years[i : i + 1])[0])
        rows.append(row)

    return pd.DataFrame(rows)


def build_combined_forecast_dataframe(
    models_map: Mapping[str, Any],
    years_ahead: int = DEFAULT_FORECAST_YEARS,
) -> pd.DataFrame:
    """
    Stack per-country next-N-year forecasts into one table with the same metric
    columns as the historical CSV (missing targets for a country are NaN).
    """
    if not models_map:
        return pd.DataFrame(columns=["Country", "Year", *TARGET_COLUMNS])

    frames: List[pd.DataFrame] = []
    for country in sorted(models_map.keys()):
        cm = models_map[country]
        part = forecast_next_years(cm, years_ahead=years_ahead)
        for col in TARGET_COLUMNS:
            if col not in part.columns:
                part[col] = np.nan
        part = part[["Country", "Year", *TARGET_COLUMNS]]
        frames.append(part)

    out = pd.concat(frames, ignore_index=True)
    return out


def save_forecast_csv(
    models_map: Mapping[str, Any],
    path: Path | None = None,
    years_ahead: int = DEFAULT_FORECAST_YEARS,
) -> Path:
    """Write ML forecast rows to CSV; returns the path written."""
    out_path = path or FORECAST_CSV_PATH
    combined = build_combined_forecast_dataframe(models_map, years_ahead=years_ahead)
    combined.to_csv(out_path, index=False)
    return out_path


def main() -> None:
    parser = argparse.ArgumentParser(description="Train climate trend models and/or export forecast CSV.")
    parser.add_argument(
        "--export-only",
        action="store_true",
        help="Load existing artifact and write forecast CSV only (no training).",
    )
    parser.add_argument(
        "--years",
        type=int,
        default=DEFAULT_FORECAST_YEARS,
        help=f"How many future years per country (default: {DEFAULT_FORECAST_YEARS}).",
    )
    args = parser.parse_args()
    years_ahead = max(1, min(args.years, 10))

    if args.export_only:
        if not ARTIFACT_PATH.exists():
            raise SystemExit(f"No artifact at {ARTIFACT_PATH}. Train first: python -m ml.train")
        artifact = joblib.load(ARTIFACT_PATH)
        models = artifact.get("models", {})
        out = save_forecast_csv(models, years_ahead=years_ahead)
        print(f"Wrote forecast CSV ({len(models)} countries × {years_ahead} years): {out}")
        return

    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

    df = load_data()
    models = train_models(df)

    artifact = {
        "version": "1.0",
        "dataset": str(DATA_PATH),
        "trained_targets": TARGET_COLUMNS,
        "countries": sorted(models.keys()),
        "models": models,
    }

    joblib.dump(artifact, ARTIFACT_PATH)

    forecast_path = save_forecast_csv(models, years_ahead=years_ahead)

    # Print a tiny example forecast for quick sanity-check
    example_country = models.get("India") or next(iter(models.values()))
    example_forecast = forecast_next_years(example_country, years_ahead=years_ahead)

    print(f"Saved model artifact: {ARTIFACT_PATH}")
    print(f"Forecast CSV: {forecast_path}")
    print(f"Trained countries: {len(models)}")
    print("\nExample forecast (next years):")
    print(example_forecast.to_string(index=False))


if __name__ == "__main__":
    main()

