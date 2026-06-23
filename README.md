# Giyilebilir Cihazlar için Derin Öğrenme Tabanlı 12-Derivasyonlu EKG Rekonstrüksiyonu ve Kardiyak Patoloji Sınıflandırması

Bu depo, giyilebilir cihazlardan elde edilebilen **3 derivasyondan (I, II, V3)** tam **12-derivasyonlu EKG** sinyalini yeniden oluşturan ve bu sinyaller üzerinden **kardiyak patoloji** tespiti yapan, uçtan uca ve dağıtılabilir bir yapay zekâ sisteminin tüm bileşenlerini içerir.

> Kocaeli Üniversitesi Yazılım Mühendisliği Bitirme Tezi — Mustafa Oğur & Emir Sağlam.

## Sistem Mimarisi

```
   [3 derivasyon: I, II, V3]
              │
              ▼
   ┌─────────────────────┐     ┌──────────────────────┐
   │   Reconstruction    │     │     Classifier       │
   │    (ECGReconNet)    │     │ (HybridECGClassifier)│
   │   3 → 12 derivasyon │     │   12 → 5 sınıf       │
   └─────────┬───────────┘     └──────────┬───────────┘
             │  ONNX'e aktar               │ ONNX'e aktar
             └──────────────┬──────────────┘
                            ▼
                 ┌─────────────────────┐        ┌──────────────┐
                 │   ai_models_api     │◀──HTTP──│   ecg_app    │
                 │  (FastAPI + ONNX +  │        │  (ReconDx,   │
                 │      Docker)        │──JSON──▶│ React Native)│
                 └─────────────────────┘        └──────────────┘
                                                       │
                                                  Firebase (Auth + Firestore)
```

## Bileşenler

| Klasör | Açıklama | Teknoloji |
|--------|----------|-----------|
| [`Reconstruction/`](Reconstruction/) | **ECGReconNet** — 3 derivasyondan 9 eksik derivasyonu üretip tam 12-derivasyon oluşturur | PyTorch (Jupyter/Colab) |
| [`Classifier/`](Classifier/) | **HybridECGClassifier** — 12-derivasyondan 5 kardiyak üst sınıfı (NORM, MI, STTC, CD, HYP) tespit eder | PyTorch (Jupyter/Colab) |
| [`ai_models_api/`](ai_models_api/) | İki modeli ONNX olarak sunan **REST API** servisi | FastAPI · ONNX Runtime · Docker |
| [`ecg_app/`](ecg_app/) | Servisi kullanan **mobil uygulama** (ReconDx) | React Native · Expo · TypeScript · Firebase |

Her klasörün kendi `README.md` dosyasında ayrıntılı kurulum ve çalıştırma talimatları bulunur.

## Uçtan Uca Akış

1. **Modelleri eğit** (isteğe bağlı — eğitilmiş ONNX modelleri hazırdır):
   - [`Reconstruction/`](Reconstruction/README.md) → ECGReconNet'i eğit ve ONNX'e aktar.
   - [`Classifier/`](Classifier/README.md) → HybridECGClassifier'ı eğit ve ONNX'e aktar.
2. **Servisi çalıştır:** [`ai_models_api/`](ai_models_api/README.md) → ONNX modellerini yükleyip REST API'yi ayağa kaldır (Docker veya yerel).
3. **Mobil uygulamayı çalıştır:** [`ecg_app/`](ecg_app/README.md) → API adresini ayarla ve uygulamayı başlat.

## Hızlı Başlangıç

```bash
# 1) Servisi Docker ile çalıştır
cd ai_models_api
docker compose up --build        # http://localhost:8000

# 2) Mobil uygulamayı çalıştır (ayrı terminal)
cd ecg_app
npm install
# .env içine API adresini yaz (EXPO_PUBLIC_API_IP / PORT)
npx expo start
```

## Veri Seti

Tüm modeller, kamuya açık **[PTB-XL](https://physionet.org/content/ptb-xl/)** EKG veri seti (18.869 hasta, 21.799 kayıt, 100 Hz) üzerinde geliştirilmiştir.

## Başlıca Sonuçlar

- **Rekonstrüksiyon:** 9 hedef derivasyonda ortalama Pearson R ≈ **0,88**.
- **Klinik doğrulama:** Orijinal ve rekonstrükte sinyaller arasında tanısal başarım (makro AUC) kaybı **%2'nin altında** (0,8858 → 0,8689).
- **Sınıflandırma:** 5 katlı çapraz doğrulamada ortalama AUC **0,9254 ± 0,0047**.

## Lisans / Kullanım

Bu çalışma akademik bir bitirme tezi kapsamında geliştirilmiştir. Sonuçlar yalnızca bilgilendirme amaçlıdır; kesin tanı için bir kardiyoloğa başvurulmalıdır.
