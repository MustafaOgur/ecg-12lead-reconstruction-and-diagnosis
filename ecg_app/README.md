# ReconDx — Mobil Uygulama

12-derivasyonlu EKG rekonstrüksiyonu ve kardiyak patoloji sınıflandırma servisini ([`../ai_models_api/`](../ai_models_api/)) kullanan **React Native / Expo** mobil uygulaması.

## Özellikler

- **Üç analiz modu:**
  | Mod | Açıklama | API uç noktası |
  |-----|----------|----------------|
  | Tam Analiz | 3 derivasyon gir → 12 derivasyon + 5 tanı | `/predict` |
  | Sinyal Tamamlama | 3 derivasyon gir → 12 derivasyon | `/reconstruct` |
  | Tanı | 12 derivasyon gir → 5 sınıf tanı | `/classify` |
- **Kimlik doğrulama ve geçmiş:** Firebase Authentication + Cloud Firestore (misafir kullanım da mümkün).
- **EKG görselleştirme:** Klinik EKG kâğıdını andıran kırmızı ızgara üzerinde SVG; yakınlaştırılabilir (pinch-zoom) 12-derivasyon grafiği.
- **Patoloji bilgi pencereleri** ve **karanlık/aydınlık tema**.
- **Çevrimdışı deneme:** PTB-XL kaynaklı gömülü örnek EKG sinyalleri.

## Teknoloji Yığını

React Native 0.81 · Expo ~54 · TypeScript · expo-router (dosya tabanlı yönlendirme) · react-native-svg · Firebase 12 (Auth + Firestore)

## Proje Yapısı

```
ecg_app/
├── app/                      # Ekranlar (expo-router, dosya tabanlı)
│   ├── _layout.tsx           # Kök düzen + Firebase auth durumu
│   ├── auth/                 # login.tsx, register.tsx
│   ├── (tabs)/               # index.tsx (Ana Sayfa), history.tsx (Geçmiş)
│   ├── analysis.tsx          # Analiz ekranı (API isteği)
│   ├── result.tsx            # Sonuç ekranı
│   └── history/[id].tsx      # Geçmiş kaydı detayı
├── components/               # ECGChart.tsx (SVG grafik), DiseaseInfoModal.tsx
├── constants/                # api.ts (uç noktalar), theme.ts
├── context/                  # ThemeContext.tsx
├── services/                 # firebase.js (Auth + Firestore)
└── assets/                   # sample_ecgs.json, diseaseInfo.json, görseller
```

## Kurulum ve Çalıştırma

> Not: Expo sürekli güncellenmektedir. Kod değişikliği yapacaksan `app.json`'daki Expo sürümüne uygun resmî dokümana bak: https://docs.expo.dev/versions/

### 1. Bağımlılıkları yükle
```bash
npm install
```

### 2. API adresini ayarla (`.env`)
Uygulama, çıkarım servisine bağlanmak için API adresini ortam değişkenlerinden okur ([`constants/api.ts`](constants/api.ts)):

```
EXPO_PUBLIC_API_IP=192.168.1.X     # ai_models_api servisinin çalıştığı makinenin IP'si
EXPO_PUBLIC_API_PORT=8000
```

> Gerçek cihazda test ederken `localhost` yerine bilgisayarının **yerel ağ IP adresini** yaz (cihaz ile aynı Wi-Fi ağında olmalı).

### 3. Servisin çalıştığından emin ol
[`../ai_models_api/`](../ai_models_api/) servisini başlat (`docker compose up` veya yerel uvicorn).

### 4. Uygulamayı başlat
```bash
npx expo start          # QR kod ile Expo Go / emülatör
# veya
npx expo start --android
npx expo start --ios
```

## Firebase Yapılandırması

Kimlik doğrulama ve analiz geçmişi için Firebase kullanılır ([`services/firebase.js`](services/firebase.js)). Kendi Firebase projeni kullanacaksan `firebaseConfig` değerlerini güncelle ve Firebase konsolunda **Authentication** (E-posta/Şifre) ile **Cloud Firestore** servislerini etkinleştir.

## Sorumluluk Reddi

Uygulama sonuçları yalnızca bilgilendirme amaçlıdır; kesin tanı için bir kardiyoloğa başvurulmalıdır.
