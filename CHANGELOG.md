# Changelog

Todas as mudanças relevantes deste projeto são documentadas neste arquivo.
O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o versionamento segue [Semantic Versioning](https://semver.org/lang/pt-BR/).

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
