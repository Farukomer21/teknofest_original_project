# Tekno Backend

Turkcell Open Gateway (Number Verification + Quality-on-Demand) ile mobil uygulama ve
yapay zeka cikarim imaji (`teknofest-2026/akilli-yol` — `/Users/faruk/Desktop/GeneralCelebi`)
arasinda koprü kuran Node.js/Express backend.

## Kurulum

```bash
npm install
cp .env.example .env   # OGW_CLIENT_ID, OGW_CLIENT_SECRET, BACKEND_PUBLIC_URL doldurulmali
npm run dev
```

`BACKEND_PUBLIC_URL`, OGW'nin sizi geri yonlendirecegi adres olmali (VM'de
`http://<VM_IP>:8080`), cunku `OGW_CALLBACK_PATH` ile birlesip `redirect_uri` olusturur.
Bu URL, Open Gateway tarafinda kayitli redirect_uri ile birebir eslesmelidir.

AI imajini yerelde build etmek icin:
```bash
cd /Users/faruk/Desktop/GeneralCelebi
docker build -t teknofest-2026/akilli-yol:latest .
```

## Uctan uca akis

1. `POST /api/auth/number-verification/start` — mobil uygulama telefon numarasini gonderir,
   backend bir `flowId` uretir ve mobil uygulamanin hücresel ag uzerinden acmasi gereken
   `authorizeUrl`'i doner.
2. Mobil uygulama `authorizeUrl`'i (webview/browser, cihazin SIM'i uzerinden) acar.
   Open Gateway kullaniciyi onayladiktan sonra backend'in `GET /api/auth/callback`
   endpoint'ine `code` ve `state` (=flowId) ile 302 yonlendirir.
3. Backend, `code`'u `access_token`'a cevirir (Basic Auth ile `/oauth2/token`), ardindan
   `/number-verification/v1/verify` ile numarayi dogrular. Sonuc flow'a yazilir.
4. Mobil uygulama `GET /api/auth/number-verification/status/:flowId` ile polling yapar,
   `devicePhoneNumberVerified` alanini okur.
5. NV tamamlandiysa `POST /api/qod/sessions` ile QoD (Quality-on-Demand) oturumu acilir
   (`flowId`, `duration` saniye). `qosProfile` sabit olarak `teknofest2026`,
   `applicationServer.ipv4Address` sabit olarak `0.0.0.0/0` kullanilir.
6. Mobil uygulama stream'den kaydettigi videoyu `POST /api/video/upload`
   (multipart, `video` alani) ile backend'e yukler. Backend videoyu
   `data/input/<executionId>/video.mp4` olarak kaydeder, AI Docker imajini
   (`docker run --gpus all -v .../video.mp4:/app/data/input/video.mp4 -v .../output:/app/data/output ...`)
   arka planda tetikler ve hemen `202 { executionId, status: "PROCESSING" }` doner.
7. Mobil uygulama `GET /api/video/results/:executionId` ile sonucu sorgular:
   `PROCESSING` / `DONE` (+ `results` alaninda results.json icerigi) / `FAILED` (+ `error`).

## Endpoint referansi

| Method | Path | Aciklama |
|---|---|---|
| GET | `/health` | Servis ayakta mi |
| POST | `/api/auth/number-verification/start` | `{ phoneNumber }` -> `{ flowId, correlationId, authorizeUrl }` |
| GET | `/api/auth/callback` | Open Gateway redirect hedefi (`code`, `state`) |
| GET | `/api/auth/number-verification/status/:flowId` | `{ status, devicePhoneNumberVerified }` |
| POST | `/api/qod/sessions` | `{ flowId, duration }` -> QoD `SessionInfo` |
| POST | `/api/video/upload` | multipart `video` -> `{ executionId, status: "PROCESSING" }` |
| GET | `/api/video/results/:executionId` | `{ status, results? , error? }` |

## Mock OGW ile test

Gercek `client_id`/`client_secret` ve hucresel ag olmadan tum NV + QoD akisi test edilebilir.
Uc terminal:

```bash
npm run mock     # sahte Open Gateway, port 9090

OGW_BASE_URL=http://localhost:9090 \
OGW_CLIENT_ID=test-client-id \
OGW_CLIENT_SECRET=test-client-secret \
BACKEND_PUBLIC_URL=http://localhost:8080 \
npm start

npm run flow-test
```

Hata senaryolarini denemek icin mock'u su degiskenlerle baslatin:

| Degisken | Etki |
|---|---|
| `MOCK_FAIL=qod` | QoD `422 QOS_PROFILE_NOT_APPLICABLE` doner |
| `MOCK_FAIL=verify` | NV `403 USER_NOT_AUTHENTICATED_BY_MOBILE_NETWORK` doner |
| `MOCK_FAIL=token` | Token adimi `401` doner |
| `MOCK_TOKEN_TTL=2` | access_token 2 saniyede expire olur |
| `MOCK_SIM_PHONE=+90...` | "SIM kartin" numarasini degistirir (eslesmeyen numara `verified=false`) |

> Mock, bizim tarafimizdaki mantigi dogrular; Turkcell'in gercek implementasyonunun
> spec'e birebir uydugunu kanitlamaz. Gercek NV testi, Turkcell SIM'li bir cihazin
> **mobil verisi uzerinden** yapilmak zorundadir (WiFi'da `403` doner).

## Notlar

- Durum (flow/execution) bellekte (`src/store.js`) tutulur — tek proseslik canli demo
  senaryosu icin yeterli, restart'ta sifirlanir.
- `access_token` suresi dolarsa (`expires_in`, tipik 300sn) QoD istegi `401 TOKEN_EXPIRED`
  doner; mobil uygulama NV adimini tekrarlamali (Adim 3-8 sartname geregi).
- AI imaji `--gpus all` ile calisir; GPU'suz ortamda test icin `.env` icinde
  `AI_USE_GPU=false` ayarlanabilir.
- Uretilen `results.json`'lar `data/output/<executionId>/results.json` altinda kalir,
  yeniden calistirmalar farkli `executionId` uretir.
