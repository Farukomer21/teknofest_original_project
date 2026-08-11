import { createContext, useCallback, useContext, useMemo, useState } from "react";

import { STREAM } from "../utils/constants";

/**
 * Yayin adresi.
 *
 * Final gunu farkli bir video yayinlanacak ve sartname yalnizca yolu
 * degistirecek — host ayni CDN'de kaliyor. Bu yuzden adres artik sabit degil:
 * kullanici ana ekrandan yolu giriyor.
 *
 *   https://teknofest-arge-turkcell.ercdn.net/  +  hls/4/pZ/faz2/faz2.smil/playlist.m3u8
 *                    sabit (host)                          duzenlenebilir (yol)
 *
 * Host normalde kilitli: sahnede yazim hatasi yapip yanlis sunucuya gitmemek
 * icin. Organizatorler bambaska bir adres verirse kilit acilip tam URL
 * yazilabiliyor (`unlockHost`).
 *
 * Kalici DEGIL — uygulama kapaninca varsayilana doner. Bilincli tercih:
 * yarisma gunu tek bir adres girilecek, eski bir degerin sessizce kalmasi
 * yanlis videoyu kaydetmekten daha kotu.
 *
 * QodContext (bant genisligi olcumu) ve StreamContext (kayit) ayni adresi
 * okudugu icin bu saglayici ikisinin de USTUNDE durmali.
 */
const StreamSourceContext = createContext(null);

/** "/hls/..." ya da "hls/..." — ikisi de kabul, host ile birlestirirken tekilleniyor. */
const joinUrl = (host, path) => `${host.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;

export function StreamSourceProvider({ children }) {
  const [path, setPath] = useState(STREAM.defaultPath);
  /** Host kilidi acildiysa tam URL burada tutulur; aksi halde null. */
  const [fullUrl, setFullUrl] = useState(null);
  const hostLocked = fullUrl === null;

  const masterUrl = useMemo(
    () => (hostLocked ? joinUrl(STREAM.host, path) : fullUrl.trim()),
    [fullUrl, hostLocked, path]
  );

  /** Kilidi ac: alan artik tam URL'i duzenler, mevcut adresle baslar. */
  const unlockHost = useCallback(() => {
    setFullUrl((current) => current ?? joinUrl(STREAM.host, path));
  }, [path]);

  /** Kilidi kapat: host sabit adrese doner, yol korunur. */
  const lockHost = useCallback(() => setFullUrl(null), []);

  const reset = useCallback(() => {
    setPath(STREAM.defaultPath);
    setFullUrl(null);
  }, []);

  const value = useMemo(
    () => ({
      /** Kayit ve olcumun kullandigi tam adres. */
      masterUrl,
      /** Kilitliyken duzenlenen deger (yol), acikken tam URL. */
      value: hostLocked ? path : fullUrl,
      onChange: hostLocked ? setPath : setFullUrl,
      host: STREAM.host,
      hostLocked,
      unlockHost,
      lockHost,
      reset,
      /** Varsayilandan sapildi mi — ekranda isaretlemek icin. */
      isDefault: hostLocked && path === STREAM.defaultPath,
    }),
    [fullUrl, hostLocked, lockHost, masterUrl, path, reset, unlockHost]
  );

  return <StreamSourceContext.Provider value={value}>{children}</StreamSourceContext.Provider>;
}

export function useStreamSource() {
  const context = useContext(StreamSourceContext);
  if (!context) throw new Error("useStreamSource, StreamSourceProvider icinde kullanilmali");
  return context;
}
