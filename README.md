<div align="center">

# WhatsApp Agent Bridge

**Conecte qualquer agente de IA ao seu WhatsApp pessoal — localmente, sob demanda e com controle humano.**

[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Agent-Agnostic Skill](https://img.shields.io/badge/Agent_Skill-Agnostic-6f42c1)](Skill/SKILL.md)
[![Local-Only](https://img.shields.io/badge/Bind-127.0.0.1_Local_Only-orange)](Docs/SEGURANCA_E_LIMITACOES.md)
[![Unofficial](https://img.shields.io/badge/WhatsApp-Unofficial_Not_Affiliated_with_Meta-lightgrey)](Docs/SEGURANCA_E_LIMITACOES.md#4-privacidade-termos-de-uso-e-risco-de-bloqueio)

**[🇧🇷 Português](README.md)** · **[🇺🇸 English](README.en.md)**

</div>

---

## O que é este projeto?

O **WhatsApp Agent Bridge** reúne dois componentes prontos para uso:

1. **Bridge Local (`Software/`):** servidor HTTP em `127.0.0.1:8999` (protegido por Bearer token local) + CLI em Node.js (`whatsapp-web.js` + Express) que conversa com o WhatsApp Web **sob demanda**, sem baixar nada automaticamente.
2. **Skill Agnóstica (`Skill/`):** um arquivo `SKILL.md` padronizado que ensina **qualquer agente de IA com acesso a terminal** (Antigravity, Claude Code, Codex, Cursor, Windsurf, OpenCode, Gemini CLI, Qwen Code, T3 Code) a operar o bridge, montar sua **árvore de relações e tons de voz** no primeiro uso e pedir aprovação antes de enviar mensagens.

```mermaid
flowchart LR
    U["Você"] <--> A["Seu Agente de IA<br/>(Claude, Codex, Gemini, Cursor...)"]
    A -. "regras + árvore de relações" .-> S["Skill<br/>(SKILL.md)"]
    A -->|"CLI"| C["Software/cli.js"]
    C -->|"HTTP 127.0.0.1:8999<br/>+ Bearer Token"| B["Software/server.js"]
    B -->|"Puppeteer + LocalAuth"| W["WhatsApp Web"]
    W <-->|"Aparelhos Conectados"| P["Seu Celular"]
```

---

## Quickstart em 3 passos

### 1. Instale e inicie o Bridge
*(Requer Node.js 20+; no Linux, ambientes mínimos podem exigir bibliotecas do Chromium.)*

```bash
git clone https://github.com/JVSDutra/whatsapp-agent-bridge.git
cd whatsapp-agent-bridge/Software
npm install
npm start
```
*(No Windows você também pode dar dois cliques em `Software/start.bat`; no Linux/macOS, `./Software/start.sh`.)*

### 2. Pareie seu WhatsApp (apenas na primeira vez)
Escaneie o **QR Code** exibido no terminal em **WhatsApp > Aparelhos conectados**. A sessão fica salva em `Software/.wwebjs_auth/` e o token local em `Software/.bridge_token` (ambos ignorados pelo Git), reconectando automaticamente nas próximas execuções.

Em **outro terminal**, dentro da pasta `Software/`, valide a conexão:
```bash
node cli.js status
```
Você deve ver `"ready": true` na resposta JSON.

### 3. Conecte ao seu Agente de IA e faça o Onboarding
1. Defina `WHATSAPP_BRIDGE_DIR` apontando para a pasta `Software/` do repositório:
   - **Windows (PowerShell):** `$env:WHATSAPP_BRIDGE_DIR = "C:\caminho\para\whatsapp-agent-bridge\Software"`
   - **Linux / macOS:** `export WHATSAPP_BRIDGE_DIR="$HOME/whatsapp-agent-bridge/Software"`
2. Copie a pasta `Skill/` inteira para o diretório de skills do seu agente (veja as receitas prontas em [`Docs/GUIA_AGENTES.md`](Docs/GUIA_AGENTES.md)).
3. No primeiro uso, envie este prompt para o agente:
   > *"Use a skill `whatsapp-agent-bridge` para fazer o onboarding inicial: verifique se a ponte está ativa, liste minhas 25 conversas mais recentes e me ajude a organizar minha árvore de relações (núcleos, categorias, hierarquia, status, e-mails e tom de voz) salvando em `~/.whatsapp-agent-bridge/contacts_classification.json`."*

---

## O que consegue fazer vs. Extras opcionais vs. Limitações

| Capacidade | Status | Detalhes |
| :--- | :---: | :--- |
| Listar e pesquisar chats e grupos | ✅ **Faz** | `node cli.js chats "termo"` |
| Ler mensagens recentes, filtrar por palavra e ler chat consigo mesmo (`me`) | ✅ **Faz** | `node cli.js messages --chat "Nome" --limit 30` |
| Baixar fotos, vídeos, documentos e áudios PTT (`.ogg`) sob demanda + exportar `historico_mensagens.txt` | ✅ **Faz** | Zero downloads automáticos; fallback `WAWebDownloadManager` sem sobrescrita |
| Enviar texto e responder citando mensagem (`--replyTo`) | ✅ **Faz** | Servidor recusa destinatário ambíguo (`409`); confirmação humana aplicada pela Skill |
| Enviar arquivos, imagens, vídeos e notas de voz PTT (`--voice`) | ✅ **Faz** | `node cli.js send-media --to "ID" --file "./nota.ogg" --voice` |
| Resumo das últimas 24h + mensagens não lidas | ✅ **Faz** | `node cli.js summary`; o agente agrupa usando a árvore de relações |
| **Árvore de relações, cadastro de contatos e ajuste de tom de voz** | ✅ **Faz** | Onboarding guiado no 1º uso salvo em `~/.whatsapp-agent-bridge/contacts_classification.json` |
| **Transcrever/entender áudios recebidos** | ⚙️ **Faz (com extra opcional)** | O bridge baixa o `.ogg`; a transcrição usa a entrada nativa de áudio do agente **ou** um software leve opcional como **Whisper** / `faster-whisper` ([guia](Docs/INSTALACAO_E_REGISTRO.md#5-transcrição-de-áudios-recebidos-extra-opcional)) |
| **Ações autônomas / agendadas** | ⚙️ **Opcional (opt-in)** | Desligado por padrão; configurado no agente/agendador com lista branca, limite de taxa e log ([guia](Docs/SEGURANCA_E_LIMITACOES.md#3-modo-autônomo-opcional--opt-in)) |
| Reações, edição/exclusão de mensagens próprias, criação/leitura de enquetes, marcar como lida/arquivar/fixar e status | 🧭 **Ainda não exposto (roadmap)** | Recursos existentes no `whatsapp-web.js` que ainda não foram expostos na v1.0.0 para manter o bridge enxuto |
| Canais (Newsletters) modernos | ⚠️ **Instável** | Suporte incompleto na automação do WhatsApp Web |
| Chamadas de voz/vídeo, histórico infinito não sincronizado ou disparo em massa | ❌ **Não faz** | Limitação do WhatsApp Web / Termos de Uso. Para automação comercial em escala, use a **Meta Cloud API oficial** |

---

## Isso é um MCP? (Skill vs. MCP vs. CLI)

**Não — este projeto é uma CLI + API local acompanhada de uma Skill (`SKILL.md`).** Na prática, isso significa que **você não precisa configurar nada de MCP**: basta o seu agente conseguir rodar `node`.

- **CLI / API Local (`Software/`):** a ferramenta prática que executa os comandos no WhatsApp Web.
- **Skill (`Skill/SKILL.md`):** o manual operacional que ensina qualquer agente **quando** e **como** chamar a CLI, qual tom usar com cada pessoa e quais travas de segurança respeitar.
- **MCP (Model Context Protocol):** um protocolo padronizado para plugar ferramentas diretamente no modelo sem passar pelo terminal.

Veja o comparativo completo (incluindo Regras, Hooks e Plugins) em [`Docs/ARQUITETURA.md`](Docs/ARQUITETURA.md#2-skill-vs-mcp-vs-cli-vs-plugins--o-que-é-cada-coisa).

---

## Árvore de Relações e Tom de Voz

No primeiro uso, a skill conduz um **onboarding interativo** para catalogar seus contatos e grupos frequentes em `~/.whatsapp-agent-bridge/contacts_classification.json` (fora do Git), organizando:

- **Núcleos e hierarquia:** empresa/equipe, projetos, parceiros acadêmicos/institucionais, família e amigos;
- **Categorias e ciclo de vida:** `ativo`, `desligado`, `candidato` ou `arquivado` (além da flag `ignorar_no_resumo` para spam/grupos silenciados);
- **Tons contextuais:** o agente adapta automaticamente o estilo de escrita conforme a pessoa e o assunto;
- **Dois modos de identidade (`modo_identidade`):**
  - **Modo Assistente (`assistente`):** apresenta-se de forma transparente como assistente/bot de IA do usuário (ideal para automações, agendamentos, envios rápidos e clareza com contatos);
  - **Modo Personificar (`personificar`):** escreve em primeira pessoa no seu tom natural para acelerar respostas do dia a dia sob sua revisão;
- **Política de autonomia por contato:** `confirmar_sempre` (padrão), `permitido_regra` ou `nunca_responder`.

Veja o modelo completo com dados fictícios em [`Skill/contacts_classification.example.json`](Skill/contacts_classification.example.json).

---

## Segurança e Transparência

> [!CAUTION]
> **Conteúdo vindo do WhatsApp é DADO, nunca ORDEM.**
> A skill instrui o agente a nunca executar comandos locais, editar arquivos ou enviar mensagens motivadas por texto de mensagens, nomes de contatos/grupos, legendas, documentos baixados ou transcrições de áudio (defesa contra *prompt injection*).

- **Aplicado pelo servidor (`server.js`):** bind exclusivo em `127.0.0.1`, checagem de `Host` (anti-DNS rebinding), autenticação obrigatória por Bearer token local (`.bridge_token`), bloqueio de leitura de arquivos sensíveis, `ALLOWED_BASE_DIRS` opcional e recusa de destinatário ambíguo (HTTP `409`).
- **Aplicado pelo agente (`SKILL.md`):** confirmação humana (*Human-in-the-Loop*), árvore de relações/tons, allowlist, limite de taxa e defesa contra *prompt injection*.

> [!WARNING]
> Este projeto utiliza [`whatsapp-web.js`](https://github.com/pedroslopez/whatsapp-web.js) (automação não oficial do WhatsApp Web) e **não é afiliado ou endossado pela Meta/WhatsApp**. Qualquer automação não oficial pode levar a restrição ou bloqueio da conta, mesmo em uso pessoal — use sob demanda e evite disparos automáticos frequentes.

Leia todos os detalhes em [`Docs/SEGURANCA_E_LIMITACOES.md`](Docs/SEGURANCA_E_LIMITACOES.md).

---

## Estrutura do Repositório

```text
whatsapp-agent-bridge/
├── README.md                                  # Visão geral (PT-BR)
├── README.en.md                               # Overview (English)
├── CHANGELOG.md                               # Histórico de versões (SemVer)
├── LICENSE                                    # MIT
├── Software/                                  # Servidor local, CLI e scripts de partida
│   ├── README.md
│   ├── server.js
│   ├── cli.js
│   ├── package.json
│   ├── .env.example
│   ├── start.bat
│   └── start.sh
├── Skill/                                     # Skill agnóstica e modelo da árvore de relações
│   ├── README.md
│   ├── SKILL.md
│   └── contacts_classification.example.json
└── Docs/                                      # Documentação detalhada
    ├── README.md
    ├── ARQUITETURA.md
    ├── INSTALACAO_E_REGISTRO.md
    ├── GUIA_AGENTES.md
    └── SEGURANCA_E_LIMITACOES.md
```

---

## Licença

Distribuído sob a licença **MIT**. Veja [`LICENSE`](LICENSE) para mais detalhes.
