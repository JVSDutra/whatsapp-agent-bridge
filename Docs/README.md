# Documentação — WhatsApp Agent Bridge

Índice da documentação técnica, de instalação, uso em agentes, MCP opcional, rotinas e segurança deste repositório.

| Documento | Conteúdo |
| :--- | :--- |
| [`ARQUITETURA.md`](ARQUITETURA.md) | Como o bridge funciona por dentro, comparativo **Skill vs. MCP vs. CLI vs. Plugins/Hooks** e capacidades técnicas |
| [`INSTALACAO_E_REGISTRO.md`](INSTALACAO_E_REGISTRO.md) | Passo a passo de instalação (Windows/Linux/macOS), pareamento por QR Code, execução em segundo plano e transcrição opcional de áudios (Whisper) |
| [`GUIA_AGENTES.md`](GUIA_AGENTES.md) | Como conectar o bridge e a skill no Antigravity, Claude Code, Codex, Cursor, OpenCode, Gemini CLI, Qwen Code e T3 Code + prompt de onboarding |
| [`MCP_OPCIONAL.md`](MCP_OPCIONAL.md) | Como ativar o servidor MCP opcional (`Software/mcp-server.js`) em Claude Desktop, Cursor, T3 Code e outros clientes MCP |
| [`ROTINAS.md`](ROTINAS.md) | Rotinas prontas de alto impacto: briefing diário (lidas + não lidas + deixadas passar), copiloto paralelo e integração com Agenda/Drive/Tarefas |
| [`SEGURANCA_E_LIMITACOES.md`](SEGURANCA_E_LIMITACOES.md) | Controles do servidor (`127.0.0.1`, Bearer token, `ENFORCE_ALLOWLIST`, `SAFE_SEND_MODE`), defesa contra prompt injection e termos de uso |
