# Skill — WhatsApp Agent Bridge

Esta pasta contém a **Skill** no padrão aberto *Agent Skills* (`SKILL.md`) e o modelo da **árvore de relações e tons de voz** (`contacts_classification.example.json`).

## Arquivos
- [`SKILL.md`](SKILL.md): instruções operacionais lidas pelo seu agente de IA (verificação do bridge, onboarding de contatos, comandos CLI para PowerShell e Bash, transcrição opcional de áudios, segurança contra prompt injection e modo autônomo opt-in).
- [`contacts_classification.example.json`](contacts_classification.example.json): exemplo fictício do mapa de contatos, núcleos, hierarquia e tons contextuais.

## Como usar
1. Copie **a pasta `Skill/` inteira** para o diretório de skills do seu agente (veja receitas prontas em [`../Docs/GUIA_AGENTES.md`](../Docs/GUIA_AGENTES.md)).
2. Defina `WHATSAPP_BRIDGE_DIR` apontando para a pasta `Software/` deste repositório.
3. No primeiro uso, envie este prompt para o agente:
   > *"Use a skill `whatsapp-agent-bridge` para fazer o onboarding inicial: verifique se a ponte está ativa, liste minhas 25 conversas mais recentes e me ajude a organizar minha árvore de relações (núcleos, categorias, hierarquia, status, e-mails e tom de voz) salvando em `~/.whatsapp-agent-bridge/contacts_classification.json`."*

> **Privacidade:** salve seu `contacts_classification.json` fora de qualquer repositório Git (padrão recomendado: `~/.whatsapp-agent-bridge/contacts_classification.json`).
