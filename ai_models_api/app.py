"""
ECG Pipeline API
============================
3 endpoint:
 
  POST /predict      → 3-lead → ReconNet → 12-lead + Classifier → 5 tanı
  POST /reconstruct  → 3-lead → ReconNet → 12-lead
  POST /classify     → 12-lead → Classifier → 5 tanı
 
─────────────────────────────────────────────────────────────────────────────
Normalizasyon (eğitimle birebir):
 
  ReconNet sinyal  : dataset-level per-lead
                     (X_train.mean/std, axis=(0,2)) ✅
 
  Classifier sinyal: per-sample per-lead Z-score ✅
 
  ReconNet age     : (age - 62.769) / 32.309
                     PTB-XL strat_fold train seti ✅
 
  Classifier age   : (age - 62.536) / 32.607
                     PTB-XL GroupKFold train seti ✅
 
  Sex              : 0=erkek, 1=kadın (her ikisi aynı) ✅
─────────────────────────────────────────────────────────────────────────────
"""

import json
import numpy as np
import onnxruntime as ort
from scipy.signal import resample_poly
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, field_validator
from typing import List, Dict

# ── Config ────────────────────────────────────────────────────────────────────
with open("config.json") as f:
    cfg = json.load(f)

LABEL_NAMES    = cfg["label_names"]
THRESHOLD      = cfg["threshold"]
SEQ_LEN        = cfg["seq_len"]
INPUT_LEAD_IDX = cfg["input_lead_indices"]
PRED_LEAD_IDX  = cfg["pred_lead_indices"]
LEAD_NAMES     = cfg["lead_names"]

RECON_AGE_MEAN = cfg["recon_age_mean"]
RECON_AGE_STD  = cfg["recon_age_std"]
CLF_AGE_MEAN   = cfg["clf_age_mean"]
CLF_AGE_STD    = cfg["clf_age_std"]

RECON_MEAN = np.array(cfg["recon_signal_mean"], dtype=np.float32)
RECON_STD  = np.array(cfg["recon_signal_std"],  dtype=np.float32)

RECON_INPUT_MEAN = RECON_MEAN[INPUT_LEAD_IDX]
RECON_INPUT_STD  = RECON_STD[INPUT_LEAD_IDX]

# ── Model oturumları ──────────────────────────────────────────────────────────
print("ReconNet yükleniyor...")
recon_sess = ort.InferenceSession("models/ecg_recon.onnx")
print("  ✓ ReconNet hazır")

print("Classifier yükleniyor...")
clf_sess = ort.InferenceSession("models/classifier_model.onnx")
print("  ✓ Classifier hazır")

# ── FastAPI ───────────────────────────────────────────────────────────────────
app = FastAPI(
    title="ECG Pipeline API",
    description=(
        "Lead I, II, V3 → ECGReconNet (12-lead tamamlama) → "
        "HybridECGClassifier (NORM / MI / STTC / CD / HYP)"
    ),
    version="3.0.0",
)

# ── Request şemaları ──────────────────────────────────────────────────────────
class ECGRequest3Lead(BaseModel):
    ecg_3lead : List[List[float]]
    age       : float
    sex       : int
    input_hz  : int = 100

    @field_validator("sex")
    @classmethod
    def sex_valid(cls, v):
        if v not in (0, 1):
            raise ValueError("sex 0 (erkek) veya 1 (kadın) olmalı")
        return v

    @field_validator("ecg_3lead")
    @classmethod
    def ecg_3_shape(cls, v):
        if len(v) != 3:
            raise ValueError(
                f"ecg_3lead tam olarak 3 lead içermeli "
                f"(Lead I, II, V3) — {len(v)} geldi"
            )
        return v


class ECGRequest12Lead(BaseModel):
    ecg_12lead : List[List[float]]
    age        : float
    sex        : int
    input_hz   : int = 100

    @field_validator("sex")
    @classmethod
    def sex_valid(cls, v):
        if v not in (0, 1):
            raise ValueError("sex 0 veya 1 olmalı")
        return v

    @field_validator("ecg_12lead")
    @classmethod
    def ecg_12_shape(cls, v):
        if len(v) != 12:
            raise ValueError(
                f"ecg_12lead tam olarak 12 lead içermeli — {len(v)} geldi"
            )
        return v


