# Changelog

Todas as mudanças relevantes deste projeto são documentadas neste arquivo.
O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o versionamento segue [Semantic Versioning](https://semver.org/lang/pt-BR/).

## [1.0.0] - 2026-12-20

### Adicionado
- **Bridge local (`Software/`):** servidor HTTP em `127.0.0.1` (`server.js`) baseado em Express + `whatsapp-web.js` com autenticação persistente (`LocalAuth`), leitura de conversas/mensagens, download sob demanda de mídias (com fallback para `WAWebDownloadManager` e áudios PTT `.ogg`), envio de texto/respostas citadas, envio de mídias/áudios como nota de voz e resumo das últimas 24 horas.
- **CLI unificada (`Software/cli.js`):** comandos `status`, `chats`, `messages`, `download`, `send`, `send-media`, `summary` e `help`.
- **Scripts de inicialização:** `start.bat` (Windows) e `start.sh` (Linux/macOS), além de `.env.example` para configuração de porta, navegador e modo debug.
- **Skill agnóstica (`Skill/SKILL.md`):** instruções reutilizáveis no padrão Agent Skills, incluindo onboarding interativo para catalogar contatos, tons de voz e árvore de relações (`contacts_classification.example.json`), transcrição opcional de áudios (agente nativo ou Whisper) e modo autônomo opcional (opt-in com lista branca).
- **Documentação completa (`Docs/` e READMEs bilíngues):** `README.md` (PT-BR), `README.en.md` (EN), arquitetura (incluindo comparativo Skill vs. MCP vs. CLI), guia de instalação e pareamento por QR Code, guia para múltiplos agentes de IA e guia de segurança/limitações.
