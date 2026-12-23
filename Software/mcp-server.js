#!/usr/bin/env node
/**
 * WhatsApp Agent Bridge — Servidor MCP Opcional (JSON-RPC 2.0 sobre stdio)
 *
 * Zero dependências externas: conversa diretamente com o bridge HTTP local
 * (http://127.0.0.1:8999 + Bearer token de .bridge_token ou BRIDGE_TOKEN).
 *
 * Compatível com Claude Desktop, Claude Code, Cursor, Windsurf, T3 Code e
 * qualquer cliente que suporte Model Context Protocol (stdio).
 */

const fs = require('fs');
const path = require('path');
const readline = require('readline');

function loadEnvFile(envPath) {
    if (!fs.existsSync(envPath)) return;
    const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/);
    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eqIndex = line.indexOf('=');
        if (eqIndex === -1) continue;
        const key = line.slice(0, eqIndex).trim();
        let value = line.slice(eqIndex + 1).trim();
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
        }
        if (key && !(key in process.env)) {
            process.env[key] = value;
        }
    }
}

loadEnvFile(path.join(__dirname, '.env'));

const PORT = process.env.PORT || '8999';
const BASE_URL = (process.env.WHATSAPP_BRIDGE_URL || `http://127.0.0.1:${PORT}`).replace(/\/+$/, '');
const TOKEN_FILE = path.join(__dirname, '.bridge_token');
const REQUEST_TIMEOUT_MS = 60000;

function resolveBridgeToken() {
    const envToken = (process.env.BRIDGE_TOKEN || '').trim();
    if (envToken) return envToken;
    if (fs.existsSync(TOKEN_FILE)) {
        const fileToken = fs.readFileSync(TOKEN_FILE, 'utf-8').trim();
        if (fileToken) return fileToken;
    }
    return '';
}

async function apiRequest(endpoint, method = 'GET', body = null, timeoutMs = REQUEST_TIMEOUT_MS) {
    const token = resolveBridgeToken();
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const config = {
        method,
        headers,
        signal: AbortSignal.timeout(timeoutMs)
    };
    if (body) config.body = JSON.stringify(body);

    const res = await fetch(`${BASE_URL}${endpoint}`, config);
    const text = await res.text();
    let data;
    try {
        data = JSON.parse(text);
    } catch {
        throw new Error(`Resposta inesperada do bridge (HTTP ${res.status}): ${text.slice(0, 200)}`);
    }
    if (!res.ok) {
        const detail = data.candidates ? ` Candidatos: ${JSON.stringify(data.candidates)}` : '';
        throw new Error((data.error || `Erro HTTP ${res.status}`) + detail);
    }
    return data;
}

