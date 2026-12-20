#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "===================================================="
echo "     WHATSAPP AGENT BRIDGE (SERVIDOR LOCAL)"
echo "===================================================="
echo

if [ ! -d "node_modules" ]; then
    echo "[AVISO] Dependências não encontradas. Rode 'npm install' em $SCRIPT_DIR primeiro."
    exit 1
fi

echo "Modo: sob demanda (nenhuma mídia é baixada automaticamente)."
echo "Na primeira execução, escaneie o QR Code em WhatsApp > Aparelhos conectados."
echo "Pressione Ctrl+C para encerrar com segurança."
echo

exec node server.js
