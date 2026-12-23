# Changelog

Todas as mudanças relevantes deste projeto são documentadas neste arquivo.
O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o versionamento segue [Semantic Versioning](https://semver.org/lang/pt-BR/).

---

## [2.1.0] - 2026-12-23 — Leitura de Histórico Antigo

### Corrigido
- **`messages --limit N` devolvia menos do que o pedido:** o WhatsApp Web carrega cerca de 50 mensagens por página e o servidor pedia só uma. Agora ele repete até atingir o limite ou o fim do histórico disponível.

### Alterado
- Teto de `/messages` (CLI e MCP) de 500 para 5000 mensagens. `/download` e o chat consigo mesmo via `/self-messages` continuam em 500.

> Em versões anteriores, repita a mesma chamada: cada uma carrega mais uma página, até o teto de 500.

---

## [2.0.1] - 2026-12-20 — Correções de Produção Pós-Teste Real

### Corrigido
- **Detecção confiável de grupos (`isGroup`):** `obterChatsSafe()` agora considera também o sufixo `@g.us` do WID, corrigindo casos em que o WhatsApp Web retorna `c.isGroup` indefinido.
- **Resumo/leitura sem miniaturas base64:** mensagens de mídia sem legenda (`image`, `video`, `sticker` etc.) agora exibem `[Mídia: <tipo>]` em vez do JPEG/WebP base64 cru de `m.body`, reduzindo drasticamente o tamanho do JSON em `/messages` e `/daily-summary`.
- **Compatibilidade de `ENFORCE_ALLOWLIST`:** `checkSendPolicy()` agora lê UTF-8 com ou sem BOM e aceita tanto o esquema objeto (`{ contatos: { Nome: {...} } }`) quanto arrays legados (`[ { name/nome, id/chat_id, ... } ]`), mantendo prioridade absoluta para `chat_id`/`id` exato e bloqueio em ambiguidade ou `nunca_responder`.

---

## [2.0.0] - 2026-12-20 — MCP Opcional, Novas Ações, Allowlist no Servidor e Rotinas

### Adicionado
- **Servidor MCP opcional (`Software/mcp-server.js`):** protocolo JSON-RPC 2.0 sobre `stdio` em Node.js puro (zero dependências extras) expondo 12 ferramentas tipadas para clientes MCP (Claude Desktop, Cursor, T3 Code etc.), mantendo CLI + Skill como modo principal leve.
- **Instalador interativo (`Software/setup.js`):** cria `.env`, instala a pasta `Skill/` no diretório do agente escolhido e imprime o snippet JSON do MCP pronto.
- **Novas ações do WhatsApp (`server.js`, `cli.js` e `mcp-server.js`):** criação/envio de enquetes (`poll`), reações com emoji (`react`), edição de mensagens próprias (`edit`), exclusão (`delete --everyone`) e marcação como lida (`mark-read`).
- **Controles de envio no servidor (`server.js`):**
  - `ENFORCE_ALLOWLIST=true` + `CONTACTS_FILE`: bloqueio técnico (`HTTP 403`) no servidor para contatos não cadastrados ou marcados com `autonomia: "nunca_responder"`.
  - `SAFE_SEND_MODE=draft_only`: modo simulação (`dryRun: true`) para testar rotinas sem disparar mensagens reais.
- **Transcrição integrada opcional (`download --transcribe`):** executa `TRANSCRIBE_BIN` / `TRANSCRIBE_ARGS` sem shell (`execFile`) para áudios `.ogg` baixados e devolve o texto no JSON.
- **Guia de Rotinas Inteligentes (`Docs/ROTINAS.md`) e Guia MCP (`Docs/MCP_OPCIONAL.md`):** receitas prontas para briefing diário (lidas + não lidas + "deixadas passar"), copiloto paralelo (Modo Assistente vs. Modo Personificar) e integração automática com Google Calendar, Google Drive e tarefas.

---

## [1.0.0] - 2026-12-20 — Lançamento Público

Primeira versão pública higienizada, endurecida e pronta para uso com qualquer agente de IA.

### Adicionado
- **Segurança local no servidor (`Software/server.js`):**
  - Bind exclusivo em `127.0.0.1` + checagem do header `Host` (proteção contra DNS rebinding).
  - Autenticação obrigatória por Bearer token local (`.bridge_token` gerado automaticamente ou `BRIDGE_TOKEN` via `.env`).
  - Restrição opcional de diretórios (`ALLOWED_BASE_DIRS`), bloqueio de leitura de arquivos sensíveis no `/send-media`, proteção contra symlinks, sanitização de nomes reservados do Windows e nomes únicos sem sobrescrita.
  - Recusa de destinatário ambíguo (HTTP `409 Conflict` com lista de candidatos) em `/send-message` e `/send-media`.
- **CLI unificada (`Software/cli.js`):** comandos `status`, `chats`, `messages`, `download`, `send`, `send-media`, `summary` e `help`, com timeout de 60s, suporte a `--chave=valor` e leitura automática do token local.
- **Portabilidade:** scripts `start.bat` (Windows) e `start.sh` (Linux/macOS, com permissão executável), `.gitattributes` (LF/CRLF) e `.env.example` sem caminhos fixos de máquina.
- **Skill agnóstica (`Skill/SKILL.md`):** onboarding guiado no 1º uso para construir a árvore de relações e tons de voz (`contacts_classification.example.json`), comandos para PowerShell e Bash, transcrição opcional de áudios (agente nativo ou Whisper), defesa contra *prompt injection* e modo autônomo opcional (opt-in).
- **Documentação bilíngue:** `README.md` (PT-BR), `README.en.md` (EN) e guias técnicos em `Docs/`.

---

## Histórico Pré-v1.0.0 (Evolução Interna)

Antes da publicação aberta, o projeto evoluiu em uso diário contínuo passando por duas fases principais:

### [0.2.0] - 2026-11 — Ciclo de Vida em Segundo Plano e Fallback de Áudios PTT
- **Fim da dependência de janela CMD aberta:** após o primeiro pareamento (`.wwebjs_auth/`), o agente passou a verificar `/status`, subir o `server.js` automaticamente em segundo plano (sem janela visível), executar as operações com rapidez e encerrar o processo ao terminar quando desejado — eliminando travamentos e falhas de detecção entre "aberto" e "fechado".
- **Fallback resiliente para mídias e áudios PTT (`.ogg`):** integração do `WAWebDownloadManager` via Puppeteer para recuperar áudios de voz e mídias recentes quando o `downloadMedia()` padrão falhava.
- **Envio de mídias e notas de voz (`send-media --voice`)** e **resumo das últimas 24h (`summary`)**.
- **Catálogo de contatos e tons contextuais** em JSON local.

### [0.1.0] - 2026-10 — Protótipo Inicial Local
- Primeira ponte local em Node.js (`whatsapp-web.js` + Express + `iniciar.bat`) operando sob demanda.
- **Problemas conhecidos nesta fase (resolvidos nas versões seguintes):** dependia de manter a janela do CMD aberta manualmente; dificuldade para o agente detectar se a ponte já estava conectada ou parada; falhas ocasionais para abrir automaticamente e baixar áudios PTT recentes.