const TOOLS = [
    {
        name: 'whatsapp_status',
        description: 'Verifica se o servidor WhatsApp Agent Bridge e a sessão pareada estão prontos.',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false }
    },
    {
        name: 'whatsapp_list_chats',
        description: 'Lista ou pesquisa conversas e grupos recentes no WhatsApp.',
        inputSchema: {
            type: 'object',
            properties: {
                search: { type: 'string', description: 'Termo opcional de busca por nome ou número.' },
                limit: { type: 'integer', minimum: 1, maximum: 500, default: 30 }
            }
        }
    },
    {
        name: 'whatsapp_read_messages',
        description: 'Lê mensagens recentes de uma conversa ou grupo (use "me" para o chat consigo mesmo).',
        inputSchema: {
            type: 'object',
            required: ['chat'],
            properties: {
                chat: { type: 'string', description: 'ID exato (@c.us/@g.us), nome ou "me".' },
                limit: { type: 'integer', minimum: 1, maximum: 5000, default: 30 },
                search: { type: 'string', description: 'Filtro textual opcional.' }
            }
        }
    },
    {
        name: 'whatsapp_download_media',
        description: 'Baixa mídias (áudios PTT .ogg, fotos, vídeos, documentos) sob demanda e exporta historico_mensagens.txt.',
        inputSchema: {
            type: 'object',
            required: ['chat', 'targetDir'],
            properties: {
                chat: { type: 'string' },
                targetDir: { type: 'string', description: 'Pasta local de destino.' },
                types: {
                    type: 'array',
                    items: { type: 'string', enum: ['all', 'audio', 'image', 'video', 'document'] },
                    default: ['all']
                },
                limit: { type: 'integer', minimum: 1, maximum: 500, default: 50 },
                search: { type: 'string' },
                includeText: { type: 'boolean', default: true },
                transcribe: { type: 'boolean', default: false, description: 'Transcreve áudios baixados usando TRANSCRIBE_BIN se configurado.' }
            }
        }
    },
    {
        name: 'whatsapp_daily_summary',
        description: 'Retorna o resumo JSON das conversas ativas nas últimas N horas (padrão 24h, máx 168h) e mensagens não lidas.',
        inputSchema: {
            type: 'object',
            properties: {
                hours: { type: 'integer', minimum: 1, maximum: 168, default: 24 }
            },
            additionalProperties: false
        }
    },
    {
        name: 'whatsapp_send_message',
        description: 'Envia mensagem de texto (ou resposta citada). Recomenda-se aprovação humana antes de chamar.',
        inputSchema: {
            type: 'object',
            required: ['to', 'text'],
            properties: {
                to: { type: 'string', description: 'ID exato do chat (@c.us / @g.us) ou nome único.' },
                text: { type: 'string', description: 'Texto da mensagem.' },
                replyTo: { type: 'string', description: 'ID opcional da mensagem a citar.' }
            }
        }
    },
    {
        name: 'whatsapp_send_media',
        description: 'Envia arquivo, imagem, vídeo ou nota de voz PTT (--voice). Recomenda-se aprovação humana antes de chamar.',
        inputSchema: {
            type: 'object',
            required: ['to', 'filePath'],
            properties: {
                to: { type: 'string' },
                filePath: { type: 'string', description: 'Caminho local do arquivo.' },
                caption: { type: 'string' },
                asVoice: { type: 'boolean', default: false }
            }
        }
    },
    {
        name: 'whatsapp_send_poll',
        description: 'Cria e envia uma enquete para um contato ou grupo.',
        inputSchema: {
            type: 'object',
            required: ['to', 'question', 'options'],
            properties: {
                to: { type: 'string' },
                question: { type: 'string' },
                options: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 12 },
                allowMultipleAnswers: { type: 'boolean', default: false }
            }
        }
    },
    {
        name: 'whatsapp_react',
        description: 'Reage a uma mensagem específica com um emoji (ou string vazia para remover reação).',
        inputSchema: {
            type: 'object',
            required: ['chat', 'messageId', 'emoji'],
            properties: {
                chat: { type: 'string' },
                messageId: { type: 'string' },
                emoji: { type: 'string' }
            }
        }
    },
    {
        name: 'whatsapp_edit_message',
        description: 'Edita o texto de uma mensagem enviada por você.',
        inputSchema: {
            type: 'object',
            required: ['chat', 'messageId', 'text'],
            properties: {
                chat: { type: 'string' },
                messageId: { type: 'string' },
                text: { type: 'string' }
            }
        }
    },
    {
        name: 'whatsapp_delete_message',
        description: 'Apaga uma mensagem (localmente ou para todos quando everyone=true).',
        inputSchema: {
            type: 'object',
            required: ['chat', 'messageId'],
            properties: {
                chat: { type: 'string' },
                messageId: { type: 'string' },
                everyone: { type: 'boolean', default: false }
            }
        }
    },
    {
        name: 'whatsapp_mark_read',
        description: 'Marca uma conversa como lida no WhatsApp.',
        inputSchema: {
            type: 'object',
            required: ['chat'],
            properties: {
                chat: { type: 'string' }
            }
        }
    }
];

