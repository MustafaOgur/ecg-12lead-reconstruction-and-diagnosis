# ECG Pipeline API

**Versiyon:** 3.0.0  
**Dil:** Python 3.11  
**Framework:** FastAPI + ONNX Runtime  

3-derivasyonlu (Lead I, II, V3) EKG sinyalini alıp önce 12-derivasyona tamamlayan, ardından 5 kardiyak süperklası sınıflandıran uçtan uca REST API.

---

## İçindekiler

1. [Mimari](#mimari)
2. [Klasör Yapısı](#klasör-yapısı)
3. [Kurulum](#kurulum)
4. [Konfigürasyon](#konfigürasyon)
5. [Endpointler](#endpointler)
   - [GET /](#get-)
   - [POST /predict](#post-predict)
   - [POST /reconstruct](#post-reconstruct)
   - [POST /classify](#post-classify)
6. [Veri Formatı](#veri-formatı)
7. [Normalizasyon](#normalizasyon)
8. [Modeller](#modeller)
9. [Hata Kodları](#hata-kodları)
10. [Test](#test)
11. [Performans](#performans)

---

## Mimari

```
Telefon / İstemci
      │
      │  HTTP POST  (aynı WiFi ağı)
      ▼
┌─────────────────────────────────────────────┐
│              FastAPI (port 8000)            │
│                                             │
│  /predict ──► ECGReconNet ──► build_12lead  │
│               (3→9 lead)       (3+9=12)     │
│                    │                        │
│                    ▼                        │
│             HybridClassifier               │
│               (12→5 tanı)                  │
│                                             │
│  /reconstruct ──► ECGReconNet               │
│  /classify    ──► HybridClassifier          │
└─────────────────────────────────────────────┘
      │
      │  JSON response
      ▼
Telefon / İstemci
```

---

## Klasör Yapısı

```
ai_models_api/
├── app.py                 ← FastAPI uygulaması (3 endpoint)
├── config.json            ← Model konfigürasyonu
├── requirements.txt       ← Python bağımlılıkları
├── Dockerfile             ← Docker image tanımı
├── docker-compose.yml     ← Container yönetimi
├── test_api.py            ← API test scripti
└── models/
    ├── ecg_recon.onnx         ← ECGReconNet modeli
    └── classifier_model.onnx  ← HybridECGClassifier modeli
```

---

## Kurulum

### Gereksinimler

- Docker Desktop (önerilen)
- Python 3.11+ (Docker olmadan çalıştırmak için)

### 1. ONNX modellerini yerleştir

`models/` klasörüne şu iki dosyayı koy:

```
models/ecg_recon.onnx
models/classifier_model.onnx
```

### 2. Docker ile çalıştır (önerilen)

```bash
cd ai_models_api
docker-compose up --build
```

Başarılı başlangıç çıktısı:
```
ecg-pipeline  | ReconNet yükleniyor...
ecg-pipeline  |   ✓ ReconNet hazır
ecg-pipeline  | Classifier yükleniyor...
ecg-pipeline  |   ✓ Classifier hazır
ecg-pipeline  | INFO: Uvicorn running on http://0.0.0.0:8000
```

### 3. Docker olmadan çalıştır

```bash
pip install -r requirements.txt
uvicorn app:app --host 0.0.0.0 --port 8000
```

### 4. Swagger UI ile doğrula

Tarayıcıda aç:
```
http://localhost:8000/docs
```

---

## Konfigürasyon

`config.json` tüm model parametrelerini tutar. Elle değiştirilmemelidir — eğitim sürecinden türetilen değerlerdir.

| Alan | Tip | Açıklama |
|------|-----|----------|
| `label_names` | list[str] | 5 superclass sırası: `["NORM","MI","STTC","CD","HYP"]` |
| `recon_age_mean` | float | ReconNet yaş normalizasyon ortalaması (PTB-XL strat_fold train) |
| `recon_age_std` | float | ReconNet yaş normalizasyon std'si |
| `clf_age_mean` | float | Classifier yaş normalizasyon ortalaması (PTB-XL GroupKFold train) |
| `clf_age_std` | float | Classifier yaş normalizasyon std'si |
| `threshold` | float | Sigmoid çıktısı için karar sınırı (varsayılan: 0.5) |
| `seq_len` | int | Beklenen sinyal uzunluğu: 1000 sample (100Hz × 10s) |
| `sampling_rate` | int | Hedef örnekleme frekansı: 100 Hz |
| `input_lead_indices` | list[int] | ReconNet'e verilen 3 leadin 12-lead dizisindeki indeksleri: [0,1,8] |
| `pred_lead_indices` | list[int] | ReconNet'in tahmin ettiği 9 leadin indeksleri: [2,3,4,5,6,7,9,10,11] |
| `lead_names` | list[str] | 12-lead sırası: I, II, III, AVR, AVL, AVF, V1–V6 |
| `recon_signal_mean` | list[float] | ReconNet sinyal normalizasyon ortalamaları (12 lead, X_train) |
| `recon_signal_std` | list[float] | ReconNet sinyal normalizasyon std'leri (12 lead, X_train) |

**Threshold'u değiştirmek için:**

```json
"threshold": 0.3
```

Düşük threshold → yüksek Recall (hasta kaçırmaz, yanlış alarm artar).  
Yüksek threshold → yüksek Precision (emin olunca söyler, bazı hastalar kaçabilir).

---

## Endpointler

### GET /

API durum kontrolü.

**Yanıt:**

```json
{
  "status"   : "ok",
  "version"  : "3.0.0",
  "pipeline" : "ECGReconNet → HybridECGClassifier",
  "endpoints": {
    "/predict"    : "3-lead → 12-lead + 5 tanı (tam pipeline)",
    "/reconstruct": "3-lead → 12-lead (sadece ReconNet)",
    "/classify"   : "12-lead → 5 tanı (sadece Classifier)"
  }
}
```

---

### POST /predict

**Tam pipeline.** Lead I, II, V3 → ReconNet → 12-lead → Classifier → 5 tanı.

Hem rekonstrükte 12-lead sinyali hem de tanı sonuçlarını tek istekte döndürür.

**İstek gövdesi:**

```json
{
  "ecg_3lead": [
    [float, float, ...],  // Lead I  — tam olarak 1000 float
    [float, float, ...],  // Lead II — tam olarak 1000 float
    [float, float, ...]   // Lead V3 — tam olarak 1000 float
  ],
  "age"     : float,      // yaş (yıl, örn: 54.0)
  "sex"     : int,        // 0 = erkek, 1 = kadın
  "input_hz": int         // örnekleme frekansı (varsayılan: 100)
}
```

**Yanıt:**

```json
{
  "predictions": {
    "NORM": 0.0438,  // Normal EKG olasılığı
    "MI"  : 0.9316,  // Miyokard Enfarktüsü olasılığı
    "STTC": 0.8244,  // ST/T Değişikliği olasılığı
    "CD"  : 0.6934,  // İletim Bozukluğu olasılığı
    "HYP" : 0.9734   // Hipertrofi olasılığı
  },
  "detected": {
    "MI"  : 0.9316,  // threshold üzeri tanılar
    "STTC": 0.8244,
    "CD"  : 0.6934,
    "HYP" : 0.9734
  },
  "threshold": 0.5,
  "reconstructed_12lead": {
    "I"  : [float, ...],  // 1000 sample — orijinal
    "II" : [float, ...],  // 1000 sample — orijinal
    "III": [float, ...],  // 1000 sample — tahmin
    "AVR": [float, ...],  // 1000 sample — tahmin
    "AVL": [float, ...],  // 1000 sample — tahmin
    "AVF": [float, ...],  // 1000 sample — tahmin
    "V1" : [float, ...],  // 1000 sample — tahmin
    "V2" : [float, ...],  // 1000 sample — tahmin
    "V3" : [float, ...],  // 1000 sample — orijinal
    "V4" : [float, ...],  // 1000 sample — tahmin
    "V5" : [float, ...],  // 1000 sample — tahmin
    "V6" : [float, ...]   // 1000 sample — tahmin
  },
  "lead_info": {
    "original" : ["I", "II", "V3"],
    "predicted": ["III", "AVR", "AVL", "AVF", "V1", "V2", "V4", "V5", "V6"]
  },
  "pipeline": "3-lead → ReconNet → 12-lead → Classifier"
}
```

**İşlem adımları (app.py içinde):**

```
1. prepare_for_recon()    → 3-lead sinyali ReconNet normalize uzayına hazırlar
2. prepare_demo_recon()   → yaşı ReconNet normalizasyonuyla hazırlar
3. prepare_demo_clf()     → yaşı Classifier normalizasyonuyla hazırlar
4. run_recon()            → ECGReconNet: (1,3,1000) → (1,9,1000)
5. build_12lead()         → 3 orijinal + 9 tahmin → (1,12,1000)
6. prepare_for_classifier() → 12-lead'i Classifier normalize uzayına hazırlar
7. run_classifier()       → HybridClassifier: (1,12,1000) → logits → sigmoid
```

---

### POST /reconstruct

**Sadece rekonstrüksiyon.** 3-lead → ReconNet → 12-lead. Tanı yapılmaz.

Kullanım: Telefon uygulamasında EKG grafiği görselleştirme.

**İstek gövdesi:**

```json
{
  "ecg_3lead": [
    [float, float, ...],  // Lead I  — 1000 float
    [float, float, ...],  // Lead II — 1000 float
    [float, float, ...]   // Lead V3 — 1000 float
  ],
  "age"     : float,
  "sex"     : int,
  "input_hz": int
}
```

**Yanıt:**

```json
{
  "reconstructed_12lead": {
    "I"  : [float, ...],
    "II" : [float, ...],
    "III": [float, ...],
    "AVR": [float, ...],
    "AVL": [float, ...],
    "AVF": [float, ...],
    "V1" : [float, ...],
    "V2" : [float, ...],
    "V3" : [float, ...],
    "V4" : [float, ...],
    "V5" : [float, ...],
    "V6" : [float, ...]
  },
  "lead_info": {
    "original" : ["I", "II", "V3"],
    "predicted": ["III", "AVR", "AVL", "AVF", "V1", "V2", "V4", "V5", "V6"]
  }
}
```

---

### POST /classify

**Sadece sınıflandırma.** 12-lead → Classifier → 5 tanı. ReconNet kullanılmaz.

Kullanım: Klinik cihazdan tam 12-lead EKG geliyorsa.

**İstek gövdesi:**

```json
{
  "ecg_12lead": [
    [float, float, ...],  // Lead I   — 1000 float
    [float, float, ...],  // Lead II  — 1000 float
    [float, float, ...],  // Lead III — 1000 float
    [float, float, ...],  // Lead AVR — 1000 float
    [float, float, ...],  // Lead AVL — 1000 float
    [float, float, ...],  // Lead AVF — 1000 float
    [float, float, ...],  // Lead V1  — 1000 float
    [float, float, ...],  // Lead V2  — 1000 float
    [float, float, ...],  // Lead V3  — 1000 float
    [float, float, ...],  // Lead V4  — 1000 float
    [float, float, ...],  // Lead V5  — 1000 float
    [float, float, ...]   // Lead V6  — 1000 float
  ],
  "age"     : float,
  "sex"     : int,
  "input_hz": int
}
```

**Yanıt:**

```json
{
  "predictions": {
    "NORM": 0.0593,
    "MI"  : 0.9133,
    "STTC": 0.7882,
    "CD"  : 0.6847,
    "HYP" : 0.9648
  },
  "detected": {
    "MI"  : 0.9133,
    "STTC": 0.7882,
    "CD"  : 0.6847,
    "HYP" : 0.9648
  },
  "threshold": 0.5
}
```

---

## Veri Formatı

### Sinyal

Ham, normalize edilmemiş EKG sinyali gönderilmeli. Normalizasyon API içinde yapılır.

```
Birim    : mV (miliVolt)
Frekans  : varsayılan 100 Hz (input_hz ile belirtin)
Süre     : 10 saniye → 1000 sample
Format   : Python list of float
```

### input_hz desteği

| input_hz | Açıklama |
|----------|----------|
| 100 | Varsayılan, dönüşüm yok |
| 200 | 2× downsample edilir |
| 500 | 5× downsample edilir |
| Diğer | 100'ün katı olmalı, aksi halde 400 hatası |

### Tanı sınıfları

| Kod | Açıklama | Klinik önem |
|-----|----------|-------------|
| NORM | Normal EKG | — |
| MI | Miyokard Enfarktüsü (kalp krizi) | Yüksek — acil |
| STTC | ST/T Değişikliği | Orta — iskemi, ilaç etkisi |
| CD | İletim Bozukluğu | Orta — dal bloğu, ritim sorunu |
| HYP | Hipertrofi | Düşük-orta — kalp kasının büyümesi |

---

## Normalizasyon

API her modele giren sinyali ayrı normalize eder. Ham sinyal gönderilmeli.

### ReconNet sinyal normalizasyonu

```python
# Dataset-level per-lead (X_train istatistikleri)
# config.json: recon_signal_mean, recon_signal_std
sig = (sig - mean_per_lead) / std_per_lead
```

### Classifier sinyal normalizasyonu

```python
# Per-sample per-lead Z-score
mu  = sig.mean(axis=1, keepdims=True)
std = sig.std(axis=1,  keepdims=True) + 1e-8
sig = (sig - mu) / std
```

### Age normalizasyonu

```python
# ReconNet için (PTB-XL strat_fold train)
age_recon = (age - 62.769) / 32.309

# Classifier için (PTB-XL GroupKFold train)
age_clf   = (age - 62.536) / 32.607
```

---

## Modeller

### ECGReconNet

| Özellik | Değer |
|---------|-------|
| Giriş | (B, 3, 1000) — Lead I, II, V3 |
| Çıkış | (B, 9, 1000) — III, AVR, AVL, AVF, V1, V2, V4, V5, V6 |
| ONNX input adları | `ecg_input`, `age`, `sex` |
| ONNX output adı | `ecg_pred_9leads` |
| Eğitim verisi | PTB-XL 100 Hz |

### HybridECGClassifier

| Özellik | Değer |
|---------|-------|
| Mimari | Multi-branch CNN + BiLSTM + Transformer |
| Giriş | (B, 12, 1000) |
| Çıkış | (B, 5) — ham logit (sigmoid öncesi) |
| ONNX input adları | `ecg`, `age`, `sex` |
| ONNX output adı | `logits` |
| Eğitim verisi | PTB-XL 100 Hz, 5-fold GroupKFold |
| AUC (5-fold CV) | 0.9254 ± 0.0047 |
| Recall | 0.8979 |

---

## Hata Kodları

| Kod | Açıklama | Çözüm |
|-----|----------|-------|
| 400 | Girdi hatası | İstek formatını kontrol et |
| 422 | Validasyon hatası | Field validator hataları (sex, lead sayısı) |
| 500 | Model hatası | ONNX dosyalarını kontrol et |

**Yaygın 400 hataları:**

```json
// Yanlış lead sayısı
{"detail": "ecg_3lead tam olarak 3 lead içermeli (Lead I, II, V3) — 2 geldi"}

// Geçersiz sex değeri
{"detail": "sex 0 (erkek) veya 1 (kadın) olmalı"}

// Desteklenmeyen Hz
{"detail": "input_hz=250 desteklenmiyor. 100'ün katı olmalı"}
```

---

## Test

### Otomatik test

```bash
python test_api.py
```

3 endpoint'i sırayla test eder, her birinin süresini ve çıktısını gösterir.

### Manuel test (Swagger UI)

```
http://localhost:8000/docs
```

### Telefondan test

Bilgisayar IP adresini bul:

```bash
# Windows
ipconfig

# Mac / Linux
ifconfig
```

`test_api.py`'de BASE_URL'i güncelle:

```python
BASE_URL = "http://192.168.1.X:8000"
```

### Python ile örnek istek

```python
import requests
import numpy as np

# 3 lead, 100Hz, 10 saniye = 1000 sample
signal = np.random.randn(3, 1000).tolist()

response = requests.post(
    "http://localhost:8000/predict",
    json={
        "ecg_3lead": signal,
        "age"      : 54,
        "sex"      : 1,
        "input_hz" : 100
    }
)

data = response.json()
print("Tanılar:", data["detected"])
```

---

## Performans

CPU üzerinde ölçülen yanıt süreleri (10 tekrar ortalaması):

| Endpoint | Ortalama | P95 |
|----------|----------|-----|
| /predict | ~62 ms | ~65 ms |
| /reconstruct | ~69 ms | ~76 ms |
| /classify | ~41 ms | ~52 ms |

ReconNet: ~20 ms  
Classifier: ~41 ms  
JSON serialize (12-lead): ~8 ms
