# Servidor MCP Opcional (`Software/mcp-server.js`)

A partir da **v2.0.0**, o **WhatsApp Agent Bridge** oferece uma camada **MCP (Model Context Protocol)** opcional sobre `stdio` (JSON-RPC 2.0, zero dependências extras) que se conecta ao mesmo servidor local `http://127.0.0.1:8999`.

---

## Quando usar CLI + Skill vs. MCP?

| Cenário | Recomendação | Por quê |
| :--- | :---: | :--- |
| Agentes com terminal (Antigravity, Claude Code, Codex, Gemini CLI, Qwen Code, T3 Code) | **CLI + Skill** | Zero tokens extras no contexto de conversas que não usam WhatsApp, máxima portabilidade e fácil uso em scripts |
| Clientes sem terminal (Claude Desktop) ou quem quer **aprovação por ferramenta** no cliente | **MCP Opcional** | Expõe tools tipadas (`whatsapp_read_messages`, `whatsapp_send_message`, etc.) permitindo liberar leitura e exigir clique de aprovação só para envio |

> [!NOTE]
> O servidor MCP **não substitui** o `Software/server.js`: ele é um adaptador leve que traduz chamadas MCP em requisições HTTP autenticadas (`Bearer`) para o bridge local. O `server.js` precisa estar rodando.

---

## Como Configurar no Seu Cliente MCP

Adicione a entrada abaixo na configuração de servidores MCP do seu cliente (ex.: `claude_desktop_config.json`, Cursor MCP settings ou T3 Code):

```json
{
  "mcpServers": {
    "whatsapp-agent-bridge": {
      "command": "node",
      "args": ["/caminho/absoluto/para/whatsapp-agent-bridge/Software/mcp-server.js"]
    }
  }
}
```

*(Dica: rode `npm run setup` dentro de `Software/` para imprimir esse JSON já preenchido com o caminho exato da sua máquina!)*

---

## Ferramentas Expostas pelo MCP (12 tools)

| Ferramenta MCP | Tipo | Descrição |
| :--- | :---: | :--- |
| `whatsapp_status` | Leitura | Verifica estado do bridge e da sessão pareada |
| `whatsapp_list_chats` | Leitura | Lista ou pesquisa chats e grupos |
| `whatsapp_read_messages` | Leitura | Lê mensagens recentes (suporta `"me"`) |
| `whatsapp_download_media` | Leitura/Disco | Baixa mídias PTT/fotos/docs + histórico + transcrição opcional |
| `whatsapp_daily_summary` | Leitura | Consolida conversas ativas nas últimas 24h e não lidas |
| `whatsapp_send_message` | Escrita | Envia mensagem de texto (ou resposta citada) |
| `whatsapp_send_media` | Escrita | Envia arquivo, foto, vídeo ou nota de voz PTT |
| `whatsapp_send_poll` | Escrita | Cria e envia enquete |
| `whatsapp_react` | Escrita | Reage a uma mensagem com emoji |
| `whatsapp_edit_message` | Escrita | Edita mensagem enviada por você |
| `whatsapp_delete_message` | Escrita | Apaga mensagem (localmente ou para todos) |
| `whatsapp_mark_read` | Escrita | Marca conversa como lida |

> [!TIP]
> Configure seu cliente MCP para permitir automaticamente as ferramentas de **Leitura** e exigir confirmação manual em **todas as 7 ferramentas de Escrita** (`whatsapp_send_message`, `whatsapp_send_media`, `whatsapp_send_poll`, `whatsapp_react`, `whatsapp_edit_message`, `whatsapp_delete_message` e `whatsapp_mark_read`). Lembre-se de iniciar e parear `Software/server.js` antes de usar o MCP.