# ── Sinyal ön işleme ──────────────────────────────────────────────────────────
def downsample_if_needed(sig: np.ndarray, input_hz: int) -> np.ndarray:
    if input_hz == 100:
        return sig
    if input_hz % 100 != 0:
        raise ValueError(
            f"input_hz={input_hz} desteklenmiyor. "
            "100'ün katı olmalı (örn: 100, 200, 500)."
        )
    return resample_poly(
        sig, up=1, down=input_hz // 100, axis=-1
    ).astype(np.float32)


def crop_or_pad(sig: np.ndarray) -> np.ndarray:
    T = sig.shape[1]
    if T >= SEQ_LEN:
        return sig[:, :SEQ_LEN]
    return np.pad(sig, ((0, 0), (0, SEQ_LEN - T)))


def prepare_for_recon(ecg_raw: List[List[float]],
                      input_hz: int) -> np.ndarray:
    sig = np.array(ecg_raw, dtype=np.float32)
    sig = downsample_if_needed(sig, input_hz)
    sig = crop_or_pad(sig)
    sig = (sig - RECON_INPUT_MEAN[:, np.newaxis]) / \
               RECON_INPUT_STD[:, np.newaxis]
    return sig[np.newaxis]


def prepare_for_classifier(ecg_raw: List[List[float]],
                            input_hz: int) -> np.ndarray:
    sig = np.array(ecg_raw, dtype=np.float32)
    sig = downsample_if_needed(sig, input_hz)
    sig = crop_or_pad(sig)
    mu  = sig.mean(axis=1, keepdims=True)
    std = sig.std(axis=1,  keepdims=True) + 1e-8
    sig = (sig - mu) / std
    return sig[np.newaxis]


def prepare_demo_recon(age: float, sex: int):
    age_t = np.array(
        [(age - RECON_AGE_MEAN) / RECON_AGE_STD], dtype=np.float32
    )
    sex_t = np.array([sex], dtype=np.int64)
    return age_t, sex_t


def prepare_demo_clf(age: float, sex: int):
    age_t = np.array(
        [(age - CLF_AGE_MEAN) / CLF_AGE_STD], dtype=np.float32
    )
    sex_t = np.array([sex], dtype=np.int64)
    return age_t, sex_t


# ── Model çalıştırma ──────────────────────────────────────────────────────────
def sigmoid(x: np.ndarray) -> np.ndarray:
    return 1.0 / (1.0 + np.exp(-x))


def run_recon(ecg_3_t: np.ndarray,
              age_t: np.ndarray,
              sex_t: np.ndarray) -> np.ndarray:
    return recon_sess.run(
        None,
        {
            "ecg_input": ecg_3_t,
            "age"      : age_t,
            "sex"      : sex_t,
        }
    )[0]


def build_12lead(ecg_3_t: np.ndarray,
                 ecg_9_t: np.ndarray) -> np.ndarray:
    ecg_12 = np.zeros((1, 12, SEQ_LEN), dtype=np.float32)
    for local_i, global_i in enumerate(INPUT_LEAD_IDX):
        ecg_12[0, global_i, :] = ecg_3_t[0, local_i, :]
    for local_i, global_i in enumerate(PRED_LEAD_IDX):
        ecg_12[0, global_i, :] = ecg_9_t[0, local_i, :]
    return ecg_12


def run_classifier(ecg_12_t: np.ndarray,
                   age_t: np.ndarray,
                   sex_t: np.ndarray) -> dict:
    logits = clf_sess.run(
        None,
        {
            "ecg": ecg_12_t,
            "age": age_t,
            "sex": sex_t,
        }
    )[0]

    probs    = sigmoid(logits[0])
    all_pred = {
        label: round(float(p), 4)
        for label, p in zip(LABEL_NAMES, probs)
    }
    detected = {
        label: prob
        for label, prob in all_pred.items()
        if prob >= THRESHOLD
    }
    return {"predictions": all_pred, "detected": detected}


