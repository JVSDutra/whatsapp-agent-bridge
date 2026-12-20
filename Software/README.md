# Software — WhatsApp Agent Bridge

Esta pasta contém o servidor local (`server.js`), a interface de linha de comando (`cli.js`) e os scripts de inicialização (`start.bat` e `start.sh`).

## Requisitos
- **Node.js 20+** (versão com suporte ativo e `fetch` + `AbortSignal.timeout` nativos).
- **Google Chrome ou Chromium** (o Puppeteer baixa automaticamente o Chromium durante `npm install`, ou você pode apontar para um Chrome local via `CHROME_EXECUTABLE_PATH` no `.env`).

## Instalação rápida
```bash
cd Software
npm install
cp .env.example .env   # opcional: personalize PORT, ALLOWED_BASE_DIRS ou CHROME_EXECUTABLE_PATH
npm start
```

No primeiro uso, escaneie o **QR Code** exibido no terminal em **WhatsApp > Aparelhos conectados**. A sessão fica salva em `.wwebjs_auth/` e o token local em `.bridge_token` (ambos ignorados pelo Git).

## Referência da CLI (`cli.js`)

| Comando | Descrição | Exemplo |
| :--- | :--- | :--- |
| `status` | Verifica estado do servidor e sessão | `node cli.js status` |
| `chats` | Lista ou pesquisa conversas e grupos | `node cli.js chats "Projeto" --limit 20` |
| `messages` | Lê as últimas mensagens de um chat (`me` = chat consigo mesmo) | `node cli.js messages --chat "Ana" --limit 30` |
| `download` | Baixa mídias sob demanda + `historico_mensagens.txt` | `node cli.js download --chat "Ana" --target "./downloads" --types audio,image --limit 20` |
| `send` | Envia mensagem de texto ou resposta citada (recusa destinatário ambíguo) | `node cli.js send --to "5511999999999@c.us" --text "Combinado!"` |
| `send-media` | Envia arquivo, foto, vídeo ou áudio PTT (`--voice`) | `node cli.js send-media --to "5511999999999@c.us" --file "./nota.ogg" --voice` |
| `summary` | Resumo JSON das últimas 24h e não lidas | `node cli.js summary` |

## Endpoints HTTP (`http://127.0.0.1:8999`)

Todas as rotas exigem `Host: 127.0.0.1:<PORT>` (ou `localhost:<PORT>`) e cabeçalho `Authorization: Bearer <BRIDGE_TOKEN>` (a `cli.js` envia automaticamente a partir de `.bridge_token` ou `.env`).

| Método | Rota | Descrição |
| :--- | :--- | :--- |
| `GET` | `/status` | Estado de prontidão (`ready`), carregamento e dados básicos da sessão |
| `GET` | `/chats?search=&limit=30` | Lista e filtra chats e grupos |
| `GET` | `/messages?chat=&limit=50&search=` | Retorna mensagens recentes de um chat |
| `GET` | `/self-messages?limit=50` | Retorna mensagens do chat consigo mesmo |
| `POST` | `/download` | Baixa mídias filtradas (`audio`, `image`, `video`, `document`, `all`) e gera `historico_mensagens.txt` sem sobrescrever arquivos |
| `POST` | `/send-message` | Envia texto (`{ to, text, replyTo }`); retorna `409` se `to` for ambíguo |
| `POST` | `/send-media` | Envia mídia local (`{ to, filePath, caption, asVoice }`); bloqueia leitura de arquivos sensíveis e recusa `to` ambíguo |
| `GET` | `/daily-summary` | Consolida conversas ativas nas últimas 24h e não lidas |
