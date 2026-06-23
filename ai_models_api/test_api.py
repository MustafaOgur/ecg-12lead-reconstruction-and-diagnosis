"""
API Test Scripti
Çalıştır: python test_api.py
"""
import requests
import numpy as np
import time

BASE_URL = "http://localhost:8000"

np.random.seed(42)
lead_3  = np.random.randn(3,  1000).tolist()
lead_12 = np.random.randn(12, 1000).tolist()
AGE, SEX = 54, 1

# ── 1. /predict ────────────────────────────────────────────────────────────
print("=" * 55)
print("  TEST 1: /predict  (3-lead → 12-lead + 5 tanı)")
print("=" * 55)
start = time.perf_counter()
r = requests.post(f"{BASE_URL}/predict", json={
    "ecg_3lead": lead_3, "age": AGE, "sex": SEX, "input_hz": 100
})
elapsed = (time.perf_counter() - start) * 1000

print(f"Status  : {r.status_code}")
print(f"Süre    : {elapsed:.1f} ms")
if r.ok:
    data = r.json()
    print("Predictions:")
    for label, prob in data["predictions"].items():
        bar = "█" * int(prob * 20)
        print(f"  {label:<6}: {prob:.4f}  {bar}")
    print(f"Detected: {list(data['detected'].keys()) or 'Yok'}")
    print("Reconstructed 12-lead:")
    for lead_name, values in data["reconstructed_12lead"].items():
        src = "orijinal" if lead_name in data["lead_info"]["original"] else "tahmin"
        print(f"  {lead_name:<4}: {len(values)} sample | "
              f"min={min(values):.3f} max={max(values):.3f} [{src}]")
else:
    print(f"Hata: {r.text}")

# ── 2. /reconstruct ────────────────────────────────────────────────────────
print("\n" + "=" * 55)
print("  TEST 2: /reconstruct  (3-lead → 12-lead)")
print("=" * 55)
start = time.perf_counter()
r = requests.post(f"{BASE_URL}/reconstruct", json={
    "ecg_3lead": lead_3, "age": AGE, "sex": SEX, "input_hz": 100
})
elapsed = (time.perf_counter() - start) * 1000

print(f"Status  : {r.status_code}")
print(f"Süre    : {elapsed:.1f} ms")
if r.ok:
    data = r.json()
    for lead_name, values in data["reconstructed_12lead"].items():
        src = "orijinal" if lead_name in data["lead_info"]["original"] else "tahmin"
        print(f"  {lead_name:<4}: {len(values)} sample | "
              f"min={min(values):.3f} max={max(values):.3f} [{src}]")
else:
    print(f"Hata: {r.text}")

# ── 3. /classify ───────────────────────────────────────────────────────────
print("\n" + "=" * 55)
print("  TEST 3: /classify  (12-lead → 5 tanı)")
print("=" * 55)
start = time.perf_counter()
r = requests.post(f"{BASE_URL}/classify", json={
    "ecg_12lead": lead_12, "age": AGE, "sex": SEX, "input_hz": 100
})
elapsed = (time.perf_counter() - start) * 1000

print(f"Status  : {r.status_code}")
print(f"Süre    : {elapsed:.1f} ms")
if r.ok:
    data = r.json()
    print("Predictions:")
    for label, prob in data["predictions"].items():
        bar = "█" * int(prob * 20)
        print(f"  {label:<6}: {prob:.4f}  {bar}")
else:
    print(f"Hata: {r.text}")

print("\n✅ Test tamamlandı.")