def format_12lead(ecg_12: np.ndarray) -> Dict[str, List[float]]:
    return {
        lead: ecg_12[0, i].tolist()
        for i, lead in enumerate(LEAD_NAMES)
    }


# ── Denormalizasyon ─────────────────────────────────────────────────────
def denormalize_12lead(ecg_12: np.ndarray) -> np.ndarray:
    """
    Dataset normalizasyonunu geri al → yaklaşık mV.
    Görselleştirme için kullanılır, model girdisi değişmez.
    ecg_12: (1, 12, 1000) normalize uzayında
    Döner : (1, 12, 1000) yaklaşık mV cinsinden
    """
    result = ecg_12.copy()
    for i in range(12):
        result[0, i, :] = ecg_12[0, i, :] * RECON_STD[i] + RECON_MEAN[i]
    return result


# ── Endpoints ─────────────────────────────────────────────────────────────────
@app.get("/")
def root():
    return {
        "status"   : "ok",
        "version"  : "3.0.0",
        "pipeline" : "ECGReconNet → HybridECGClassifier",
        "endpoints": {
            "/predict"    : "3-lead → 12-lead + 5 tanı (tam pipeline)",
            "/reconstruct": "3-lead → 12-lead (sadece ReconNet)",
            "/classify"   : "12-lead → 5 tanı (sadece Classifier)",
        },
    }


@app.post("/predict")
def predict(req: ECGRequest3Lead):
    try:
        ecg_3_t              = prepare_for_recon(req.ecg_3lead, req.input_hz)
        age_recon, sex_recon = prepare_demo_recon(req.age, req.sex)
        age_clf,   sex_clf   = prepare_demo_clf(req.age, req.sex)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Girdi hatası: {e}")

    try:
        ecg_9_t    = run_recon(ecg_3_t, age_recon, sex_recon)
        ecg_12_t   = build_12lead(ecg_3_t, ecg_9_t)
        ecg_12_clf = prepare_for_classifier(ecg_12_t[0].tolist(), input_hz=100)
        result     = run_classifier(ecg_12_clf, age_clf, sex_clf)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Model hatası: {e}")

    return {
        "predictions"         : result["predictions"],
        "detected"            : result["detected"],
        "threshold"           : THRESHOLD,
        "reconstructed_12lead": format_12lead(denormalize_12lead(ecg_12_t)),  # ← DEĞİŞTİ
        "lead_info"           : {
            "original" : [LEAD_NAMES[i] for i in INPUT_LEAD_IDX],
            "predicted": [LEAD_NAMES[i] for i in PRED_LEAD_IDX],
        },
        "pipeline"            : "3-lead → ReconNet → 12-lead → Classifier",
    }


@app.post("/reconstruct")
def reconstruct(req: ECGRequest3Lead):
    try:
        ecg_3_t      = prepare_for_recon(req.ecg_3lead, req.input_hz)
        age_t, sex_t = prepare_demo_recon(req.age, req.sex)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Girdi hatası: {e}")

    try:
        ecg_9_t  = run_recon(ecg_3_t, age_t, sex_t)
        ecg_12_t = build_12lead(ecg_3_t, ecg_9_t)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Model hatası: {e}")

    return {
        "reconstructed_12lead": format_12lead(denormalize_12lead(ecg_12_t)),  # ← DEĞİŞTİ
        "lead_info"           : {
            "original" : [LEAD_NAMES[i] for i in INPUT_LEAD_IDX],
            "predicted": [LEAD_NAMES[i] for i in PRED_LEAD_IDX],
        },
    }


@app.post("/classify")
def classify(req: ECGRequest12Lead):
    try:
        ecg_12_t     = prepare_for_classifier(req.ecg_12lead, req.input_hz)
        age_t, sex_t = prepare_demo_clf(req.age, req.sex)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Girdi hatası: {e}")

    try:
        result = run_classifier(ecg_12_t, age_t, sex_t)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Model hatası: {e}")

    return {
        "predictions": result["predictions"],
        "detected"   : result["detected"],
        "threshold"  : THRESHOLD,
    }