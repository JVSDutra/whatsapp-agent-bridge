@echo off
cd /d "%~dp0"
echo ====================================================
echo      WHATSAPP AGENT BRIDGE (SERVIDOR LOCAL)
echo ====================================================
echo.

if not exist "node_modules" (
    echo [AVISO] Dependencias nao encontradas. Rode "npm install" nesta pasta primeiro.
    pause
    exit /b 1
)

echo Modo: sob demanda (nenhuma midia e baixada automaticamente).
echo Na primeira execucao, escaneie o QR Code no WhatsApp ^> Aparelhos conectados.
echo Mantenha esta janela aberta em segundo plano enquanto usar com seu agente.
echo.
node server.js
set "EXIT_CODE=%ERRORLEVEL%"
pause
exit /b %EXIT_CODE%
