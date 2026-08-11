# ============================================================
# Teknofest - Entegre Arac ve Surucu Analiz Sistemi
# FTR Gereksinimleri:
#   Base Image : nvidia/cuda:12.1.0-base-ubuntu22.04
#   GPU        : NVIDIA Tesla T4
#   Input      : /app/data/input/video.mp4
#   Output     : /app/data/output/results.json
#   Models     : /app/models/
#   Max Sure   : 10 dakika
# ============================================================

FROM nvidia/cuda:12.1.0-base-ubuntu22.04

# --- Ortam degiskenleri ---
ENV DEBIAN_FRONTEND=noninteractive \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    WEIGHTS_DIR=/app/models

# --- Sistem bagimliliklari ---
RUN apt-get update && apt-get install -y --no-install-recommends \
        python3.10 \
        python3-pip \
        python3.10-dev \
        # OpenCV icin gerekli sistem kutuphaneleri
        libgl1 \
        libglib2.0-0 \
        libsm6 \
        libxext6 \
        libxrender1 \
        libgomp1 \
    && rm -rf /var/lib/apt/lists/*

# --- Calisma dizini ---
WORKDIR /app

# --- PyTorch: CUDA 12.1 uyumlu surum (ayri katman - Docker cache icin) ---
RUN pip3 install --no-cache-dir \
    torch \
    torchvision \
    --index-url https://download.pytorch.org/whl/cu121

# --- Diger Python bagimliliklari ---
COPY requirements.txt .
RUN pip3 install --no-cache-dir -r requirements.txt

# --- PaddleOCR Modellerini Onceden Indirme (FTR Internetsiz Ortam Icin) ---
RUN python3 -c "import logging; logging.getLogger('ppocr').setLevel(logging.ERROR); from paddleocr import PaddleOCR; PaddleOCR(use_angle_cls=False, lang='en', show_log=False)"

# --- Model agirlikları: /app/models/ (FTR beklentisi) ---
COPY weights/ /app/models/

# --- Uygulama kaynak kodu ---
COPY main.py       ./main.py
COPY src/          ./src/
COPY slalom/       ./slalom/

# --- Veri dizinleri (runtime'da volume ile mount edilir) ---
RUN mkdir -p /app/data/input /app/data/output

# --- FTR: docker run ile otomatik baslar, arguman verilmezse varsayilan path kullanir ---
# Varsayilan: --video /app/data/input/video.mp4 --output /app/data/output/results.json
CMD ["python3", "main.py"]
