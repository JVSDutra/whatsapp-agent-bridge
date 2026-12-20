# Arquitetura — Como o WhatsApp Agent Bridge Funciona

## 1. Visão Geral do Fluxo

O projeto separa **transporte local** (`Software/`) de **inteligência e comportamento do agente** (`Skill/`):

```mermaid
flowchart LR
    U["Usuário"] <--> A["Agente de IA<br/>(Claude, Codex, Gemini, Cursor...)"]
    A -. "regras + árvore de relações" .-> S["Skill<br/>(SKILL.md + contacts_classification.json)"]
    A -->|"executa comandos"| C["CLI<br/>(Software/cli.js)"]
    C -->|"HTTP 127.0.0.1:8999<br/>+ Bearer Token"| B["Bridge Server<br/>(Software/server.js)"]
    B -->|"Puppeteer + LocalAuth"| W["WhatsApp Web<br/>(Chromium Headless)"]
    W <-->|"Aparelhos Conectados"| P["Seu Celular<br/>(WhatsApp)"]
```

### Por que essa arquitetura?
1. **Transporte local-first:** a ponte entre sua máquina e o WhatsApp Web roda inteiramente em `127.0.0.1`, autenticada por token local (`.bridge_token`), sem servidores intermediários de terceiros. *(Nota de privacidade: o conteúdo de mensagens ou transcrições que você pedir para o seu agente ler continuará passando pelo provedor de LLM escolhido por você — nuvem ou modelo local.)*
2. **Agnóstica de agente:** qualquer agente de IA capaz de rodar comandos no terminal consegue operar a `cli.js` usando o mesmo `SKILL.md`.
3. **Sob demanda (zero download automático):** o servidor não monitora nem baixa mídias em segundo plano. Ele só busca mensagens ou baixa arquivos quando você pede.
4. **Fallback resiliente para mídias e áudios PTT:** quando a API padrão do `whatsapp-web.js` falha em mensagens recentes ou áudios de voz (`.ogg` Opus), o `server.js` usa um fallback controlado via `WAWebDownloadManager` dentro da página do Puppeteer, respeitando os filtros de tipo/busca e gerando `historico_mensagens.txt`.

---

## 2. Skill vs. MCP vs. CLI vs. Plugins — O que é cada coisa?

É muito comum confundir esses termos no ecossistema atual de agentes de IA. **Este projeto NÃO é um servidor MCP** — ele é uma **CLI + API HTTP local acompanhada de uma Skill**. Veja a diferença prática:

| Conceito | O que é na prática | Analogia | Quando usar |
| :--- | :--- | :--- | :--- |
| **Skill (`SKILL.md`)** | Arquivo Markdown com instruções, fluxos, regras de segurança e exemplos que ensinam o agente **como** usar ferramentas existentes | Um **manual de operação / POP** entregue ao estagiário | Quando o agente já tem acesso ao terminal e precisa de procedimento, critérios, tom de voz e guardrails |
| **CLI / API Local (`cli.js` + `server.js`)** | Programa local que executa ações reais (HTTP, arquivos, banco, WhatsApp) | As **ferramentas físicas** na bancada | Quando você quer portabilidade máxima: funciona no terminal, em scripts, em cron e em qualquer agente |
| **MCP (Model Context Protocol)** | Protocolo padronizado (JSON-RPC) que expõe funções estruturadas (*tools*) e recursos diretamente para o modelo sem depender de shell | Uma **tomada USB-C universal** para plugar ferramentas direto no cérebro do agente | Quando o ambiente não tem terminal (ex.: apps web/desktop fechados) ou quando se quer chamadas tipadas e controle fino de permissões por ferramenta |
| **Regras (`AGENTS.md` / `CLAUDE.md`)** | Instruções permanentes de contexto e governança carregadas automaticamente em todo projeto | O **regimento interno** da empresa | Para normas que valem sempre no repositório, independente da tarefa |
| **Hooks** | Scripts disparados automaticamente em eventos do agente (ex.: antes/depois de editar um arquivo ou rodar um comando) | **Sensores de fim de curso / travas** na máquina | Para validações automáticas obrigatórias (lint, checagem de segredos) |
| **Plugins / Extensões** | Pacotes que empacotam vários itens juntos (MCP + Skills + Hooks + comandos de interface) | Uma **caixa de ferramentas completa** pronta para instalar | Para distribuir uma suíte integrada em um ecossistema específico |

> [!TIP]
> **O que isso muda para você?**
> Você não precisa configurar nenhum servidor MCP nem depender de um único aplicativo: basta o seu agente conseguir rodar `node`. Se no futuro quiser expor os mesmos endpoints HTTP como servidor MCP, basta criar um adaptador fino em cima de `http://127.0.0.1:8999`.

---

## 3. O que a Biblioteca Suporta vs. O que Está Implementado (v1.0.0)

Para total transparência técnica, distinguimos três níveis:

### A) Já implementado e testado na v1.0.0
- Status da sessão e pareamento por QR Code persistido (`LocalAuth`)
- Autenticação local por Bearer token (`.bridge_token` / `BRIDGE_TOKEN`), checagem de `Host`, proteção de caminhos (`ALLOWED_BASE_DIRS`) e recusa de destinatário ambíguo (HTTP `409`)
- Listagem e busca de conversas e grupos (`/chats`)
- Leitura de mensagens recentes, busca textual e chat consigo mesmo (`/messages`, `/self-messages`)
- Download sob demanda de áudios PTT (`.ogg`), fotos, vídeos, documentos e exportação de `historico_mensagens.txt` sem sobrescrever arquivos (`/download`)
- Envio de mensagens de texto e respostas citadas (`replyTo`) (`/send-message`)
- Envio de arquivos, imagens, vídeos e áudios como nota de voz (`asVoice`) (`/send-media`)
- Resumo consolidado das últimas 24h e mensagens não lidas (`/daily-summary`)

### B) Possível no `whatsapp-web.js`, mas ainda NÃO exposto no Bridge (roadmap futuro)
Estes recursos **não estão bloqueados por impossibilidade** — apenas não foram expostos na v1.0.0 para manter o código enxuto e estável:
- **Reações a mensagens** (`msg.react('👍')`)
- **Edição e exclusão de mensagens próprias** (`msg.edit()`, `msg.delete(true)`)
- **Criação de enquetes** (`new Poll(...)`) e leitura de votos/estado de enquetes *(nota: leitura de votos depende de eventos internos do WhatsApp Web e pode exigir adaptação conforme atualizações do cliente web)*
- **Marcação como lida / não lida**, arquivamento e fixação de conversas
- **Leitura/envio básico de Status** (com limitações de formato no WhatsApp Web)

### C) Limitações estruturais (não suportado / instável)
- **Chamadas de voz e vídeo:** não suportadas pelo protocolo do `whatsapp-web.js`.
- **Canais (Newsletters) modernos:** suporte instável/incompleto via automação web.
- **Histórico infinito:** o bridge acessa o que o WhatsApp Web sincroniza para a sessão conectada; mensagens muito antigas podem exigir carregamento progressivo no celular.
- **Disparo em massa / automação comercial agressiva:** viola os Termos de Uso do WhatsApp e pode causar bloqueio da conta. Para uso comercial em escala, utilize a **WhatsApp Business Cloud API (Meta)**.
