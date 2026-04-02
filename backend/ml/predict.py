"""
Load the trained artifact and generate a next-5-years forecast for a country.

Usage (from backend folder, with venv active):
    python -m ml.predict --country India
"""

from __future__ import annotations

import argparse

import joblib

from .train import ARTIFACT_PATH, forecast_next_years


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--country", required=True, help="Country name as in CSV (e.g. India)")
    parser.add_argument("--years", type=int, default=5, help="How many years ahead to forecast (default 5)")
    args = parser.parse_args()

    if not ARTIFACT_PATH.exists():
        raise SystemExit(
            f"Model artifact not found at {ARTIFACT_PATH}. Train first: python -m ml.train"
        )

    artifact = joblib.load(ARTIFACT_PATH)
    models = artifact["models"]

    country_key = args.country.strip()
    if country_key not in models:
        # case-insensitive lookup
        matches = [k for k in models.keys() if k.lower() == country_key.lower()]
        if matches:
            country_key = matches[0]
        else:
            raise SystemExit(f"Unknown country '{args.country}'. Try one of: {list(models.keys())[:10]} ...")

    cm = models[country_key]
    df = forecast_next_years(cm, years_ahead=args.years)
    print(df.to_string(index=False))


if __name__ == "__main__":
    main()

