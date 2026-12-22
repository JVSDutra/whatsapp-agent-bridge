# Instalação, Registro (QR Code), Segundo Plano e Extras Opcionais

Este guia cobre a instalação completa do **WhatsApp Agent Bridge** no Windows, Linux e macOS, o primeiro pareamento da sua conta, como mantê-lo rodando em segundo plano e a configuração opcional de transcrição de áudios.

---

## 1. Pré-requisitos

- **Node.js 22.12 ou superior** (`node -v`) — necessário porque `cli.js` utiliza `fetch` e `AbortSignal.timeout` nativos.
- **WhatsApp instalado no celular** com a opção **Aparelhos conectados** disponível.
- **Linux (se aplicável):** ambientes mínimos/headless podem exigir bibliotecas do Chromium (`libnss3`, `libatk1.0-0`, `libgbm1`, `libasound2` etc.).

---

## 2. Instalar o Bridge

```bash
git clone https://github.com/JVSDutra/whatsapp-agent-bridge.git
cd whatsapp-agent-bridge/Software
npm install
```

### Configuração opcional (`.env`)
Copie o arquivo de exemplo caso queira trocar a porta, restringir diretórios permitidos ou apontar para um Chrome/Chromium já instalado:

```bash
# Linux / macOS
cp .env.example .env

# Windows (PowerShell)
Copy-Item .env.example .env
```

Principais variáveis em `Software/.env`:
- `PORT=8999` — porta local (sempre em `127.0.0.1`).
- `BRIDGE_TOKEN=` — deixe vazio para gerar automaticamente `Software/.bridge_token` (lido automaticamente pela `cli.js`).
- `ALLOWED_BASE_DIRS=` — opcional; restringe os diretórios autorizados para leitura (`/send-media`) e escrita (`/download`).
- `CHROME_EXECUTABLE_PATH=` — deixe vazio para usar o Chromium baixado automaticamente pelo Puppeteer; preencha apenas se o navegador padrão falhar.
- `DEBUG=false` — ative apenas para depuração local.

---

## 3. Primeiro Registro (Pareamento por QR Code)

1. Inicie o servidor em um **terminal visível**:
   - **Windows:** dê dois cliques em `Software/start.bat` ou rode `npm start` dentro de `Software/`.
   - **Linux / macOS:** rode `./start.sh` (ou `npm start`) dentro de `Software/`.
2. Aguarde aparecer o **QR Code** no terminal.
3. No seu celular, abra **WhatsApp > Menu (⋮) ou Configurações > Aparelhos conectados > Conectar um aparelho**.
4. Escaneie o QR Code do terminal.
5. Quando a sincronização terminar, o terminal exibirá:
   ```text
   ====================================================
          WHATSAPP AGENT BRIDGE - ATIVO E PRONTO
   ====================================================
   Conectado como: Seu Nome
   Servidor local ouvindo em: http://127.0.0.1:8999
   Autenticação: Bearer token local ativo (.bridge_token ou BRIDGE_TOKEN).
   ```

> [!NOTE]
> **Sessão persistente:** após o primeiro pareamento, a sessão fica salva em `Software/.wwebjs_auth/` e o token local em `Software/.bridge_token` (ambos ignorados pelo Git). Nas próximas execuções, o bridge reconecta automaticamente sem pedir QR Code novamente.

### Validar se está funcionando
Abra **outro terminal** na pasta `Software/` e rode:

```bash
node cli.js status
```

Resposta esperada:
```json
{
  "ready": true,
  "loading": null,
  "hasQr": false,
  "info": {
    "name": "Seu Nome",
    "phone": "55XXXXXXXXXXX",
    "wid": "55XXXXXXXXXXX@c.us"
  }
}
```

---

## 4. Execução em Segundo Plano (Após o 1º Pareamento)

Depois que `Software/.wwebjs_auth/` já existir, você pode deixar o bridge rodando discretamente:

