// Mock OGW'ye karsi uctan uca NV + QoD akis testi.
//
// Onkosul:  npm run mock        (ayri terminalde, port 9090)
//           npm start           (ayri terminalde, port 8080,
//                                .env icinde OGW_BASE_URL=http://localhost:9090)
// Calistirma: node mock/flowTest.js

const BACKEND = process.env.BACKEND_URL || "http://localhost:8080";
const PHONE = process.env.TEST_PHONE || "+905390000020";

let failures = 0;

function check(label, condition, detail) {
  const mark = condition ? "\x1b[32m✓\x1b[0m" : "\x1b[31m✗\x1b[0m";
  console.log(`${mark} ${label}${detail ? `  ${detail}` : ""}`);
  if (!condition) failures++;
}

async function main() {
  console.log(`\nBackend: ${BACKEND}   Telefon: ${PHONE}\n`);

  // --- 1) NV baslat --------------------------------------------------------
  const startRes = await fetch(`${BACKEND}/api/auth/number-verification/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phoneNumber: PHONE }),
  });
  const start = await startRes.json();
  check("1. NV start 200 dondu", startRes.status === 200, `status=${startRes.status}`);
  check("   flowId uretildi", Boolean(start.flowId));
  check("   authorizeUrl uretildi", Boolean(start.authorizeUrl));

  const authUrl = new URL(start.authorizeUrl);
  check(
    "   scope her iki dpv izni de iceriyor",
    authUrl.searchParams.get("scope")?.includes("number-verification:verify") &&
      authUrl.searchParams.get("scope")?.includes("quality-on-demand:sessions:create")
  );
  check("   state = flowId", authUrl.searchParams.get("state") === start.flowId);

  // --- 2) Mobil uygulamanin yaptigi: /authorize'i ac, 302'yi yakala --------
  const authRes = await fetch(start.authorizeUrl, { redirect: "manual" });
  const location = authRes.headers.get("location");
  check("2. /authorize 302 dondu", authRes.status === 302, `status=${authRes.status}`);
  if (!location) {
    console.log("   Location header yok, akis burada kesildi:", await authRes.text());
    return finish();
  }
  const cbUrl = new URL(location);
  check("   code parametresi geldi", Boolean(cbUrl.searchParams.get("code")));
  check("   state korundu", cbUrl.searchParams.get("state") === start.flowId);

  // --- 3) OGW'nin backend callback'ine yonlendirmesi -----------------------
  const cbRes = await fetch(location);
  check("3. Backend callback islendi", cbRes.status === 200, `status=${cbRes.status}`);

  // --- 4) Mobil uygulamanin polling'i --------------------------------------
  const statusRes = await fetch(`${BACKEND}/api/auth/number-verification/status/${start.flowId}`);
  const status = await statusRes.json();
  check("4. Durum COMPLETED", status.status === "COMPLETED", `status=${status.status}`);
  check(
    "   devicePhoneNumberVerified = true",
    status.devicePhoneNumberVerified === true,
    `deger=${status.devicePhoneNumberVerified}`
  );

  // --- 5) QoD oturumu ------------------------------------------------------
  const qodRes = await fetch(`${BACKEND}/api/qod/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ flowId: start.flowId, duration: 300 }),
  });
  const qod = await qodRes.json();
  check("5. QoD 201 dondu", qodRes.status === 201, `status=${qodRes.status}`);
  check("   qosStatus = REQUESTED", qod.qosStatus === "REQUESTED", `deger=${qod.qosStatus}`);
  check("   sessionId geldi", Boolean(qod.sessionId));
  check("   qosProfile = teknofest2026", qod.qosProfile === "teknofest2026");

  // --- 6) Hata yollari -----------------------------------------------------
  const badPhone = await fetch(`${BACKEND}/api/auth/number-verification/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phoneNumber: "05390000020" }), // E.164 degil
  });
  check("6. Gecersiz numara 400 dondu", badPhone.status === 400, `status=${badPhone.status}`);

  const noFlow = await fetch(`${BACKEND}/api/qod/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ flowId: "olmayan-flow", duration: 60 }),
  });
  check("   Bilinmeyen flow icin QoD 404", noFlow.status === 404, `status=${noFlow.status}`);

  // NV tamamlanmadan QoD denemesi -> 409
  const fresh = await (
    await fetch(`${BACKEND}/api/auth/number-verification/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phoneNumber: PHONE }),
    })
  ).json();
  const earlyQod = await fetch(`${BACKEND}/api/qod/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ flowId: fresh.flowId, duration: 60 }),
  });
  check("   NV tamamlanmadan QoD 409", earlyQod.status === 409, `status=${earlyQod.status}`);

  finish();
}

function finish() {
  console.log(
    failures === 0
      ? "\n\x1b[32mTum kontroller gecti.\x1b[0m\n"
      : `\n\x1b[31m${failures} kontrol basarisiz.\x1b[0m\n`
  );
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error("\nTest calistirilamadi:", err.message);
  console.error("mock (npm run mock) ve backend (npm start) ayakta mi?");
  process.exit(1);
});
