"""
Entegre Video Isleme Pipeline
=================================
Pipeline siralama:
  1. Arac tespiti + BoT-SORT takibi (tip siniflandirmasi dahil)
  2. Araç renk siniflandirmasi (vehicle crop uzerinde)
  3. Plaka okuma (vehicle crop uzerinde)
  4. On cam tespiti (vehicle crop icinde) + crop kaydetme
  5. On cam crop uzerinde insan tespiti
  6. Geometrik surucu atamasi
  7. Surucu crop icinde kemer + eylem analizi
  8. On cam crop uzerinde nesne (teknocan/bilgisayar) tespiti
  9. Sonuclarin birlestirilmesi ve JSON formatina donusturulmesi
"""
import os
import cv2
import numpy as np
import threading
import queue
import concurrent.futures
from collections import Counter
from ultralytics import YOLO

from src.config import (
    TYPE_MODEL,
    VEHICLE_CONF_THRESHOLD, CROPS_OUTPUT_DIR,
    MIN_VEHICLE_FRAME_COUNT, WINDSHIELD_CONF_THRESHOLD,
    MIN_VEHICLE_WIDTH_RATIO, MAX_VEHICLE_WIDTH_RATIO,
    WINDSHIELD_Y_MAX_RATIO, WINDSHIELD_AREA_MAX_RATIO,
    TRACK_MERGE_IOU_THRESHOLD, TRACK_MERGE_WINDOW_SECONDS,
    TYPE_CONF_THRESHOLD, COLOR_CONF_THRESHOLD, SNAPSHOT_INTERVAL_SECONDS
)
from src.utils import crop_bbox, save_crop, compute_iou, format_output_json
from src.detectors import WindshieldDetector, ColorClassifier, PlateReader, DriverAnalyzer
from slalom import detect_slalom


class AsyncVideoReader:
    def __init__(self, path, queue_size=128):
        self.cap = cv2.VideoCapture(path)
        self.q = queue.Queue(maxsize=queue_size)
        self.stopped = False
        self.t = threading.Thread(target=self.update, args=())
        self.t.daemon = True

    def start(self):
        self.t.start()
        return self

    def update(self):
        while True:
            if self.stopped:
                break
            if not self.q.full():
                ret, frame = self.cap.read()
                if not ret:
                    self.stop()
                    break
                self.q.put((ret, frame))
            else:
                import time
                time.sleep(0.01)

    def read(self):
        if self.stopped and self.q.empty():
            return False, None
        return self.q.get()

    def isOpened(self):
        return not self.stopped or not self.q.empty()

    def get(self, propId):
        return self.cap.get(propId)

    def release(self):
        self.stop()
        self.cap.release()

    def stop(self):
        self.stopped = True

