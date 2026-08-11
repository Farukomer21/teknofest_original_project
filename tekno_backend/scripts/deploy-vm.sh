#!/usr/bin/env bash
# Backend'i yarisma VM'ine dagitir.
#
#   ./scripts/deploy-vm.sh          -> kodu senkronla + bagimliliklari kur
#   ./scripts/deploy-vm.sh --setup  -> ilk kurulum (SSH anahtari + Node kontrolu de yapar)
#
# Ilk calistirmada SSH sifresi bir kez sorulur; anahtar kopyalandiktan sonra
# sonraki dagitimlar sifresiz olur.

set -euo pipefail

VM_USER="u4822041"
VM_HOST="34.21.119.130"
VM_DIR="~/tekno_backend"
KEY="$HOME/.ssh/id_ed25519_teknofest"
LOCAL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

SSH="ssh -i $KEY -o StrictHostKeyChecking=accept-new ${VM_USER}@${VM_HOST}"

info() { printf "\033[1;34m▸\033[0m %s\n" "$1"; }
ok()   { printf "\033[1;32m✓\033[0m %s\n" "$1"; }
warn() { printf "\033[1;33m!\033[0m %s\n" "$1"; }

# --- 1. SSH anahtari -------------------------------------------------------
if ! $SSH -o BatchMode=yes -o ConnectTimeout=5 true 2>/dev/null; then
  info "SSH anahtari VM'e kopyalaniyor — sifre bir kez sorulacak."
  ssh-copy-id -i "${KEY}.pub" "${VM_USER}@${VM_HOST}"
fi
ok "SSH baglantisi hazir (sifresiz)"

# --- 2. On kontroller ------------------------------------------------------
info "VM ortami kontrol ediliyor"
$SSH 'bash -s' <<'REMOTE'
  printf "  node   : "; node -v 2>/dev/null || echo "KURULU DEGIL"
  printf "  npm    : "; npm -v 2>/dev/null || echo "KURULU DEGIL"
  printf "  ffmpeg : "; ffmpeg -version 2>/dev/null | head -1 | cut -d' ' -f1-3 || echo "KURULU DEGIL"
  printf "  docker : "; docker ps >/dev/null 2>&1 && echo "erisim var" || echo "ERISIM YOK (sudo usermod -aG docker \$USER gerekebilir)"
  printf "  imajlar: "; docker images --format '{{.Repository}}:{{.Tag}}' 2>/dev/null | tr '\n' ' ' || echo "-"
  echo
REMOTE

# --- 3. Kodu senkronla -----------------------------------------------------
info "Kod senkronlaniyor"
rsync -az --delete \
  --exclude node_modules \
  --exclude data \
  --exclude .git \
  --exclude tekno-front \
  --exclude .env \
  -e "ssh -i $KEY" \
  "${LOCAL_DIR}/" "${VM_USER}@${VM_HOST}:${VM_DIR}/"
ok "Kod kopyalandi"

# --- 4. .env ve bagimliliklar ---------------------------------------------
info ".env yaziliyor ve bagimliliklar kuruluyor"
scp -q -i "$KEY" "${LOCAL_DIR}/scripts/vm.env" "${VM_USER}@${VM_HOST}:${VM_DIR}/.env"
$SSH "cd ${VM_DIR} && npm install --omit=dev --silent"
ok "Hazir"

cat <<EOF

Sonraki adim — VM'de backend'i baslatin:

  ssh -i $KEY ${VM_USER}@${VM_HOST}
  cd ~/tekno_backend && npm start

Arka planda calistirmak icin:

  cd ~/tekno_backend && nohup npm start > backend.log 2>&1 &

Disaridan erisim testi (telefondan, mobil veriyle):

  http://${VM_HOST}:8080/health

EOF