- **Windows:** mantenha `start.bat` minimizado ou crie uma tarefa no **Agendador de Tarefas do Windows** executando `node.exe` com argumento `server.js` e diretório inicial `C:\caminho\para\whatsapp-agent-bridge\Software`.
- **Linux / macOS (com `nohup`):**
  ```bash
  cd /caminho/para/whatsapp-agent-bridge/Software
  nohup node server.js > bridge.log 2>&1 &
  ```
- **Multiplataforma (com `pm2`):**
  ```bash
  npm install -g pm2
  cd whatsapp-agent-bridge/Software
  pm2 start server.js --name whatsapp-agent-bridge
  ```

> [!TIP]
> Se a sessão expirar e precisar de novo QR Code, pare o processo em segundo plano e execute `npm start` em um terminal visível para escanear novamente.

---

## 5. Transcrição de Áudios Recebidos (Extra Opcional)

O bridge já baixa áudios de voz (PTT) em formato `.ogg` (Opus) sob demanda via:
```bash
node cli.js download --chat "Nome" --target "./downloads/audios" --types audio --limit 10
```

Para **transcrever ou entender** esses áudios, escolha uma das opções abaixo:

### Opção A — Capacidade nativa do seu agente (zero software extra)
Se o seu agente/modelo aceita arquivos de áudio diretamente, basta pedir para ele baixar o `.ogg` e lê-lo diretamente.

### Opção B — Instalar um transcritor leve local (Whisper)
Se o seu agente trabalha apenas com texto, instale um transcritor local:

- **`faster-whisper` (Python, rápido em CPU/GPU, não exige `ffmpeg` externo):**
  ```bash
  pip install faster-whisper
  python -c "from faster_whisper import WhisperModel; m = WhisperModel('small'); segs, _ = m.transcribe('./downloads/audios/arquivo.ogg', language='pt'); print(' '.join(s.text for s in segs))"
  ```
- **ou `openai-whisper` (Python, CLI pronta — requer `ffmpeg` instalado no sistema):**
  ```bash
  pip install openai-whisper
  whisper "./downloads/audios/arquivo.ogg" --language pt --model small --output_format txt
  ```
- **ou `whisper.cpp`** (binário C++ ultraleve sem Python).

**Trecho pronto para colar no seu `SKILL.md` local (opcional):**
```markdown
### Transcrição Local Configurada
Sempre que baixar um áudio `.ogg` e precisar transcrevê-lo, execute:
`whisper "<CAMINHO_OGG>" --language pt --model small --output_format txt`
```

---

## 6. Solução de Problemas Comuns (Troubleshooting)

| Sintoma | Causa provável | Como resolver |
| :--- | :--- | :--- |
| `ECONNREFUSED` na CLI | O servidor `server.js` não está rodando | Inicie com `npm start`, `start.bat` ou `./start.sh` |
| `HTTP 401` (Token inválido/ausente) | `BRIDGE_TOKEN` diferente entre servidor e CLI | Deixe `BRIDGE_TOKEN` vazio em ambos para usarem `Software/.bridge_token` automaticamente |
| `HTTP 409` no `send` / `send-media` | Mais de um contato/grupo casou com `--to` | Use o `id` exato (`...@c.us` ou `...@g.us`) retornado na lista `candidates` |
| Erro ao iniciar Puppeteer / Chrome não encontrado | Chromium não baixado ou faltam libs no Linux | Preencha `CHROME_EXECUTABLE_PATH` em `Software/.env` ou instale as libs do Chromium |
| `WhatsApp ainda não está pronto` (HTTP 503) | Sessão carregando ou aguardando QR Code | Verifique `node cli.js status` e confira o terminal do servidor |
| Sessão desconectada ou travada no carregamento | Sessão encerrada no celular ou cache antigo | Pare o servidor (`Ctrl+C`), apague `Software/.wwebjs_auth/` e `Software/.wwebjs_cache/`, reinicie em terminal visível e escaneie o QR Code |
| Porta `8999` já em uso | Outra instância rodando ou serviço na mesma porta | Feche a instância anterior ou altere `PORT` em `Software/.env` |
