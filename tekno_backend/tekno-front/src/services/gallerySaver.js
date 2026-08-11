/**
 * SU AN KULLANILMIYOR.
 *
 * Hakemlere gidecek MP4 artik telefona indirilmiyor: VM'de duruyor ve Lifebox'a
 * laptoptan yukleniyor (GET /api/video/latest/mp4). Sartname 1.4 galeriden hic
 * bahsetmiyor, yalnizca MP4'un Lifebox uzerinden paylasilmasini istiyor —
 * 113 MB'lik geri indirme 5 dakikalik pencereden bosa gidiyordu.
 *
 * Yeniden devreye alinacaksa app.json'a expo-media-library eklentisi geri
 * eklenmeli (galeri izinleri manifest'e oradan giriyor).
 */
import { Directory, File, Paths } from "expo-file-system";
import * as MediaLibrary from "expo-media-library";

import { BASE_URL } from "./httpClient";

/**
 * Kaydi telefon galerisine ekler.
 *
 * Neden backend'den indiriyoruz: cihazdaki kayit MPEG-TS (.ts) ve galeri bu
 * konteyneri video olarak tanimiyor. Backend yukleme biter bitmez `-c copy` ile
 * MP4'e ceviriyor (yeniden kodlama yok, aninda); galeriye giren o MP4 oluyor.
 *
 * Zamanlama: remux, AI inference'tan ONCE tamamlaniyor (aiRunner.processUpload
 * once REMUX sonra INFERENCE asamasina geciyor). Yani AI calisirken indirme
 * yapilabilir — iki is paralel yurur.
 *
 * Amac: hakemlere Lifebox uzerinden paylasilacak MP4 (sartname 1.4) telefonda
 * elle erisilebilir olsun. Lifebox'in belgelenmis bir yukleme API'si yok, bu
 * yuzden son adim elle yapiliyor.
 */

const ALBUM = "Teknofest";
const WORK_DIR_NAME = "mp4-export";
/** Remux birkac saniye surebilir; hazir olana kadar tekrar denenir. */
const MAX_ATTEMPTS = 10;
const RETRY_DELAY_MS = 2000;
/**
 * Gereken bos alan: 1080p kaydi ~110 MB ve gecici olarak iki kopya olusuyor
 * (onbellek + galeri). Pay birakarak 300 MB.
 */
const MIN_FREE_BYTES = 300 * 1024 * 1024;

/**
 * @param {string} executionId  backend'in dondurdugu kayit kimligi
 * @param {(stage:string)=>void} [onStage]  "PERMISSION" | "DOWNLOADING" | "SAVING"
 * @returns {Promise<{uri:string, fileName:string, sizeBytes:number}>}
 */
export async function saveCaptureToGallery(executionId, onStage) {
  if (!executionId) throw new Error("executionId gerekli");

  onStage?.("PERMISSION");
  /**
   * DIKKAT — `writeOnly: true` KULLANILMAMALI.
   *
   * Kutuphanenin Android tarafinda (MediaLibraryModule.getManifestPermissions)
   * Android 13+ icin izin listesi soyle kuruluyor:
   *
   *   shouldAddWriteExternalStorage = SDK_INT < TIRAMISU            -> false
   *   READ_EXTERNAL_STORAGE.takeIf { !writeOnly && !granular }      -> dislaniyor
   *   shouldIncludeGranular = granular && !writeOnly                -> false
   *
   * Yani writeOnly=true iken liste BOS kaliyor: hicbir izin istenmiyor, ardindan
   * createAssetAsync -> requireSystemPermissions() PermissionsException atiyor.
   * Video galeriye hic eklenmiyordu.
   *
   * Cozum: writeOnly=false + yalnizca "video" granular izni. Manifest'te
   * READ_MEDIA_VIDEO tanimli oldugu icin gecerli, ve fotograf/ses erisimi
   * istemedigimiz icin gereksiz genis izin de almiyoruz.
   */
  const permission = await MediaLibrary.requestPermissionsAsync(false, ["video"]);
  if (!permission.granted) {
    const error = new Error("Galeri izni verilmedi");
    error.code = "PERMISSION_DENIED";
    throw error;
  }

  onStage?.("DOWNLOADING");
  const file = await downloadMp4(executionId);

  onStage?.("SAVING");
  const assetUri = await addToLibrary(file.uri);

  // Ara kopya galeriye alindiktan sonra gereksiz — cihazda yer tutmasin.
  const sizeBytes = file.size;
  const fileName = file.uri.split("/").pop();
  file.delete();

  return { uri: assetUri, fileName, sizeBytes };
}

/**
 * Dosyayi galeriye ekler ve album denemesini yapar.
 *
 * `createAssetAsync` tam galeri iznine ihtiyac duyuyor (kutuphane notu:
 * "requires CAMERA_ROLL permission"). Biz yalnizca ekleme izni istedigimiz icin
 * iOS'ta reddedilebilir. O durumda `saveToLibraryAsync`'e dusuyoruz — bu yalnizca
 * ekleme izniyle calisiyor ama asset nesnesi dondurmuyor, dolayisiyla album de
 * yapilamiyor. Android'de ilk yol calisiyor.
 */
async function addToLibrary(localUri) {
  try {
    const asset = await MediaLibrary.createAssetAsync(localUri);
    await addToAlbum(asset);
    return asset.uri;
  } catch {
    await MediaLibrary.saveToLibraryAsync(localUri);
    return localUri;
  }
}

/** Remux bitene kadar bekleyip MP4'u cihaza indirir. */
async function downloadMp4(executionId) {
  const workDir = new Directory(Paths.cache, WORK_DIR_NAME);
  if (!workDir.exists) workDir.create({ intermediates: true });

  const target = new File(workDir, `teknofest_${executionId.slice(0, 8)}.mp4`);
  if (target.exists) target.delete();

  // Dosya once onbellege iniyor, sonra galeriye KOPYALANIYOR — yani kisa bir sure
  // iki kopya birden duruyor. Yer yoksa yarida kalmis bir dosya uretmemek icin
  // bastan kontrol ediyoruz. (Tasima diye bir islem yok, kopyalama zorunlu.)
  const available = Paths.availableDiskSpace ?? Infinity;
  if (available < MIN_FREE_BYTES) {
    const error = new Error(`Cihazda yer yok (${(available / 1048576).toFixed(0)} MB bos)`);
    error.code = "NO_SPACE";
    throw error;
  }

  const url = `${BASE_URL}/api/video/${executionId}/mp4`;
  let lastError = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const downloaded = await File.downloadFileAsync(url, target);
      // Backend hazir degilse 404 govdesi de dosya olarak inebilir; boyuta bakip
      // gercek video mu diye anliyoruz.
      if (downloaded.size > 1024) return downloaded;
      downloaded.delete();
      lastError = new Error("MP4 henuz hazir degil");
    } catch (error) {
      lastError = error;
    }

    if (attempt < MAX_ATTEMPTS) await sleep(RETRY_DELAY_MS);
  }

  throw lastError ?? new Error("MP4 indirilemedi");
}

/**
 * "Teknofest" albumune koyar. Album islemi basarisiz olursa yutulur:
 * onemli olan videonun galeride olmasi, hangi albumde oldugu degil.
 */
async function addToAlbum(asset) {
  try {
    const album = await MediaLibrary.getAlbumAsync(ALBUM);
    if (album) await MediaLibrary.addAssetsToAlbumAsync([asset], album, false);
    else await MediaLibrary.createAlbumAsync(ALBUM, asset, false);
  } catch {
    // Album yoksa/olusturulamadiysa video yine galeride duruyor.
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
