# Guia de Uso em Qualquer Agente de IA

Como o **WhatsApp Agent Bridge** usa a combinação **CLI local + Skill em Markdown (`SKILL.md`)**, ele funciona em praticamente qualquer agente de código ou assistente que tenha acesso ao terminal.

---

## 1. Passo Comum a Todos os Agentes

1. Instale e pareie o bridge seguindo [`INSTALACAO_E_REGISTRO.md`](INSTALACAO_E_REGISTRO.md).
2. Defina a variável de ambiente `WHATSAPP_BRIDGE_DIR` apontando para a pasta `Software/` do repositório:
   - **Windows (PowerShell — permanente para o usuário):**
     ```powershell
     [Environment]::SetEnvironmentVariable("WHATSAPP_BRIDGE_DIR", "C:\caminho\para\whatsapp-agent-bridge\Software", "User")
     ```
   - **Linux / macOS (`~/.bashrc` ou `~/.zshrc`):**
     ```bash
     export WHATSAPP_BRIDGE_DIR="$HOME/whatsapp-agent-bridge/Software"
     ```
3. *(Opcional)* Defina `WHATSAPP_BRIDGE_CONTACTS` apontando para `~/.whatsapp-agent-bridge/contacts_classification.json` para compartilhar a mesma árvore de relações entre todos os seus agentes.

---

## 2. Como Instalar a Skill no Seu Agente

> [!NOTE]
> Em todas as receitas abaixo, copie **a pasta `Skill/` inteira** (`SKILL.md` + `contacts_classification.example.json`) para que o agente sempre tenha o modelo de esquema à mão.

### Antigravity / T3 Code *(validado)*
Copie a pasta `Skill/` para a pasta `whatsapp-agent-bridge/` dentro do diretório de skills configurado no seu perfil (ex.: `<config>/skills/whatsapp-agent-bridge/`).

### Claude Code *(padrão oficial de skills)*
Copie a pasta `Skill/` para:
- Global (todos os projetos): `~/.claude/skills/whatsapp-agent-bridge/`
- Por projeto: `.claude/skills/whatsapp-agent-bridge/`

### OpenAI Codex CLI *(padrão oficial de skills)*
Copie a pasta `Skill/` para `~/.codex/skills/whatsapp-agent-bridge/` (ou referencie o caminho no seu `AGENTS.md`).

### Cursor / Windsurf *(adaptável via rules)*
- **Cursor:** crie `.cursor/rules/whatsapp-agent-bridge.mdc` com frontmatter e o conteúdo de `Skill/SKILL.md`:
  ```markdown
  ---
  description: Opera o WhatsApp Agent Bridge local para ler mensagens, baixar mídias e enviar respostas com confirmação humana.
  alwaysApply: false
  ---
  ```
- **Windsurf:** adicione em `.windsurf/rules/` ou nas memórias/skills globais.

### Gemini CLI / Qwen Code / OpenCode *(caminhos típicos — confira a versão instalada)*
- **Gemini CLI:** `~/.gemini/skills/whatsapp-agent-bridge/` (ou referencie em `GEMINI.md`).
- **Qwen Code:** `~/.qwen/skills/whatsapp-agent-bridge/` (ou referencie em `AGENTS.md`).
- **OpenCode:** `~/.config/opencode/skills/whatsapp-agent-bridge/` (ou referencie em `AGENTS.md`).

### Qualquer outro agente com acesso a terminal
Mesmo sem suporte nativo ao formato `SKILL.md`, cole o conteúdo de [`Skill/SKILL.md`](../Skill/SKILL.md) nas instruções do sistema / prompt do projeto e garanta que o agente possa executar `node` na pasta `Software/`.

---

## 3. Primeiro Uso: Montando a Árvore de Relações e Tons

Logo após instalar a skill, envie este prompt para o seu agente:

> *"Use a skill `whatsapp-agent-bridge` para fazer o onboarding inicial: verifique se a ponte está ativa, liste minhas 25 conversas mais recentes e me ajude a organizar minha árvore de relações (núcleos, categorias, hierarquia, status, e-mails e tom de voz) salvando em `~/.whatsapp-agent-bridge/contacts_classification.json`."*

O que você ganha com isso:
- **Resumos diários inteligentes:** o agente separa automaticamente trabalho, projetos, parceiros institucionais e vida pessoal, ignorando spam e contatos desligados.
- **Rascunhos no tom certo:** uma mensagem para um amigo próximo não sai com cara de e-mail corporativo, e uma mensagem para um orientador ou parceiro institucional mantém formalidade e clareza.
- **Contexto de rede:** ao mencionar um projeto ou núcleo, o agente sabe quem participa e quem responde por quê.

---

## 4. Exemplos de Prompts do Dia a Dia

- **Resumo da manhã:** *"Rode o resumo das últimas 24h no WhatsApp e agrupe minhas pendências por núcleo da árvore de relações."*
- **Baixar e transcrever áudios:** *"Baixe os últimos 3 áudios que a Ana mandou para `./downloads/ana` e transcreva o que ela pediu."*
- **Responder no tom certo:** *"Leia as últimas 15 mensagens do grupo Projeto Sensor X e prepare um rascunho de resposta objetiva avisando que a revisão sai amanhã às 14h."*
- **Enviar mídia/nota de voz:** *"Prepare o envio do arquivo `./relatorio.pdf` para o Carlos com legenda de acompanhamento e aguarde meu OK."*
- **Anotações no chat consigo mesmo:** *"Leia as últimas 10 mensagens do meu chat `me` e transforme em lista de tarefas."*
