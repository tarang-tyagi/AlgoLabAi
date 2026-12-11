#!/usr/bin/env python3
"""Writes SYNTHETIC test data in the CSV layout the backend reads. NOT REAL PRICES.

Use it to try the app end to end without a data licence. Replace it with licensed data for any real use.
Usage: python3 scripts/make_synthetic_csv.py [output_dir]
"""
import csv
import datetime as dt
import os
import random
import sys

out = sys.argv[1] if len(sys.argv) > 1 else "market-data"
os.makedirs(out, exist_ok=True)
series = [("SYN1", "Synthetic test series 1 (not real prices)", "NASDAQ", "USD", 1), ("SYN2", "Synthetic test series 2 (not real prices)", "NYSE", "USD", 2)]

with open(os.path.join(out, "instruments.csv"), "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["symbol", "name", "market", "currency"])
    for symbol, name, market, currency, _ in series:
        w.writerow([symbol, name, market, currency])

for symbol, _, _, _, seed in series:
    rng = random.Random(seed)
    price = 100.0
    day = dt.date(2020, 1, 1)
    end = dt.date(2024, 12, 31)
    with open(os.path.join(out, f"{symbol}_1d.csv"), "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["timestamp", "open", "high", "low", "close", "volume"])
        while day <= end:
            if day.weekday() < 5:
                o = price
                c = max(1.0, o * (1 + rng.gauss(0.0003, 0.012)))
                h = max(o, c) * (1 + abs(rng.gauss(0, 0.004)))
                l = min(o, c) * (1 - abs(rng.gauss(0, 0.004)))
                w.writerow([day.isoformat(), round(o, 4), round(h, 4), round(l, 4), round(c, 4), rng.randint(100000, 5000000)])
                price = c
            day += dt.timedelta(days=1)
print(f"Wrote synthetic data for {[s[0] for s in series]} to {out}")
