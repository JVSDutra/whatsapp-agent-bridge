# Software — WhatsApp Agent Bridge (v2.0.0)

Esta pasta contém o servidor local (`server.js`), a CLI (`cli.js`), o servidor **MCP opcional** (`mcp-server.js`), o **instalador interativo** (`setup.js`) e os scripts de inicialização (`start.bat` e `start.sh`).

## Requisitos
- **Node.js 20+** (versão com suporte ativo e `fetch` + `AbortSignal.timeout` nativos).
- **Google Chrome ou Chromium** (baixado automaticamente pelo Puppeteer ou configurado via `CHROME_EXECUTABLE_PATH`).

## Instalação rápida
```bash
cd Software
npm install
npm run setup          # opcional: cria .env, instala a Skill e imprime snippet MCP
npm start
```

No primeiro uso, escaneie o **QR Code** exibido no terminal em **WhatsApp > Aparelhos conectados**. A sessão fica salva em `.wwebjs_auth/` e o token local em `.bridge_token` (ambos ignorados pelo Git).

## Referência da CLI (`cli.js`)

| Comando | Descrição | Exemplo |
| :--- | :--- | :--- |
| `status` | Verifica estado do servidor e sessão | `node cli.js status` |
| `chats` | Lista ou pesquisa conversas e grupos | `node cli.js chats "Projeto" --limit 20` |
| `messages` | Lê as últimas mensagens, até 5000 por chamada (`me` = chat consigo mesmo) | `node cli.js messages --chat "Ana" --limit 30` |
| `download` | Baixa mídias + `historico_mensagens.txt` + transcrição opcional (`--transcribe`) | `node cli.js download --chat "Ana" --target "./downloads" --types audio --transcribe` |
| `send` | Envia texto ou resposta citada (recusa destinatário ambíguo `409`) | `node cli.js send --to "5511999999999@c.us" --text "Combinado!"` |
| `send-media` | Envia arquivo, foto, vídeo ou nota de voz PTT (`--voice`) | `node cli.js send-media --to "5511999999999@c.us" --file "./nota.ogg" --voice` |
| `poll` | Cria e envia enquete (`--multi` para múltipla escolha) | `node cli.js poll --to "ID" --question "Horário?" --options "14h,16h"` |
| `react` | Reage a uma mensagem com emoji | `node cli.js react --chat "ID" --messageId "MSG_ID" --emoji "👍"` |
| `edit` | Edita uma mensagem enviada por você | `node cli.js edit --chat "ID" --messageId "MSG_ID" --text "Corrigido"` |
| `delete` | Apaga uma mensagem (`--everyone` para apagar para todos) | `node cli.js delete --chat "ID" --messageId "MSG_ID" --everyone` |
| `mark-read` | Marca conversa como lida | `node cli.js mark-read --chat "ID"` |
| `summary` | Resumo JSON das últimas 24h e não lidas | `node cli.js summary` |

## Endpoints HTTP (`http://127.0.0.1:8999`)

Todas as rotas exigem `Host: 127.0.0.1:<PORT>` (ou `localhost:<PORT>`) e cabeçalho `Authorization: Bearer <BRIDGE_TOKEN>` (enviados automaticamente por `cli.js` e `mcp-server.js`).

| Método | Rota | Descrição |
| :--- | :--- | :--- |
| `GET` | `/status` | Estado de prontidão (`ready`), carregamento e dados básicos da sessão |
| `GET` | `/chats?search=&limit=30` | Lista e filtra chats e grupos |
| `GET` | `/messages?chat=&limit=50&search=` | Retorna mensagens recentes de um chat |
| `GET` | `/self-messages?limit=50` | Retorna mensagens do chat consigo mesmo |
| `POST` | `/download` | Baixa mídias + gera `historico_mensagens.txt` + transcrição opcional (`transcribe: true`) |
| `POST` | `/send-message` | Envia texto (respeita `ENFORCE_ALLOWLIST`, `SAFE_SEND_MODE=draft_only` e recusa `409`) |
| `POST` | `/send-media` | Envia mídia local (bloqueia arquivos sensíveis, respeita allowlist e `draft_only`) |
| `POST` | `/send-poll` | Cria e envia enquete (`question`, `options`, `allowMultipleAnswers`) |
| `POST` | `/react` | Reage a uma mensagem com emoji |
| `POST` | `/edit-message` | Edita mensagem própria |
| `POST` | `/delete-message` | Apaga mensagem (`everyone: true/false`) |
| `POST` | `/mark-read` | Marca conversa como lida |
| `GET` | `/daily-summary` | Consolida conversas ativas nas últimas 24h e não lidas |
