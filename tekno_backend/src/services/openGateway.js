const axios = require("axios");
const config = require("../config");

function callbackUrl() {
  return `${config.publicUrl}${config.ogw.callbackPath}`;
}

// Adim 3/4: Mobil uygulamanin acmasi gereken /authorize linki.
function buildAuthorizeUrl(state) {
  const url = new URL(`${config.ogw.baseUrl}/oauth2/authorize`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", config.ogw.clientId);
  url.searchParams.set("redirect_uri", callbackUrl());
  url.searchParams.set("scope", config.ogw.scope);
  url.searchParams.set("state", state);
  return url.toString();
}

// Adim 7/8: authorization code -> access_token (Basic auth ile).
async function exchangeCodeForToken(code) {
  const basic = Buffer.from(`${config.ogw.clientId}:${config.ogw.clientSecret}`).toString("base64");
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: callbackUrl(),
  });

  const { data } = await axios.post(`${config.ogw.baseUrl}/oauth2/token`, body, {
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
  });

  // { access_token, id_token, token_type, expires_in }
  return {
    accessToken: data.access_token,
    idToken: data.id_token,
    tokenType: data.token_type,
    expiresAt: Date.now() + Number(data.expires_in || 300) * 1000,
  };
}

// Adim 9/10: numara dogrulama.
async function verifyNumber(accessToken, phoneNumber, correlationId) {
  const { data } = await axios.post(
    `${config.ogw.baseUrl}/number-verification/v1/verify`,
    { phoneNumber },
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "x-correlator": correlationId,
      },
    }
  );
  return data.devicePhoneNumberVerified === true;
}

// QoD oturumu olustur (0.0.0.0/0, qosProfile: teknofest2026).
async function createQodSession(accessToken, duration, correlationId) {
  const { data } = await axios.post(
    `${config.ogw.baseUrl}/quality-on-demand/v1/sessions`,
    {
      duration,
      applicationServer: { ipv4Address: "0.0.0.0/0" },
      qosProfile: config.ogw.qosProfile,
    },
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "x-correlator": correlationId,
      },
    }
  );
  return data;
}

module.exports = {
  callbackUrl,
  buildAuthorizeUrl,
  exchangeCodeForToken,
  verifyNumber,
  createQodSession,
};