class VideoPipeline:
    """
    Tum alt sistemleri (arac, plaka, on cam, surucu) entegre eden ana sinif.
    """
    def __init__(self):
        print("[Info] Modeller Yukleniyor...")

        if not os.path.exists(TYPE_MODEL):
            raise FileNotFoundError(
                f"Arac tespit modeli bulunamadi: {TYPE_MODEL}\n"
                f"Lutfen 'weights/type_best.pt' dosyasinin mevcut oldugunu kontrol edin."
            )
        self.vehicle_detector    = YOLO(TYPE_MODEL)
        self.color_classifier    = ColorClassifier()
        self.windshield_detector = WindshieldDetector()

        try:
            self.plate_reader = PlateReader()
        except FileNotFoundError as e:
            print(f"[Uyari] Plaka okuma devre disi birakiliyor: {e}")
            self.plate_reader = None

        try:
            self.driver_analyzer = DriverAnalyzer()
        except FileNotFoundError as e:
            print(f"[Uyari] Surucu analizi devre disi birakiliyor: {e}")
            self.driver_analyzer = None

        self.executor = concurrent.futures.ThreadPoolExecutor(max_workers=3)

        print("[Info] Tum Modeller Yuklendi.")

    # -----------------------------------------------------------------------
    def _finalize_vehicle(self, track_id, data, video_base_name, save_images=False):
        """
        Takip edilen bir araci sonuclandirip sozluge donusturur.
        MIN_VEHICLE_FRAME_COUNT'tan az gorulmus araclar atilanir.
        """
        if data["frame_count"] < MIN_VEHICLE_FRAME_COUNT:
            return None

        # On cam croplarini diske kaydet (Yalnizca save_images=True ise)
        if save_images and "windshield_snapshots" in data:
            real_snaps = [s for s in data["windshield_snapshots"] if s.get("on_cam_gercek", False)]
            if real_snaps:
                data["windshield_snapshots"] = real_snaps

            for snap in data["windshield_snapshots"]:
                ws_img = snap["image"]
                zaman  = snap["zaman_saniye"]
                crop_filename = f"{video_base_name}_vehicle_{track_id}_sec_{zaman:.1f}_windshield.jpg"
                saved_path = save_crop(ws_img, CROPS_OUTPUT_DIR, crop_filename)
                print(f"[Windshield] Kaydedildi → {saved_path} (zaman: {zaman:.1f}s, conf: {snap['conf']:.2f})")


        # Agirlikli oy ile tip ve renk belirle
        if data["types"]:
            type_counts = Counter(data["types"])
            most_type = type_counts.most_common(1)[0][0]
            # Binek otomobil filtresi: Eğer binek sınıfları (sedan/suv/hatchback) da tahmin edildiyse, yakın çekim tampon hatasından dolayı gelen 'kamyon' etiketini ez
            if most_type in ["kamyon", "otobus"]:
                non_heavy = [t for t in data["types"] if t not in ["kamyon", "otobus"]]
                if non_heavy:
                    most_type = Counter(non_heavy).most_common(1)[0][0]

            v_type     = most_type
            avg_type_c = np.mean([c for t, c in zip(data["types"], data["type_confs"]) if t == v_type])
        else:
            v_type, avg_type_c = "sedan", 0.0

        if data["colors"]:
            color_scores = {}
            for col, c in zip(data["colors"], data["color_confs"]):
                color_scores[col] = color_scores.get(col, 0.0) + c
            v_color     = max(color_scores, key=color_scores.get)
            avg_color_c = np.mean([c for col, c in zip(data["colors"], data["color_confs"]) if col == v_color])
        else:
            v_color, avg_color_c = "beyaz", 0.0

        if data["types"] or data["colors"]:
            final_conf = (avg_type_c + avg_color_c) / (bool(data["types"]) + bool(data["colors"]))
        else:
            final_conf = 0.0

        # Plaka: Araç yakınlığı ve görsel netliğine (max_score) göre en güvenilir plakayı seç
        candidates = data.get("plaka_candidates", [])
        if candidates:
            scored_candidates = {}
            for item in candidates:
                p_text = item[0]
                p_conf = item[1]
                v_width = item[2] if len(item) > 2 else 0.5

                # 7-8 karakterli standart TR plakalarına öncelik ver
                len_score = 1.6 if 7 <= len(p_text) <= 8 else 0.8
                # Yakınlık ağırlığı: Aracın kameraya en yakın olduğu karedeki okumaya (v_width) yüksek katsayı
                score = p_conf * len_score * (1.0 + (v_width * 3.0))

                if p_text not in scored_candidates:
                    scored_candidates[p_text] = {"count": 0, "max_score": 0.0, "confs": []}
                scored_candidates[p_text]["count"] += 1
                scored_candidates[p_text]["max_score"] = max(scored_candidates[p_text]["max_score"], score)
                scored_candidates[p_text]["confs"].append(p_conf)

            # Frekans ağırlıklı seçim: (Okunma sayısı) x (En yüksek netlik skoru)
            for p_text in scored_candidates:
                scored_candidates[p_text]["final_score"] = scored_candidates[p_text]["count"] * scored_candidates[p_text]["max_score"]

            best_plaka = max(scored_candidates, key=lambda p: scored_candidates[p]["final_score"])
            best_plaka_conf = float(np.mean(scored_candidates[best_plaka]["confs"]))
        else:
            best_plaka = data.get("best_plaka", "")
            best_plaka_conf = data.get("best_plaka_conf", 0.0)

        return {
            "track_id":         track_id,
            "tip":              v_type,
            "renk":             v_color,
            "plaka":            best_plaka,
            "plaka_conf":       float(round(best_plaka_conf, 4)),
            "confidence_score": float(round(final_conf, 4)),
            "frame_count":      data["frame_count"],
            "windshield_snapshots": data.get("windshield_snapshots", []),
            "trajectory":       data.get("trajectory", []),
        }

    # -----------------------------------------------------------------------
    def process_video(self, video_path, show=False, save_images=False):
        """
        Ana isleme dongusu. video_path videosunu kare kare isler ve
        yaris formatinda JSON sozlugunu dondurur.
        """
        if not os.path.exists(video_path):
            raise FileNotFoundError(f"Video dosyasi bulunamadi: {video_path}")

        cap = AsyncVideoReader(video_path).start()
        if not cap.isOpened():
            raise IOError(f"Video acilamiyor: {video_path}")

        total_frames  = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        fps           = cap.get(cv2.CAP_PROP_FPS)
        frame_width   = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        frame_height  = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        video_base    = os.path.splitext(os.path.basename(video_path))[0]

        vehicle_database  = {}   # aktif track'ler
        stale_registry    = {}   # kisa sure once kaybolan track'ler (ID kurtarma icin)
        completed_vehicles = []  # sonuclandirilan araclar

        scale          = min(1280 / frame_width, 720 / frame_height) if (frame_width > 1280 or frame_height > 720) else 1.0
        stale_threshold = int(fps) if fps > 0 else 30
        track_merge_window_frames = max(1, int(round(TRACK_MERGE_WINDOW_SECONDS * fps))) if fps > 0 else 30
        frame_idx       = 0

        while cap.isOpened():
            ret, frame = cap.read()
            if not ret:
                break

            frame_idx += 1

            if frame_idx % 30 == 0 or frame_idx == 1:
                print(f"[Processing] Frame {frame_idx}/{total_frames}...")
            
            # 20 FPS Optimizasyonu: Orijinal 30 FPS ise her 3 kareden 1'ini atla
            # Zaman damgalari (zaman_saniye) korunur, sadece o karede islem yapilmaz.
            if frame_idx % 3 == 0:
                continue

            zaman_saniye = frame_idx / fps if fps > 0 else 0.0

            # ===== ADIM 1: ARAC TESPITI + TAKIP =====
            results = self.vehicle_detector.track(
                frame, persist=True, conf=VEHICLE_CONF_THRESHOLD,
                agnostic_nms=True, tracker="botsort.yaml", verbose=False
            )
            boxes = results[0].boxes

            if boxes is not None and len(boxes) > 0 and boxes.id is not None:
                track_ids = boxes.id.int().cpu().tolist()
                xyxys     = boxes.xyxy.cpu().numpy().tolist()
                cls_ids   = boxes.cls.int().cpu().tolist()
                confs     = boxes.conf.cpu().numpy().tolist()

                for track_id, xyxy, cls_id, t_conf in zip(track_ids, xyxys, cls_ids, confs):

                    # Yeni track: stale_registry ile IoU birlesimi dene
                    if track_id not in vehicle_database:
                        merged = False

                        for other_id, other_data in list(vehicle_database.items()):
                            if other_id == track_id or other_data["last_seen_frame"] == frame_idx:
                                continue
                            iou = compute_iou(xyxy, other_data["last_bbox"])
                            if iou >= TRACK_MERGE_IOU_THRESHOLD:
                                vehicle_database[track_id] = dict(other_data)
                                vehicle_database[track_id]["last_seen_frame"] = frame_idx
                                del vehicle_database[other_id]
                                merged = True
                                print(f"[Merge-Aktif] Track {other_id} → {track_id} birlesti (IoU={iou:.2f})")
                                break

                        if not merged:
                            for stale_id, stale_info in list(stale_registry.items()):
                                iou = compute_iou(xyxy, stale_info["last_bbox"])
                                if iou >= TRACK_MERGE_IOU_THRESHOLD:
                                    vehicle_database[track_id] = dict(stale_info["data"])
                                    vehicle_database[track_id]["last_seen_frame"] = frame_idx
                                    del stale_registry[stale_id]
                                    merged = True
                                    print(f"[Merge] Track {stale_id} → {track_id} birlesti (IoU={iou:.2f})")
                                    break

                        if not merged:
                            vehicle_database[track_id] = {
                                "types":          [],
                                "type_confs":     [],
                                "colors":         [],
                                "color_confs":    [],
                                "windshield_snapshots": [],
                                "last_snapshot_time":  -999.0,
                                "best_plaka":      "",
                                "best_plaka_conf": 0.0,
                                "plaka_candidates": [],
                                "frame_count":    0,
                                "last_seen_frame": frame_idx,
                                "last_bbox":      xyxy,
                                "trajectory":     [],
                            }

                    db = vehicle_database[track_id]
                    db["frame_count"]     += 1
                    db["last_seen_frame"]  = frame_idx
                    db["last_bbox"]        = xyxy

                    vx1, vy1, vx2, vy2     = xyxy
                    vehicle_crop            = crop_bbox(frame, xyxy)
                    vehicle_width_ratio     = (vx2 - vx1) / frame_width

                    db["trajectory"].append((
                        frame_idx, zaman_saniye,
                        (vx1 + vx2) / 2.0, (vy1 + vy2) / 2.0,
                        vx2 - vx1,
                    ))

                    if vehicle_crop is not None and vehicle_crop.size > 0:
                        in_range = MIN_VEHICLE_WIDTH_RATIO <= vehicle_width_ratio < MAX_VEHICLE_WIDTH_RATIO

                        if in_range:
                            future_type = None
                            if len(db["types"]) < 5 or db["frame_count"] % 5 == 0:
                                future_type = True
                            
                            future_color = None
                            if len(db["colors"]) < 5 or db["frame_count"] % 5 == 0:
                                future_color = self.executor.submit(self.color_classifier.predict, vehicle_crop)

                            future_plate = None
                            if self.plate_reader is not None:
                                has_high_conf = db.get("best_plaka_conf", 0.0) >= 0.75
                                should_read = False
                                if len(db.get("plaka_candidates", [])) < 3:
                                    should_read = True
                                elif has_high_conf:
                                    should_read = (db["frame_count"] % 8 == 0)
                                else:
                                    should_read = (db["frame_count"] % 3 == 0)
                                if should_read:
                                    future_plate = self.executor.submit(self.plate_reader.read, vehicle_crop)

                            future_windshield = None
                            if zaman_saniye - db["last_snapshot_time"] >= SNAPSHOT_INTERVAL_SECONDS:
                                future_windshield = self.executor.submit(self.windshield_detector.detect, vehicle_crop)

                            # Wait for futures and assign results
                            if future_type:
                                v_type = self.vehicle_detector.names.get(cls_id, "sedan")
                                if t_conf >= TYPE_CONF_THRESHOLD:
                                    db["types"].append(v_type)
                                    db["type_confs"].append(t_conf)

                            if future_color:
                                v_color, c_conf = future_color.result()
                                if c_conf >= COLOR_CONF_THRESHOLD:
                                    db["colors"].append(v_color)
                                    db["color_confs"].append(c_conf)

                            if future_plate:
                                plaka_text, plaka_conf = future_plate.result()
                                if plaka_text:
                                    db["plaka_candidates"].append((plaka_text, plaka_conf, vehicle_width_ratio))
                                    if plaka_conf > db["best_plaka_conf"]:
                                        db["best_plaka"]      = plaka_text
                                        db["best_plaka_conf"] = plaka_conf

                            if future_windshield is not None:
                                ws_crop = None
                                w_conf_val = 0.50
                                on_cam_gercek = False

                                windshield_detections = future_windshield.result()
                                if windshield_detections:
                                    w_bbox, w_conf = windshield_detections[0]
                                    w_w   = w_bbox[2] - w_bbox[0]
                                    w_h   = w_bbox[3] - w_bbox[1]
                                    w_cy  = (w_bbox[1] + w_bbox[3]) / 2
                                    ch    = vehicle_crop.shape[0]
                                    cw    = vehicle_crop.shape[1]
                                    aspect_ok   = w_w > w_h
                                    position_ok = w_cy < ch * WINDSHIELD_Y_MAX_RATIO
                                    area_ok     = (w_w * w_h) / (cw * ch) < WINDSHIELD_AREA_MAX_RATIO

                                    if aspect_ok and position_ok and area_ok and w_conf > WINDSHIELD_CONF_THRESHOLD:
                                        ws_crop = crop_bbox(vehicle_crop, w_bbox)
                                        w_conf_val = w_conf
                                        on_cam_gercek = True

                                if ws_crop is None or ws_crop.size == 0:
                                    ch, cw = vehicle_crop.shape[:2]
                                    if ch >= 30 and cw >= 30:
                                        wy1, wy2 = int(ch * 0.08), int(ch * 0.55)
                                        wx1, wx2 = int(cw * 0.12), int(cw * 0.88)
                                        ws_crop = vehicle_crop[wy1:wy2, wx1:wx2]

                                if ws_crop is not None and ws_crop.size > 0:
                                    db["windshield_snapshots"].append({
                                        "zaman_saniye":  zaman_saniye,
                                        "image":         ws_crop,
                                        "conf":          w_conf_val,
                                        "on_cam_gercek": on_cam_gercek,
                                        "arac_en_boy":   (vx2 - vx1) / max(vy2 - vy1, 1.0),
                                        "arac_merkez_x": (vx1 + vx2) / 2.0,
                                    })
                                    db["last_snapshot_time"] = zaman_saniye

                        # ===== GORSELLESTIRME (Show veya Save Images aktifse) =====
                        if show or save_images:
                            vx1_i, vy1_i, vx2_i, vy2_i = map(int, [vx1, vy1, vx2, vy2])
                            run_types  = db["types"]
                            run_colors = db["colors"]
                            r_type  = Counter(run_types).most_common(1)[0][0]  if run_types  else "?"
                            r_color = Counter(run_colors).most_common(1)[0][0] if run_colors else "?"
                            r_plaka = db["best_plaka"] or "?"
                            label   = f"[{track_id}] {r_type.upper()} | {r_color.upper()} | {r_plaka}"
                            cv2.rectangle(frame, (vx1_i, vy1_i), (vx2_i, vy2_i), (0, 255, 0), 2)
                            cv2.putText(frame, label, (vx1_i, vy1_i - 10),
                                        cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 255, 0), 2)

            # ===== STALE TRACK YONETIMI =====
            stale_tracks = [tid for tid, d in vehicle_database.items()
                            if frame_idx - d["last_seen_frame"] > stale_threshold]
            for tid in stale_tracks:
                data = vehicle_database.pop(tid)
                stale_registry[tid] = {
                    "last_bbox":  data["last_bbox"],
                    "last_frame": data["last_seen_frame"],
                    "data":       data,
                }

            expired_stale = [sid for sid, info in stale_registry.items()
                             if frame_idx - info["last_frame"] > track_merge_window_frames]
            for sid in expired_stale:
                stale_info   = stale_registry.pop(sid)
                vehicle_info = self._finalize_vehicle(sid, stale_info["data"], video_base, save_images=save_images)
                if vehicle_info:
                    completed_vehicles.append(vehicle_info)

            # ===== CANLI PENCERE =====
            if show:
                try:
                    fs = cv2.resize(frame, (int(frame_width * scale), int(frame_height * scale))) if scale != 1.0 else frame
                    cv2.imshow("Entegre Analiz (Kapatmak icin 'q')", fs)
                    if cv2.waitKey(1) & 0xFF == ord("q"):
                        print("[Info] Kullanici tarafindan kapatildi.")
                        break
                except Exception as e:
                    print(f"[Uyari] Canli pencere gosterilemedi: {e}")

        cap.release()

        if show:
            cv2.destroyAllWindows()

        # Son kalan track'leri sonuclandir
        for tid, data in vehicle_database.items():
            vi = self._finalize_vehicle(tid, data, video_base, save_images=save_images)
            if vi:
                completed_vehicles.append(vi)
        for sid, sinfo in stale_registry.items():
            vi = self._finalize_vehicle(sid, sinfo["data"], video_base, save_images=save_images)
            if vi:
                completed_vehicles.append(vi)

        # ===== ADIM 5-8: SURUCU ANALIZI (en uzun surede gorulen arac) =====
        all_vehicles  = []
        primary_vehicle = {}
        max_frames    = -1
        vehicle_tespitler_map = {}   # track_id_str → o araca ait tespitler

        for v in completed_vehicles:
            v_dict = dict(v)
            f_count    = v_dict.pop("frame_count", 0)
            snapshots  = v_dict.pop("windshield_snapshots", [])
            trajectory = v_dict.pop("trajectory", [])

            v_dict["kare_analizleri"] = []
            track_id_str = str(v_dict.get("track_id", "0"))
            this_vehicle_tespitler = []

            # ===== SLALOM: govde trajektorisinden kural tabanli tespit =====
            this_vehicle_tespitler.extend(detect_slalom(trajectory, fps))

            if f_count > max_frames:
                max_frames      = f_count
                primary_vehicle = dict(v_dict)

            # ===== ADIMLAR 5-8: SURUCU ANALIZI (Her snapshot icin) =====
            if self.driver_analyzer is not None:
                # Surucu tarafi, goruntudeki kisilerin yerine gore degil ARAC
                # geometrisine gore belirlenir; boylece ayni kisi karelere gore
                # sofor/on_koltuk arasinda gidip gelmez
                sofor_taraflari = self.driver_analyzer.sofor_taraflarini_belirle(snapshots)
                # ZAMANSAL OY BİRLİĞİ (Temporal Voting): Tüm snapshot karelerinden ortanca sürücü konumunu hesapla
                sofor_ref_norm_cx = self.driver_analyzer.hesapla_arac_sofor_referansi(snapshots, sofor_taraflari)

                if snapshots:
                    ozet = "/".join(sorted(set(sofor_taraflari)))
                    ref_str = f" | Zamansal Sürücü Referansı: %{int(sofor_ref_norm_cx * 100)}" if sofor_ref_norm_cx is not None else ""
                    print(f"[DriverAnalyzer] Track {track_id_str} | Surucu tarafi: {ozet}{ref_str}")

                for snap_idx, snap in enumerate(snapshots):
                    ws_image = snap["image"]
                    zaman    = snap["zaman_saniye"]

                    print(f"[DriverAnalyzer] Track {track_id_str} | Zaman: {zaman:.1f}s | Analiz baslatiliyor...")
                    annotated_path = os.path.join(
                        CROPS_OUTPUT_DIR,
                        f"{video_base}_vehicle_{track_id_str}_sec_{zaman:.1f}_analysis.jpg"
                    ) if save_images else None

                    tespitler = self.driver_analyzer.analyze(
                        ws_image,
                        zaman_saniye=zaman,
                        save_path=annotated_path,
                        sofor_tarafi=sofor_taraflari[snap_idx],
                        on_cam_gercek=snap.get("on_cam_gercek", False),
                        sofor_ref_norm_cx=sofor_ref_norm_cx
                    )

                    v_dict["kare_analizleri"].append({
                        "zaman_saniye": zaman,
                        "tespitler": tespitler
                    })

                    this_vehicle_tespitler.extend(tespitler)

            # Arac (track_id) bazinda tekillestirme:
            # Ayni arac icin ayni (kategori, etiket) tespiti ilk goruldugu saniyede bir kez eklenir, tekrar yazilmaz.
            dedup_vehicle_tespitler = []
            seen_events = set()
            this_vehicle_tespitler.sort(key=lambda x: x.get("zaman_saniye", 0.0))
            for t in this_vehicle_tespitler:
                event_key = (t.get("kategori"), t.get("etiket"))
                if event_key not in seen_events:
                    seen_events.add(event_key)
                    dedup_vehicle_tespitler.append(t)

            vehicle_tespitler_map[track_id_str] = dedup_vehicle_tespitler
            all_vehicles.append(v_dict)

        if not all_vehicles:
            print("[Uyari] Videoda hic arac tespit edilemedi.")
            primary_vehicle = {"tip": "sedan", "renk": "beyaz", "plaka": "", "confidence_score": 0.0}

        # Global tespitler: tum araclardaki tespitlerin birlesimi
        all_tespitler = []
        for track_id, t_list in vehicle_tespitler_map.items():
            all_tespitler.extend(t_list)
        
        # Zaman sirasina (saniye) gore diz
        all_tespitler.sort(key=lambda x: x.get("zaman_saniye", 0.0))

        return format_output_json(video_path, primary_vehicle, all_vehicles, all_tespitler)
