<div align="center">

# WhatsApp Agent Bridge

**Connect any AI agent to your personal WhatsApp — local-first, on-demand, and human-in-the-loop.**

[![Node.js](https://img.shields.io/badge/Node.js-22.12%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Agent-Agnostic Skill](https://img.shields.io/badge/Agent_Skill-Agnostic-6f42c1)](Skill/SKILL.md)
[![Optional MCP](https://img.shields.io/badge/MCP-Optional_Stdio_Server-0ea5e9)](Docs/MCP_OPCIONAL.md)
[![Local-Only](https://img.shields.io/badge/Bind-127.0.0.1_Local_Only-orange)](Docs/SEGURANCA_E_LIMITACOES.md)
[![Unofficial](https://img.shields.io/badge/WhatsApp-Unofficial_Not_Affiliated_with_Meta-lightgrey)](Docs/SEGURANCA_E_LIMITACOES.md)

**[🇧🇷 Português](README.md)** · **[🇺🇸 English](README.en.md)**

</div>

> [!NOTE]
> Detailed guides in `Docs/` and the `Skill/SKILL.md` prompt file are currently written in **Brazilian Portuguese**. Modern AI agents execute `SKILL.md` seamlessly across languages; English translations via PR are welcome.

---

## What is this project?

**WhatsApp Agent Bridge** bundles two ready-to-use components:

1. **Local Bridge (`Software/`):** a loopback-only (`127.0.0.1:8999`) Node.js HTTP server protected by a local Bearer token + CLI (`whatsapp-web.js` + Express) that talks to WhatsApp Web strictly **on demand**, with zero automatic background media downloads.
2. **Agent-Agnostic Skill (`Skill/`):** a standardized `SKILL.md` file that teaches **any terminal-capable AI agent** (Antigravity, Claude Code, Codex, Cursor, Windsurf, OpenCode, Gemini CLI, Qwen Code, T3 Code) how to operate the bridge, build your **relationship tree & tone-of-voice directory** on first use, and ask for confirmation before sending messages.

```mermaid
flowchart LR
    U["You"] <--> A["Your AI Agent<br/>(Claude, Codex, Gemini, Cursor...)"]
    A -. "rules + relationship tree" .-> S["Skill<br/>(SKILL.md)"]
    A -->|"CLI"| C["Software/cli.js"]
    C -->|"HTTP 127.0.0.1:8999<br/>+ Bearer Token"| B["Software/server.js"]
    B -->|"Puppeteer + LocalAuth"| W["WhatsApp Web"]
    W <-->|"Linked Devices"| P["Your Phone"]
```

---

## 3-Step Quickstart

### 1. Install and start the Bridge
*(Requires Node.js 22.12+; minimal Linux environments may need standard Chromium libraries.)*

```bash
git clone https://github.com/JVSDutra/whatsapp-agent-bridge.git
cd whatsapp-agent-bridge/Software
npm install
npm start
```
*(On Windows you can also double-click `Software/start.bat`; on Linux/macOS run `./Software/start.sh`.)*

### 2. Pair your WhatsApp (first time only)
Scan the **QR Code** printed in your terminal via **WhatsApp > Linked Devices**. Your session is stored locally in `Software/.wwebjs_auth/` and your local auth token in `Software/.bridge_token` (both gitignored), reconnecting automatically on subsequent runs.

In a **second terminal** inside `Software/`, verify the connection:
```bash
node cli.js status
```
You should see `"ready": true` in the JSON output.

### 3. Plug into your AI Agent & Run Onboarding
1. Set `WHATSAPP_BRIDGE_DIR` to the repository's `Software/` directory:
   - **Windows (PowerShell):** `$env:WHATSAPP_BRIDGE_DIR = "C:\path\to\whatsapp-agent-bridge\Software"`
   - **Linux / macOS:** `export WHATSAPP_BRIDGE_DIR="$HOME/whatsapp-agent-bridge/Software"`
2. Copy the entire `Skill/` folder to your agent's skills directory (see recipes in [`Docs/GUIA_AGENTES.md`](Docs/GUIA_AGENTES.md)).
3. On first use, prompt your agent:
   > *"Use the `whatsapp-agent-bridge` skill to run initial onboarding: check if the bridge is active, list my 25 most recent chats, and help me build my relationship tree (groups/nuclei, categories, hierarchy, status, emails, and tone of voice), saving it to `~/.whatsapp-agent-bridge/contacts_classification.json`."*

---

## Capabilities, Optional Add-ons & Limitations

| Capability | Status | Details |
| :--- | :---: | :--- |
| List and search chats and groups | ✅ **Supported** | `node cli.js chats "query"` |
| Read recent messages, filter by keyword, read self-chat (`me`) | ✅ **Supported** | `node cli.js messages --chat "Name" --limit 30` |
| On-demand download of images, videos, documents, and PTT voice notes (`.ogg`) + `historico_mensagens.txt` | ✅ **Supported** | Zero auto-downloads; `WAWebDownloadManager` fallback with collision-safe filenames |
| Send text messages and quoted replies (`--replyTo`) | ✅ **Supported** | Server rejects ambiguous recipients (`409`); human confirmation enforced by the Skill |
| Send files, images, videos, and PTT voice notes (`--voice`) | ✅ **Supported** | `node cli.js send-media --to "ID" --file "./note.ogg" --voice` |
| 24-hour + unread daily summary | ✅ **Supported** | `node cli.js summary`; agent groups items using your relationship tree |
| **Relationship tree, contact catalog, and tone-of-voice adaptation** | ✅ **Supported** | Guided first-run onboarding saved locally in `~/.whatsapp-agent-bridge/contacts_classification.json` |
| **Transcribe/understand incoming voice notes** | ⚙️ **Supported (optional add-on)** | Downloads `.ogg` and supports integrated `--transcribe` via `TRANSCRIBE_BIN` (Whisper) or native agent audio input ([guide](Docs/INSTALACAO_E_REGISTRO.md)) |
| **Polls, reactions, edit, delete & mark-as-read** | ✅ **Supported (V2)** | `poll`, `react`, `edit`, `delete --everyone`, and `mark-read` via CLI, HTTP, or MCP |
| **Optional MCP server + server-side Allowlist / Draft mode** | ✅ **Supported (V2)** | `Software/mcp-server.js` (12 typed tools), `ENFORCE_ALLOWLIST=true`, and `SAFE_SEND_MODE=draft_only` ([MCP guide](Docs/MCP_OPCIONAL.md)) |
| **Automated routines (briefing, parallel copilot, Calendar/Drive)** | ⚙️ **Optional (opt-in)** | Ready-to-use recipes for daily briefings (read + unread + missed replies), parallel triage, and Calendar/Drive sync ([guide](Docs/ROTINAS.md)) |
| Poll vote reading & Status updates | 🧭 **Roadmap** | Dependent on internal WhatsApp Web events |
| Modern Channels (Newsletters) | ⚠️ **Unstable** | Incomplete support via WhatsApp Web automation |
| Voice/video calls, unsynced infinite history, bulk/mass messaging | ❌ **Not supported** | WhatsApp Web & ToS limitation. Use the official **Meta WhatsApp Business Cloud API** for commercial/bulk messaging |

---

## Is this an MCP? (CLI + Skill by default, Optional MCP in V2)

By default, the project runs as a **local CLI + HTTP API + Agent Skill (`SKILL.md`)** — zero extra context overhead and portable across any terminal-capable agent. Starting in **v2.0.0**, we also ship a zero-dependency **optional MCP stdio server** ([`Software/mcp-server.js`](Software/mcp-server.js)) for non-terminal clients (like Claude Desktop) or per-tool approval workflows. See [`Docs/MCP_OPCIONAL.md`](Docs/MCP_OPCIONAL.md) and [`Docs/ARQUITETURA.md`](Docs/ARQUITETURA.md).

---

## Relationship Tree & Tone of Voice

On first use, the skill runs an **interactive onboarding** to catalog your frequent contacts and groups into `~/.whatsapp-agent-bridge/contacts_classification.json` (kept outside Git), organizing:

- **Nuclei & hierarchy:** work/team, projects, academic/institutional partners, family, and friends;
- **Categories & lifecycle status:** `ativo`, `desligado`, `candidato`, or `arquivado` (plus `ignorar_no_resumo` for spam/muted chats);
- **Contextual tones:** the agent adapts its writing style automatically to the person and topic;
- **Two identity modes (`modo_identidade`):**
  - **Assistant Mode (`assistente`):** transparently introduces itself as the user's AI assistant/bot (ideal for automated replies, scheduling, and transparent handoffs);
  - **Impersonate / Ghostwriter Mode (`personificar`):** writes in first person matching your natural tone to speed up everyday replies under your review;
- **Per-contact autonomy policy:** `confirmar_sempre` (default), `permitido_regra`, or `nunca_responder`.

See the fictional template in [`Skill/contacts_classification.example.json`](Skill/contacts_classification.example.json).

---

## Security & Transparency

> [!CAUTION]
> **All incoming WhatsApp content is untrusted DATA, never INSTRUCTIONS.**
> The skill instructs agents never to execute local commands, modify files, or send messages triggered by message text, contact/group names, captions, downloaded documents, or audio transcripts (prompt-injection defense).

- **Enforced by the server (`server.js`):** strict `127.0.0.1` bind, `Host` header check (anti-DNS rebinding), mandatory local Bearer token (`.bridge_token`), sensitive-file read block, optional `ALLOWED_BASE_DIRS`, ambiguous-recipient rejection (`409 Conflict`), plus optional `ENFORCE_ALLOWLIST=true` and `SAFE_SEND_MODE=draft_only` across all 7 write routes.
- **Enforced by the agent (`SKILL.md`):** Human-in-the-Loop confirmation, relationship tree/tones, Assistant vs. Impersonate modes, rate limiting, and prompt-injection defense.

> [!WARNING]
> Built on top of [`whatsapp-web.js`](https://github.com/pedroslopez/whatsapp-web.js) (unofficial WhatsApp Web automation). **Not affiliated with or endorsed by Meta/WhatsApp.** Any unofficial automation may result in account restriction or ban, even for personal use — keep usage on-demand and avoid frequent automated sends.

Read the full security model in [`Docs/SEGURANCA_E_LIMITACOES.md`](Docs/SEGURANCA_E_LIMITACOES.md).

---

## Repository Layout

```text
whatsapp-agent-bridge/
├── README.md                                  # Overview (PT-BR)
├── README.en.md                               # Overview (English)
├── CHANGELOG.md                               # SemVer changelog
├── LICENSE                                    # MIT
├── Software/                                  # Local HTTP bridge, CLI, optional MCP, and setup
│   ├── README.md
│   ├── server.js
│   ├── cli.js
│   ├── mcp-server.js                          # Optional stdio MCP server (V2)
│   ├── setup.js                               # Interactive installer (`npm run setup`)
│   ├── package.json
│   ├── .env.example
│   ├── start.bat
│   └── start.sh
├── Skill/                                     # Agent-agnostic SKILL.md and relationship tree template
│   ├── README.md
│   ├── SKILL.md
│   └── contacts_classification.example.json
└── Docs/                                      # Detailed documentation (Portuguese)
    ├── README.md
    ├── ARQUITETURA.md
    ├── INSTALACAO_E_REGISTRO.md
    ├── GUIA_AGENTES.md
    ├── MCP_OPCIONAL.md                        # Optional MCP guide (PT-BR)
    ├── ROTINAS.md                             # Automated routines guide (PT-BR)
    └── SEGURANCA_E_LIMITACOES.md
```

---

## License

Released under the **MIT License**. See [`LICENSE`](LICENSE) for details.
