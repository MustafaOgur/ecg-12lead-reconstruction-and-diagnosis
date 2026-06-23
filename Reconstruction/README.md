# ECGReconNet — Derivasyon Rekonstrüksiyon Modeli

Giyilebilir cihazlarla uyumlu **üç giriş derivasyonundan (I, II, V3)** kalan **dokuz derivasyonu** (III, aVR, aVL, aVF, V1, V2, V4, V5, V6) yeniden oluşturarak tam **12-derivasyonlu EKG** sinyalini sentezleyen derin öğrenme modeli.

## İçerik

```
Reconstruction/
├── ECGReconNet.ipynb     # Eğitim + değerlendirme + ONNX dışa aktarım notebook'u
└── results/              # Eğitim çıktıları
    ├── training_curves.png        # Kayıp / MSE / Pearson R eğrileri
    ├── clinical_validation.png    # Orijinal vs rekonstrükte AUC-ROC & F1
    ├── sample_*.png               # Örnek hastalarda 12-derivasyon karşılaştırması
    ├── results.json               # Sayısal sonuçlar (derivasyon bazlı metrikler)
    └── model.zip                  # Eğitilmiş ağırlıklar + ONNX modeli
```

## Model Mimarisi

Kodlayıcı–darboğaz–çözücü (encoder–decoder) yapısı, üç temel modülü birleştirir:

- **Genişletilmiş (dilated) 1B artık bloklar (ResBlock):** Lokal morfolojiyi (P, QRS, T) yakalar; dilatasyonlar 1, 2, 4, 8.
- **Zamansal öz-dikkat (temporal self-attention):** Uzun erimli ritim bağıntılarını modeller (darboğazda, 4 başlık).
- **FiLM (Feature-wise Linear Modulation):** Yaş ve cinsiyet bilgisini sinyale koşullandırır.
- Çözücüde **U-Net tarzı atlamalı bağlantılar** ile çözünürlük 1000 örneğe geri yükseltilir.

**Toplam parametre:** 6.762.873 (≈6,76 milyon)

## Kayıp Fonksiyonu

İki bileşenli birleşik kayıp:

```
L_Toplam = 0,60 · Ağırlıklı_MSE + 0,40 · Ağırlıklı_Pearson
```

Her derivasyona rekonstrüksiyon zorluğuna göre ağırlık verilir; özellikle zorlu prekordiyal derivasyonlara (V1, V6) daha yüksek ağırlık atanır.

## Veri Seti

- **PTB-XL** (100 Hz, kayıt başına 1000 örnek, 12 derivasyon).
- Bölünme (standart `strat_fold`): Eğitim 1–8 (17.418), Doğrulama 9 (2.183), Test 10 (2.198).
- Giriş derivasyonları: `INPUT_LEADS = [0, 1, 8]` → I, II, V3.

## Eğitim Stratejisi

| Hiperparametre | Değer |
|---|---|
| Optimizasyon | AdamW |
| Öğrenme oranı | 3×10⁻⁴ (One Cycle LR) |
| Batch boyutu | 64 |
| Erken durdurma | 12 epok (Val-Pearson R kriteri) |
| Maksimum epok | 60 |
| Veri artırma | Gauss gürültüsü, genlik ölçekleme, zaman kaydırma, FFT maskeleme, taban çizgisi kayması |

## Çalıştırma

1. **Ortam:** Google Colab (GPU) veya yerel Jupyter + PyTorch. (Tez çalışması NVIDIA L4 GPU üzerinde yürütülmüştür.)
2. `ECGReconNet.ipynb` dosyasını aç.
3. Notebook içindeki **`PTBXL_PATH`** değişkenini PTB-XL veri setinin yoluna ayarla:
   ```python
   PTBXL_PATH = "/içe/aktarılan/ptb-xl/yolu"
   ```
   PTB-XL: https://physionet.org/content/ptb-xl/
4. Hücreleri sırayla çalıştır. Notebook; ön işleme → eğitim → değerlendirme → görselleştirme → **ONNX dışa aktarım** adımlarını içerir.
5. Çıktılar `results/` klasörüne kaydedilir; eğitilen model `model.zip` içinde ONNX olarak yer alır.

## Test Seti Sonuçları (özet)

| | Ortalama |
|---|---|
| Pearson R | 0,8819 |
| RMSE (mV) | 0,3697 |
| MAE (mV) | 0,1777 |

Ekstremite derivasyonlarında (Einthoven ilişkileri gereği) ≈0,997 korelasyon; en zorlu derivasyon V6 (R = 0,6714).

## Dağıtım

Eğitilen ONNX modeli, [`../ai_models_api/`](../ai_models_api/) servisinde `/reconstruct` ve `/predict` uç noktalarında kullanılır.
