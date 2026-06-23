# HybridECGClassifier — Kardiyak Patoloji Sınıflandırma Modeli

Tam **12-derivasyonlu EKG**'den beş ana kardiyovasküler üst sınıfı **çok etiketli** olarak tespit eden hibrit derin öğrenme modeli. Al-Shaheen tarafından önerilen çerçeve temel alınarak PyTorch ortamında yeniden uygulanmıştır.

**Sınıflar:** NORM (Normal), MI (Miyokard İnfarktüsü), STTC (ST/T Değişikliği), CD (İletim Bozukluğu), HYP (Hipertrofi).

## İçerik

```
Classifier/
├── ECGClassifier.ipynb   # Eğitim (5 katlı CV) + değerlendirme + ONNX dışa aktarım
└── results/              # Eğitim çıktıları
    ├── cv_results.csv             # Fold bazlı metrikler (AUC, F1, Precision, Recall, Acc)
    ├── summary.json               # Özet sonuçlar + hiperparametreler
    ├── cv_metrics.png             # Foldlar arası metrik dağılımı
    ├── roc_curves.png             # ROC eğrileri
    ├── loss_fold{1..5}.png        # Fold bazlı kayıp/AUC eğrileri
    ├── per_class_detail_fold{1..5}.png  # Sınıf bazlı kayıp/AUC gelişimi
    ├── classifier_model.onnx      # Eğitilmiş ONNX modeli
    └── model.onnx (+ .data)       # ONNX (harici ağırlık dosyasıyla)
```

## Model Mimarisi

Gelişmiş bir kodlayıcı (AdvancedECGEncoder) ile demografik dalları birleştiren bütünleşik bir sınıflandırıcı:

- **Gövde:** 2× ResConvBlock (ConvBlock = Conv1d + BatchNorm + SiLU + Dropout).
- **Çok ölçekli dallar:** Üç paralel evrişim dalı, çekirdek boyutları **k = 5, 11, 21** (farklı zaman ölçekleri).
- **Dal dikkat füzyonu:** Softmax tabanlı ağırlıklı toplama.
- **Transformer bloğu:** Konumsal kodlama + çoklu-baş öz-dikkat (8 başlık) + FFN.
- **BiLSTM:** Atlamalı bağlantılı çift yönlü LSTM (128×2).
- **Genişletilmiş konvolüsyon + küresel ortalama havuzlama** → 256 boyutlu öznitelik.
- **Demografik dallar:** Yaş → Linear(1→16)+SiLU; Cinsiyet → Embedding(2→8).
- **Füzyon + başlık:** 256+16+8 → paylaşımlı 512 → 256 → 128 → 5 (ham logit, değerlendirmede Sigmoid).

**Toplam parametre:** 1.432.376 (≈1,43 milyon)

## Kayıp Fonksiyonu — Adaptif Odak Kaybı (Adaptive Focal Loss)

- Sınıf dengeleme ağırlığı (α) her mini-yığında sınıf pozitif oranına göre dinamik güncellenir.
- Odak katsayısı (γ) örnek zorluğuna göre ölçeklenir (γ_taban = 2,0).
- Etiket yumuşatma (ε = 0,1).
- Sınıfa özgü pozitif ağırlık (pos_weight) ile ağırlıklandırılmış BCE üzerine uygulanır.

## Veri Seti

- **PTB-XL** (100 Hz, 1000 örnek). SCP kodları beş üst sınıfa haritalanır (güven ≥ 50 pozitif).
- En az bir etiketi olan **20.373** kayıt kullanılır.
- **5 katlı Hasta Grubu Çapraz Doğrulaması (GroupKFold)** — aynı hasta tek foldda (sızıntı yok).

## Eğitim Stratejisi

| Hiperparametre | Değer |
|---|---|
| Optimizasyon | AdamW (lr = 10⁻³, weight decay = 10⁻⁴) |
| Planlayıcı | ReduceLROnPlateau |
| Batch boyutu | 32 |
| Dropout | 0,3 |
| Erken durdurma | AUC maksimizasyonu (sabır 10) |
| Maksimum epok | 50 |
| Veri artırma | Örnek düzeyi (Gauss, ölçekleme, zaman çarpıtma, taban kayması) + yığın düzeyi (MixUp, CutMix) + azınlık örnekleme |

## Çalıştırma

1. **Ortam:** Google Colab (GPU) veya yerel Jupyter + PyTorch.
2. `ECGClassifier.ipynb` dosyasını aç.
3. **`PTBXL_PATH`** değişkenini PTB-XL yoluna ayarla (https://physionet.org/content/ptb-xl/).
4. Hücreleri sırayla çalıştır: ön işleme → 5 katlı CV eğitimi → değerlendirme → görselleştirme → **ONNX dışa aktarım**.
5. Çıktılar `results/` klasörüne yazılır.

## 5 Katlı Çapraz Doğrulama Sonuçları (özet)

| Metrik | Ortalama ± Std |
|---|---|
| AUC | 0,9254 ± 0,0047 |
| F1 | 0,6851 ± 0,0215 |
| Recall | 0,8979 ± 0,0140 |
| Precision | 0,5918 ± 0,0291 |

En iyi başarım Fold 4'te (AUC 0,9313). Sınıf bazında en yüksek NORM (AUC 0,9646), en düşük HYP (F1 0,3848).

## Dağıtım

Eğitilen ONNX modeli, [`../ai_models_api/`](../ai_models_api/) servisinde `/classify` ve `/predict` uç noktalarında kullanılır.
