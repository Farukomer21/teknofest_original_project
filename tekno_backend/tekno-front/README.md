# tekno-front — Open Gateway Demo (React Native / Expo)

Teknofest finali canlı demo mobil uygulaması. `Open Gateway Demo App.dc.html` tasarım
dokümanındaki **21 ekranın tamamı** — boş, bekleyen, başarılı ve hatalı durumlarıyla —
birbirine bağlı gerçek bir akış olarak yazıldı. Hiçbir ekran "varsayılan olarak" açık değil;
her biri bir dokunuşla açılıyor ve bir sonraki adıma yönlendiriyor.

## Çalıştırma

```bash
cd tekno-front
npm install
npx expo start        # ardından iOS/Android/Expo Go
```

Backend adresi `app.json → expo.extra.backendUrl` içinde. Fiziksel cihazda test
ederken `localhost` yerine makinenin LAN IP'sini yazın (`http://192.168.x.x:8080`).

Uygulama varsayılan olarak **demo modunda** açılır (backend gerekmez). Gerçek backend'e
bağlanmak için: logoya uzun bas → **Sahne kontrolü** → API kaynağı → `Live`.

## Ekran haritası ve geçişler

| Tasarım | Ekran | Nereden açılır | Nereye götürür |
|---|---|---|---|
| 01.0 Açılış | `screens/auth/BootScreen` | uygulama açılışı | → Giriş |
| 01.1 Giriş | `screens/auth/SignInScreen` | Boot sonrası | `Sign in` → doğrulanıyor |
| 01.2 Doğrulanıyor | aynı ekran, `verifying` durumu | `Sign in` | başarılı → Home |
| 01.3 Giriş başarısız | aynı ekran, `failed` durumu | doğrulama reddi | `Retry` → tekrar |
| 01.4 Wi-Fi engeli | `BottomSheet` | Wi-Fi açıkken `Sign in` | ayarlar / tekrar dene |
| 02.0 Home | `screens/home/HomeScreen` | doğrulama sonrası | `Enable QoD`, `Teknofest Start` |
| 02.1 QoD aktif | `QodCard` AVAILABLE | `Enable QoD` | `Teknofest Start` → Stream |
| 02.2 QoD başarısız | `QodCard` UNAVAILABLE | QoD reddi | `Devam et →` (puan kaybı yok) |
| 02.3 QoD beklemede | `QodCard` REQUESTED | `Enable QoD` anı | otomatik sonuç |
| 03.0 1080p kayıt | `screens/stream/StreamScreen` | `Teknofest Start` | `Kaydı durdur` → Upload |
| 03.1 240p düşüş | aynı ekran, uyarı hali | QoD kapalıyken | `Kayda devam` |
| 03.2 Kayıt kesildi | aynı ekran, `INTERRUPTED` | HLS-504 | `Elimdeki parçayı yükle` → Upload |
| 04.0 Yükleme | `screens/upload/UploadScreen` | kayıt bitişi | bitince → AI Result |
| 04.1 Yükleme hatası | aynı ekran, `FAILED` | UP-408 | `Kaldığı yerden devam et` |
| 05.0 Processing | `screens/ai/AiResultScreen` | yükleme sonrası | otomatik güncellenir |
| 05.1 Done | aynı ekran, `DONE` | inference bitişi | ham JSON kopyalanır |
| 05.2 Failed | aynı ekran, `FAILED` | AI-500 | `Konteyner loglarını gör` |
| 06.0 Trace | `screens/trace/TraceScreen` | alt sekme | dışa aktar / Lifebox |
| 06.1 Oturum sona erdi | `navigation/SessionExpiredDialog` | token 20 dk | `Yeniden doğrula` |

Alt sekmeler: **Home · AI Result · Trace**. `Stream` ve `Upload` sekme değil,
Home'dan tıklanarak açılan yığın (stack) ekranlarıdır — tasarımdaki akış sırası budur.

## Sahne kontrolü (jüri demosu)

Üst bardaki **logoya uzun basın** → her adımın başarılı/hatalı sonucunu seçebileceğiniz
panel açılır. Kural: seçilen hata **yalnızca bir kez** oluşur; "tekrar dene" dendiğinde akış
devam eder — tasarımın "hiçbir hata ekranı akışı kesmez" kuralı böyle korunur. Senaryoyu
her değiştirdiğinizde hatalar yeniden kurulur. Aynı panelden 06.1 oturum bitişi de tetiklenir.

## Klasör yapısı

```
src/
  theme/        renk, tipografi, ölçü token'ları (tasarım "00 · Tasarım dili")
  components/
    primitives/ Text, Button, Card, Badge, Spinner, Divider
    feedback/   ErrorCard, InfoNote, LogPanel, ProgressBar, StepItem, BottomSheet, DialogModal
    data/       KeyValueRow, BarChart, ScoreStrip, StripeSurface
    forms/      PhoneField (MSISDN), SegmentedControl
    layout/     Screen, AppHeader, AppTabBar
    domain/     SessionCard, QodCard, VideoStage, RecordingCard, UploadCard, AiResultCards, TraceItem
  context/      Scenario, Trace, Auth, Qod, Stream, Pipeline (+ AppProviders)
  navigation/   RootNavigator, AuthStack, MainTabs, SessionExpiredDialog
  screens/      auth · home · stream · upload · ai · trace · settings
  services/     api (seçici), liveApi (backend), demoApi (taklit), httpClient, networkService
  hooks/        useInterval, useCountdown
  utils/        format, constants (5 dk / 10 dk / puan kuralları)
```

Ekranlarda ham renk veya `fontSize` yoktur; hepsi `theme` token'larından gelir.
Aynı şekilde süre/puan kuralları tek yerde: `utils/constants.js`.

## Backend eşleşmesi

`services/liveApi.js` `tekno_backend` ile birebir eşleşir:

- `POST /api/auth/number-verification/start` → `{ flowId, authorizeUrl }`
- `GET  /api/auth/number-verification/status/:flowId`
- `POST /api/qod/sessions` `{ flowId, duration }`
- `POST /api/video/upload` (multipart, `video` alanı)
- `GET  /api/video/results/:executionId`

Live modda numara doğrulama, operatör onay sayfasını `expo-web-browser` ile açar
(OIDC authorization code, 3-legged) ve dönüşte status endpoint'ini sorgular.

## Bilinçli bırakılan iki nokta

1. **Video oynatma/kayıt simüle ediliyor.** `VideoStage` tasarımdaki yer tutucuyu çizer,
   `StreamContext` kaydı zamanlayıcıyla yönetir (5 dk limiti, segment sayacı, ABR kararı
   gerçek kurallarla). Gerçek HLS oynatıcı/kaydedici takıldığında dosya yolunu
   `useStream().attachCaptureFile(uri)` ile verin — yükleme katmanı onu doğrudan kullanır.
   Live modda dosya yoksa yükleme `NO_CAPTURE` hatasıyla açıkça uyarır.
2. **`expo export --platform ios` (bytecode)** bu makinede `hermesc`'in
   `expo-modules-core` içindeki private class field'larını derleyememesi nedeniyle hata
   veriyor; JS paketi sorunsuz üretiliyor (`--no-bytecode` ile doğrulandı, 915 modül).
   `expo start` / Expo Go akışını etkilemez.