async function executeTool(name, args = {}) {
    switch (name) {
        case 'whatsapp_status':
            return await apiRequest('/status');
        case 'whatsapp_list_chats':
            return await apiRequest(
                `/chats?search=${encodeURIComponent(args.search || '')}&limit=${encodeURIComponent(args.limit || 30)}`
            );
        case 'whatsapp_read_messages':
            return await apiRequest(
                `/messages?chat=${encodeURIComponent(args.chat)}&limit=${encodeURIComponent(args.limit || 30)}&search=${encodeURIComponent(args.search || '')}`
            );
        case 'whatsapp_download_media':
            return await apiRequest(
                '/download',
                'POST',
                {
                    chat: args.chat,
                    targetDir: path.resolve(args.targetDir),
                    types: args.types || ['all'],
                    limit: args.limit || 50,
                    search: args.search || null,
                    includeText: args.includeText !== false,
                    transcribe: args.transcribe === true
                },
                args.transcribe === true ? 180000 : REQUEST_TIMEOUT_MS
            );
        case 'whatsapp_daily_summary':
            return await apiRequest(`/daily-summary?hours=${encodeURIComponent(args.hours || 24)}`);
        case 'whatsapp_send_message':
            return await apiRequest('/send-message', 'POST', {
                to: args.to,
                text: args.text,
                replyTo: args.replyTo
            });
        case 'whatsapp_send_media':
            return await apiRequest('/send-media', 'POST', {
                to: args.to,
                filePath: path.resolve(args.filePath),
                caption: args.caption || '',
                asVoice: args.asVoice === true
            });
        case 'whatsapp_send_poll':
            return await apiRequest('/send-poll', 'POST', {
                to: args.to,
                question: args.question,
                options: args.options,
                allowMultipleAnswers: args.allowMultipleAnswers === true
            });
        case 'whatsapp_react':
            return await apiRequest('/react', 'POST', {
                chat: args.chat,
                messageId: args.messageId,
                emoji: args.emoji
            });
        case 'whatsapp_edit_message':
            return await apiRequest('/edit-message', 'POST', {
                chat: args.chat,
                messageId: args.messageId,
                text: args.text
            });
        case 'whatsapp_delete_message':
            return await apiRequest('/delete-message', 'POST', {
                chat: args.chat,
                messageId: args.messageId,
                everyone: args.everyone === true
            });
        case 'whatsapp_mark_read':
            return await apiRequest('/mark-read', 'POST', { chat: args.chat });
        default:
            throw new Error(`Ferramenta desconhecida: ${name}`);
    }
}

function sendResponse(obj) {
    process.stdout.write(JSON.stringify(obj) + '\n');
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    let msg;
    try {
        msg = JSON.parse(trimmed);
    } catch {
        sendResponse({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: JSON inválido.' } });
        return;
    }

    if (!msg || typeof msg !== 'object' || Array.isArray(msg)) {
        sendResponse({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request.' } });
        return;
    }

    const { id, method, params } = msg;

    // Notificações JSON-RPC não possuem id e não exigem resposta
    if (id === undefined || id === null) return;

    try {
        if (method === 'initialize') {
            sendResponse({
                jsonrpc: '2.0',
                id,
                result: {
                    protocolVersion: '2024-11-05',
                    capabilities: { tools: {} },
                    serverInfo: {
                        name: 'whatsapp-agent-bridge',
                        version: '2.1.0'
                    }
                }
            });
            return;
        }

        if (method === 'ping') {
            sendResponse({ jsonrpc: '2.0', id, result: {} });
            return;
        }

        if (method === 'tools/list') {
            sendResponse({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
            return;
        }

        if (method === 'tools/call') {
            const toolName = params && params.name;
            const toolArgs = (params && params.arguments) || {};
            try {
                const data = await executeTool(toolName, toolArgs);
                sendResponse({
                    jsonrpc: '2.0',
                    id,
                    result: {
                        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }]
                    }
                });
            } catch (toolErr) {
                sendResponse({
                    jsonrpc: '2.0',
                    id,
                    result: {
                        isError: true,
                        content: [{ type: 'text', text: `ERRO: ${toolErr.message}` }]
                    }
                });
            }
            return;
        }

        sendResponse({
            jsonrpc: '2.0',
            id,
            error: { code: -32601, message: `Método não suportado: ${method}` }
        });
    } catch (err) {
        sendResponse({
            jsonrpc: '2.0',
            id,
            error: { code: -32603, message: err.message || 'Erro interno no servidor MCP.' }
        });
    }
});
