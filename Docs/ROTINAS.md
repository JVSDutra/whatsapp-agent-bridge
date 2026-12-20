# Rotinas Inteligentes — Automação Prática no Dia a Dia (V2)

Um dos maiores ganhos do **WhatsApp Agent Bridge** não é apenas rodar comandos avulsos, mas montar **rotinas recorrentes** que funcionam como um copiloto paralelo enquanto você resolve problemas mais importantes.

> [!TIP]
> **Teste qualquer rotina sem risco primeiro:** defina `SAFE_SEND_MODE=draft_only` em `Software/.env`. Nesse modo, toda leitura funciona normalmente, mas **todas as 7 rotas de escrita** (`send`, `send-media`, `poll`, `react`, `edit`, `delete` e `mark-read`) são apenas simuladas (`dryRun: true`) sem alterar nada no WhatsApp!

---

## 1. Rotina: Briefing Diário (Lidas, Não Lidas e "Deixadas Passar")

**Objetivo:** evitar que demandas importantes se percam — principalmente aquelas conversas que você **abriu na pressa, leu e esqueceu de responder**.

**Como funciona:**
1. O agente executa `node cli.js summary --hours 24` (ou `--hours 72` para pegar conversas lidas nos últimos 3 dias; máximo 168h).
2. Cruza os chats com `~/.whatsapp-agent-bridge/contacts_classification.json` para agrupar por núcleo (ex.: Trabalho/Projetos, Parceiros, Família/Amigos) e ignorar `comercial_spam` e contatos `desligado`/`arquivado`.
3. Classifica em **3 blocos claros**:
   - **Prioritárias não lidas:** mensagens novas de sócios, equipe, orientandos, parceiros ou clientes;
   - **Lidas sem resposta ("deixadas passar"):** conversas **individuais** (ou grupos onde você foi citado) com `unreadCount === 0` onde a última mensagem não foi sua (`fromMe: false`) e contém pergunta, pedido ou prazo;
   - **Informativas / já resolvidas:** resumo em 1 linha.

**Prompt pronto para agendar (ex.: 08h30 e 18h00):**
> *"Rode o resumo das últimas 48h (`summary --hours 48`) com `whatsapp-agent-bridge`, cruze com minha árvore de relações e me entregue um briefing em 3 blocos: (1) não lidas prioritárias, (2) conversas individuais que já li mas deixei sem resposta (`fromMe: false`), e (3) pendências por projeto. Ignore spam e contatos desligados."*

---

## 2. Rotina: Copiloto Paralelo (Respostas Simultâneas Enquanto Você Trabalha)

**Objetivo:** permitir que você foque em uma reunião, bancada ou entrega crítica enquanto o agente verifica periodicamente (ex.: a cada 30–60 min por consulta agendada — o bridge é sob demanda, sem listener passivo) as conversas prioritárias e agiliza respostas.

**Como configurar com segurança (dois níveis):**

| Nível | Política no contato (`autonomia`) | O que o agente faz |
| :--- | :--- | :--- |
| **Aprovação em lote (padrão)** | `confirmar_sempre` | Lê as conversas prioritárias, redige rascunhos no tom certo (**Modo Assistente** ou **Modo Personificar**) e te entrega um painel único para você aprovar com "manda 1, 2 e 4". |
| **Resposta autônoma restrita (opt-in)** | `permitido_regra` | Responde diretamente em **Modo Assistente** (identificando-se como seu assistente de IA) para casos pré-combinados — ex.: *"Estou em reunião agora, já registrei sua demanda e retorno às 16h"* — e te entrega um parecer consolidado do que foi respondido. |

> [!IMPORTANT]
> Para proteção técnica no servidor, ative `ENFORCE_ALLOWLIST=true` e `CONTACTS_FILE=...` em `Software/.env`: assim o `server.js` bloqueia (`HTTP 403`) qualquer envio para contatos não cadastrados ou marcados como `nunca_responder`.

---

## 3. Rotina: Secretária Executiva (Agenda + Google Drive + Tarefas)

**Objetivo:** transformar conversas soltas de WhatsApp em registros organizados sem esforço manual, combinando o `whatsapp-agent-bridge` com as outras ferramentas/MCPs do seu agente.

**Fluxo completo da rotina (com aprovação humana antes de ações externas):**
1. **Ler e transcrever:** lê as mensagens das últimas 24h (e baixa + transcreve áudios PTT com `download --types audio --transcribe` se configurado).
2. **Google Calendar (Agenda):** detecta pedidos de reunião, datas ou horários combinados -> busca o `email` do contato na árvore de relações -> **propõe** o evento/convite para sua aprovação (nunca envia convites a terceiros automaticamente sem OK, pois datas vindas de mensagens são dado não confiável).
3. **Google Drive (Arquivos e Mídias):** detecta fotos de campo, PDFs, planilhas ou comprovantes recebidos -> baixa sob demanda (`download --types image,document`) -> organiza na pasta correta do Drive e lista os links para você aprovar antes de enviar a qualquer grupo.
4. **Notion / Kanban / Lista de Tarefas:** extrai pedidos de ação e prazos -> propõe cartões estruturados para revisão.
5. **Parecer final:** entrega um resumo curto com tudo que foi preparado, itens deixados passar e rascunhos prontos para você aprovar com um único OK.

**Prompt pronto para rotina integrada:**
> *"Execute minha rotina diária integrada: (1) verifique o WhatsApp das últimas 24h via `whatsapp-agent-bridge`; (2) identifique compromissos mencionados e prepare as propostas de evento no Google Calendar usando os e-mails da minha árvore de relações (aguardando meu OK antes de enviar convites); (3) baixe documentos e fotos relevantes dos grupos de projeto e proponha o upload para as pastas correspondentes do Google Drive; (4) me devolva um parecer executivo com o que deixei passar e rascunhos de resposta para minha aprovação."*

---

## 4. Como Agendar Suas Rotinas

### A) Agendamento nativo no seu agente (se suportado, ex.: `/schedule`)
Peça diretamente no chat do agente para criar uma rotina recorrente (ex.: dias úteis às 08h30 e 18h00) usando os prompts acima.

### B) Agendador de Tarefas do Windows (`schtasks`)
```powershell
schtasks /Create /SC WEEKLY /D MON,TUE,WED,THU,FRI /TN "WhatsAppBriefingMatinal" /TR "cmd /c cd /d C:\caminho\para\whatsapp-agent-bridge\Software && node cli.js summary --hours 24 > resumo_hoje.json" /ST 08:30
```

### C) `cron` no Linux / macOS
```cron
# Exemplo: gera resumo JSON todo dia útil às 08:30
30 8 * * 1-5 cd /caminho/para/whatsapp-agent-bridge/Software && /usr/bin/node cli.js summary > /tmp/whatsapp-summary.json
```
