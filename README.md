# 🚗 BUUNTARGET — TEKNOFEST Entegre Araç ve Sürücü Analiz Sistemi (5G & Open Gateway Entegreli)

![TEKNOFEST](https://img.shields.io/badge/TEKNOFEST-2026-blue.svg)
![Mobile App](https://img.shields.io/badge/Mobil_Uygulama-BUUNTARGET-brightgreen.svg)
![5G Network](https://img.shields.io/badge/Turkcell-Open_Gateway_5G-red.svg)
![AI Framework](https://img.shields.io/badge/AI-YOLOv8_%7C_BoT--SORT_%7C_EasyOCR-orange.svg)

**BUUNTARGET**, TEKNOFEST projesi kapsamında geliştirilmiş; mobil uygulama, 5G hücresel ağ doğrulaması (Turkcell Open Gateway), dinamik bant genişliği servisi (QoD) ve yapay zeka/bilgisayarlı görü tabanlı sürücü & araç analiz sistemini uçtan uca birleştiren yenilikçi bir teknoloji çözümüdür.

---

## 📢 Proje Materyalleri & İndirme Bağlantıları

> [!IMPORTANT]
> ### 📱 Mobil Uygulama (BUUNTARGET)
> Uygulamamızı telefonunuza indirip hemen denemek isterseniz **`TARGET_4.APK`** (veya proje dizinindeki `target_5.apk`) dosyasını Android cihazınıza indirip kurabilirsiniz:
> - 📥 **APK İndir:** [`target_5.apk`](file:///Users/faruk/Desktop/celebi5g/target_5.apk) (Mobil Uygulama Dosyası: `TARGET_4.APK`)

> [!NOTE]
> ### 📊 Sunum Slaytları ve Demo Videoları
> TEKNOFEST değerlendirme süreci ve jüri sunumu için hazırladığımız **sunum slaytları** ve **çalışma/demo videoları** projeye eklenmiştir. Aşağıdaki dosyalardan doğrudan inceleyebilir ve izleyebilirsiniz:
> - 🖥️ **Sunum Slaytları:** [`celebi_sunum.pptx`](file:///Users/faruk/Desktop/celebi5g/celebi_sunum.pptx) *(TEKNOFEST Proje Sunum Slaytı)*
> - 🎥 **Demo & Test Videosu 1:** [`teknofest_2026-08-08_15-36-23.mp4`](file:///Users/faruk/Desktop/celebi5g/teknofest_2026-08-08_15-36-23.mp4) *(Canlı Sistem Ekran Kaydı ve AI Analiz Testi)*
> - 🎥 **Demo & Tanıtım Videosu 2:** [`ezyZip.mp4`](file:///Users/faruk/Desktop/celebi5g/ezyZip.mp4) *(Proje Tanıtım ve Saha Test Görselleri)*

---

## ✨ Sistem Özellikleri ve Yetenekleri

### 1. 📱 BUUNTARGET Mobil Uygulaması (`tekno_backend/tekno-front`)
- **Hücresel Ağ Doğrulaması:** SIM kart üzerinden şifresiz ve güvenli `Number Verification` (Numara Doğrulama).
- **Video Yükleme & Stream:** Sürüş esnasında kaydedilen videoların yüksek hızda merkeze aktarılması.
- **Canlı Durum Takibi:** AI işleme durumunun (`PROCESSING` / `DONE` / `FAILED`) gerçek zamanlı takibi ve sonuç ekranı.

### 2. 📡 5G & Turkcell Open Gateway Entegrasyonu (`tekno_backend`)
- **Number Verification (NV) API:** Kullanıcının SIM kartını mobil veri üzerinden doğrudan doğrular (WiFi ihlallerini engeller).
- **Quality-on-Demand (QoD) API:** Video aktarımı sırasında kesintisiz ve yüksek kaliteli veri iletimi için hücresel ağda geçici `QoS` (Quality of Service) profili tanımlar.

### 3. 🧠 Yapay Zeka & Bilgisayarlı Görü Motoru (`teknofestdeneme`)
- 🚘 **Araç Tespiti ve Takibi:** BoT-SORT algoritması ile yüksek doğrulukta dinamik nesne ve araç takibi.
- 🎨 **Araç Tipi ve Renk Sınıflandırması:** Hatchback, SUV, Sedan araç tipi ve renk tespiti.
- 🪪 **Plaka Tespiti ve Okuma:** YOLOv8 + EasyOCR entegrasyonu ile otomatik plaka tanıma.
- 🪟 **Ön Cam Tespiti & Sürücü Odaklama:** Sürücü ve ön koltuk yolcularına odaklı otomatik kırpma (crop).
- ⚠️ **Sürücü İhlal & Davranış Analizi:** 
  - Emniyet kemeri takmama ihlali
  - Direksiyon başında sigara kullanımı
  - Seyir halinde cep telefonu kullanımı
  - Tehlikeli araç kullanımı ve slalom tespiti

---

## 📂 Proje Dizin Yapısı

```
celebi5g/
├── README.md                           ← Proje ana açıklama dosyası (Şu an okuduğunuz belge)
├── readme.txt                          ← Kaynak kod lokasyonları ve demo notları
├── TARGET_4.APK (target_5.apk)          ← BUUNTARGET Mobil Uygulaması (Android APK)
├── celebi_sunum.pptx                   ← TEKNOFEST Jüri Sunum Slaytları
├── teknofest_2026-08-08_15-36-23.mp4   ← TEKNOFEST Ekran Kaydı ve Sistem Test Videosu
├── ezyZip.mp4                          ← Demo ve Saha Tanıtım Videosu
│
├── tekno_backend/                      ← Node.js Express Backend & Mobil Ön Yüz
│   ├── tekno-front/                   ← BUUNTARGET Mobil Uygulama Kaynak Kodları (React Native / Web)
│   ├── OpenGateway/                    ← Turkcell Open Gateway API istemcileri (NV + QoD)
│   ├── mock/                           ← Mock Open Gateway Test Sunucusu
│   ├── src/                            ← API Endpoint'leri ve Servis Mantığı
│   └── package.json
│
└── teknofestdeneme/                    ← Yapay Zeka ve Bilgisayarlı Görü Çıkarım Motoru
    ├── main.py                         ← AI Ana İşleme Hattı (Pipeline)
    ├── Dockerfile                      ← AI Servisi Docker Konfigürasyonu
    ├── src/                            ← Dedektörler (Araç, Plaka, Kemer, Sürücü Davranış)
    ├── slalom/                         ← Slalom Tespit Modülü
    └── weights/                        ← Eğitilmiş YOLOv8 Model Ağırlıkları (.pt)
```

---

## 🔄 Uçtan Uca Çalışma Akışı

```mermaid
sequenceDiagram
    autonumber
    participant Mobil as BUUNTARGET App (TARGET_4.APK)
    participant OGW as Turkcell Open Gateway
    participant Backend as Node.js Backend (tekno_backend)
    participant AI as AI Engine (teknofestdeneme)

    Mobil->>Backend: POST /api/auth/number-verification/start (Telefon No)
    Backend-->>Mobil: authorizeUrl & flowId
    Mobil->>OGW: Mobil Veri Üzerinden SIM Doğrulama (authorizeUrl)
    OGW->>Backend: Redirect Callback (code, state)
    Backend->>OGW: Verify Code & Token Exchange
    Mobil->>Backend: GET /status/:flowId (Doğrulama Onayı)
    Backend->>OGW: POST /api/qod/sessions (5G QoD Bant Genişliği Başlat)
    Mobil->>Backend: POST /api/video/upload (Sürüş Videosu Yükleme)
    Backend->>AI: Docker Exec (YOLOv8 + BoT-SORT + EasyOCR Analizi)
    AI-->>Backend: result.json (İhlal ve Araç Tespit Sonuçları)
    Mobil->>Backend: GET /api/video/results/:executionId
    Backend-->>Mobil: İhlal Analiz Raporu & Detaylar
```

---

## 🛠️ Kurulum ve Çalıştırma Rehberi

### 1. Mobil Uygulama (BUUNTARGET)
Uygulamayı doğrudan Android akıllı telefonunuza kurmak için dizindeki [`target_5.apk`](file:///Users/faruk/Desktop/celebi5g/target_5.apk) (**`TARGET_4.APK`**) dosyasını telefonunuza aktarıp APK kurulumuna onay vererek çalıştırabilirsiniz.

### 2. Backend Sunucusu (`tekno_backend`)
```bash
cd tekno_backend
npm install
cp .env.example .env   # Ortam değişkenlerini (OGW_CLIENT_ID vb.) düzenleyin
npm run dev
```

### 3. Yapay Zeka Çıkarım Motoru (`teknofestdeneme`)
AI Docker imajını derlemek ve bağımsız test etmek için:
```bash
cd teknofestdeneme
docker build -t teknofest-2026/akilli-yol:latest .

# Veya yerel Python ortamında çalıştırmak için:
pip install -r requirements.txt
python main.py --video video_1.mp4 --output sonuclar.json
```

---

## 📄 Çıktı Formatı Örneği (`results.json`)

Analiz tamamlandığında AI motorunun ürettiği sonuç formatı:

```json
{
  "video_id": "video_surus_test.mp4",
  "arac_bilgisi": {
    "tip": "SUV",
    "plaka": "34TC8532",
    "renk": "Siyah",
    "confidence_score": 0.892
  },
  "tespitler": [
    {
      "zaman_saniye": 2.15,
      "kategori": "sofor_eylemi",
      "etiket": "sigara_icme",
      "confidence_score": 0.88
    },
    {
      "zaman_saniye": 4.50,
      "kategori": "guvenlik_ihlali",
      "etiket": "emniyet_kemeri_tasilmamasi",
      "confidence_score": 0.94
    }
  ]
}
```

---

## 🏆 TEKNOFEST Proje Ekibi & Teşekkür
Bu proje TEKNOFEST 2026 yarışma standartlarına ve Turkcell Open Gateway 5G API isterlerine tam uyumlu olarak geliştirilmiştir. Sunum slaytlarımızı ve demo videolarımızı yukarıdaki bağlantılardan inceleyebilirsiniz.
