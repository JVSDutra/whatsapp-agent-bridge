const crypto = require('crypto');
const { execFile } = require('child_process');
const os = require('os');
const express = require('express');
const { Client, LocalAuth, MessageMedia, Poll } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const fs = require('fs');
const path = require('path');
const mime = require('mime-types');
const chalk = require('chalk');

// Carrega .env local sem sobrescrever variáveis já definidas no ambiente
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

const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT || '8999');
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
    console.error(chalk.red(`[ERRO] Porta inválida em PORT: "${process.env.PORT}". Use um inteiro entre 1 e 65535.`));
    process.exit(1);
}

const DEBUG = process.env.DEBUG === 'true';
const CHROME_EXECUTABLE_PATH = (process.env.CHROME_EXECUTABLE_PATH || '').trim();
const SAFE_SEND_MODE = (process.env.SAFE_SEND_MODE || 'live').trim().toLowerCase();
if (SAFE_SEND_MODE !== 'live' && SAFE_SEND_MODE !== 'draft_only') {
    console.error(chalk.red(`[ERRO] SAFE_SEND_MODE inválido: "${process.env.SAFE_SEND_MODE}". Use "live" ou "draft_only".`));
    process.exit(1);
}
const ENFORCE_ALLOWLIST = process.env.ENFORCE_ALLOWLIST === 'true';
const CONTACTS_FILE = (
    process.env.CONTACTS_FILE ||
    process.env.WHATSAPP_BRIDGE_CONTACTS ||
    path.join(os.homedir(), '.whatsapp-agent-bridge', 'contacts_classification.json')
).trim();
const TRANSCRIBE_BIN = (process.env.TRANSCRIBE_BIN || '').trim();
const TRANSCRIBE_ARGS = (process.env.TRANSCRIBE_ARGS || '').trim();
const TOKEN_FILE = path.join(__dirname, '.bridge_token');

// Carrega ou gera token local de autenticação (Bearer)
function resolveBridgeToken() {
    const envToken = (process.env.BRIDGE_TOKEN || '').trim();
    if (envToken) return envToken;

    if (fs.existsSync(TOKEN_FILE)) {
        const existing = fs.readFileSync(TOKEN_FILE, 'utf-8').trim();
        if (existing) return existing;
    }

    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(TOKEN_FILE, generated + '\n', { encoding: 'utf-8', mode: 0o600 });
    return generated;
}

const BRIDGE_TOKEN = resolveBridgeToken();

// Diretórios raiz permitidos para leitura (/send-media) e escrita (/download)
const ALLOWED_BASE_DIRS = (process.env.ALLOWED_BASE_DIRS || '')
    .split(path.delimiter)
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => path.resolve(d));

// Padrões sensíveis bloqueados para leitura via /send-media
const SENSITIVE_PATH_SEGMENTS = [
    '.wwebjs_auth',
    '.wwebjs_cache',
    '.bridge_token',
    '.env',
    'contacts_classification.json',
    '.ssh',
    '.gnupg'
];

const WINDOWS_RESERVED_NAMES = new Set([
    'CON', 'PRN', 'AUX', 'NUL',
    'COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', 'COM7', 'COM8', 'COM9',
    'LPT1', 'LPT2', 'LPT3', 'LPT4', 'LPT5', 'LPT6', 'LPT7', 'LPT8', 'LPT9'
]);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// Validação de JSON malformado
app.use((err, req, res, next) => {
    if (err && err.type === 'entity.parse.failed') {
        return res.status(400).json({ error: 'Corpo JSON malformado.' });
    }
    return next(err);
});

// Proteção contra DNS rebinding (aceita apenas Host loopback na porta configurada)
const ALLOWED_HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`, '127.0.0.1', 'localhost']);
app.use((req, res, next) => {
    const hostHeader = (req.headers.host || '').toLowerCase();
    if (!ALLOWED_HOSTS.has(hostHeader)) {
        return res.status(403).json({ error: 'Host não autorizado.' });
    }
    return next();
});

// Autenticação local obrigatória por token Bearer
app.use((req, res, next) => {
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
        return res.status(401).json({ error: 'Token de autenticação ausente (Authorization: Bearer ...).' });
    }

    const providedBuf = Buffer.from(match[1], 'utf-8');
    const expectedBuf = Buffer.from(BRIDGE_TOKEN, 'utf-8');
    if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
        return res.status(401).json({ error: 'Token de autenticação inválido.' });
    }

    return next();
});

let isReady = false;
let clientInfo = null;
let currentQr = null;
let currentLoading = null;
let isShuttingDown = false;
let httpServer = null;

// Configuração do Puppeteer (usa Chrome explícito apenas se informado via .env)
const puppeteerConfig = {
    headless: true,
    args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-extensions',
        '--disable-gpu',
        '--disable-dev-shm-usage'
    ]
};

if (CHROME_EXECUTABLE_PATH) {
    if (fs.existsSync(CHROME_EXECUTABLE_PATH)) {
        puppeteerConfig.executablePath = CHROME_EXECUTABLE_PATH;
    } else {
        console.warn(
            chalk.yellow(
                `[AVISO] CHROME_EXECUTABLE_PATH não encontrado (${CHROME_EXECUTABLE_PATH}). Usando navegador padrão do Puppeteer.`
            )
        );
    }
}

// Inicializa o cliente WhatsApp (modo sob demanda: zero downloads automáticos)
const client = new Client({
    authStrategy: new LocalAuth({
        dataPath: path.join(__dirname, '.wwebjs_auth')
    }),
    puppeteer: puppeteerConfig
});

client.on('loading_screen', (percent, message) => {
    currentLoading = { percent, message };
    console.log(`[STATUS] Carregando WhatsApp Web: ${percent}% - ${message}`);
});

client.on('qr', (qr) => {
    currentQr = qr;
    console.log('[STATUS] QR Code gerado. Escaneie no WhatsApp > Aparelhos conectados:');
    qrcode.generate(qr, { small: true });
});

client.on('authenticated', () => {
    currentQr = null;
    console.log(chalk.green('✔ Autenticado com sucesso! Carregando conversas...'));
});

client.on('auth_failure', (msg) => {
    isReady = false;
    console.error(chalk.red('✖ Falha na autenticação:'), msg);
});

client.on('disconnected', (reason) => {
    isReady = false;
    console.log(chalk.red('Desconectado do WhatsApp:'), reason);
});

client.on('ready', async () => {
    isReady = true;
    currentLoading = null;
    clientInfo = client.info;
    console.log(chalk.cyan('===================================================='));
    console.log(chalk.cyan('       WHATSAPP AGENT BRIDGE - ATIVO E PRONTO'));
    console.log(chalk.cyan('===================================================='));
    console.log(chalk.green(`Conectado como: ${clientInfo.pushname || 'Usuário'}`));
    console.log(chalk.white(`Servidor local ouvindo em: http://${HOST}:${PORT}`));
    console.log(chalk.gray('Autenticação: Bearer token local ativo (.bridge_token ou BRIDGE_TOKEN).'));
    console.log(chalk.gray('Modo: sob demanda (nenhuma mídia é baixada automaticamente).'));
    console.log(chalk.cyan('====================================================\n'));
});

// ----------------------------------------------------
// UTILITÁRIOS DE SEGURANÇA E ARQUIVOS
// ----------------------------------------------------

function clampLimit(value, fallback = 50, max = 500) {
    const parsed = parseInt(value, 10);
    if (Number.isNaN(parsed) || parsed < 1) return fallback;
    return Math.min(parsed, max);
}

function sanitizarNome(nome, fallbackExt = 'bin') {
    const baseRaw = path.basename(String(nome || ''));
    let limpo = baseRaw
        .replace(/[\\/:*?"<>|\x00-\x1F]/g, '_')
        .replace(/^\.+/, '')
        .replace(/[\s.]+$/, '')
        .trim();

    if (!limpo || limpo === '.' || limpo === '..') {
        limpo = `arquivo_${Date.now()}.${fallbackExt}`;
    }

    const ext = path.extname(limpo);
    const stem = path.basename(limpo, ext);
    if (WINDOWS_RESERVED_NAMES.has(stem.toUpperCase())) {
        limpo = `_${stem}${ext}`;
    }

    return limpo;
}

function gerarCaminhoUnico(dir, filename) {
    const ext = path.extname(filename);
    const stem = path.basename(filename, ext);
    let candidate = path.join(dir, filename);
    let counter = 1;

    while (fs.existsSync(candidate)) {
        candidate = path.join(dir, `${stem}_${counter}${ext}`);
        counter++;
    }
    return candidate;
}

function isInsideDir(targetPath, baseDir) {
    const rel = path.relative(baseDir, targetPath);
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function resolveRealOrNearestExisting(targetPath) {
    const resolved = path.resolve(targetPath);
    let current = resolved;
    const missingParts = [];

    while (!fs.existsSync(current)) {
        const parent = path.dirname(current);
        if (parent === current) break;
        missingParts.unshift(path.basename(current));
        current = parent;
    }

    const realBase = fs.existsSync(current) ? fs.realpathSync(current) : current;
    return path.join(realBase, ...missingParts);
}

function validateAllowedPath(targetPath, { isRead = false } = {}) {
    const realTarget = resolveRealOrNearestExisting(targetPath);

    if (ALLOWED_BASE_DIRS.length > 0) {
        const allowed = ALLOWED_BASE_DIRS.some((base) => {
            const realBase = fs.existsSync(base) ? fs.realpathSync(base) : base;
            return isInsideDir(realTarget, realBase);
        });
        if (!allowed) {
            return {
                ok: false,
                error: 'Caminho fora dos diretórios autorizados em ALLOWED_BASE_DIRS.'
            };
        }
    }

    if (isRead) {
        const segments = realTarget.split(path.sep).map((s) => s.toLowerCase());
        const blocked = SENSITIVE_PATH_SEGMENTS.some((seg) =>
            segments.some((part) => part === seg.toLowerCase() || part.startsWith('.env.'))
        );
        if (blocked) {
            return {
                ok: false,
                error: 'Leitura de arquivo sensível bloqueada por política de segurança.'
            };
        }
    }

    return { ok: true, resolvedPath: realTarget };
}

function writeFileNoSymlink(filePath, data, encoding) {
    if (fs.existsSync(filePath)) {
        const stat = fs.lstatSync(filePath);
        if (stat.isSymbolicLink()) {
            throw new Error('Gravação recusada em link simbólico.');
        }
    }
    if (encoding) {
        fs.writeFileSync(filePath, data, { encoding, flag: 'wx' });
    } else {
        fs.writeFileSync(filePath, data, { flag: 'wx' });
    }
}

function classificarTipo(mimetype) {
    if (!mimetype) return 'desconhecido';
    if (mimetype.startsWith('audio/') || mimetype.includes('codecs=opus') || mimetype.includes('ogg')) return 'audio';
    if (mimetype.startsWith('image/')) return 'image';
    if (mimetype.startsWith('video/')) return 'video';
    return 'document';
}

function formatError(err) {
    const payload = { error: err && err.message ? err.message : 'Erro interno no servidor.' };
    if (DEBUG && err && err.stack) {
        payload.stack = err.stack;
    }
    return payload;
}

// Verifica política de envio/mutação no servidor (ENFORCE_ALLOWLIST + CONTACTS_FILE)
function checkSendPolicy(chatName, chatId) {
    if (!ENFORCE_ALLOWLIST) return { allowed: true };

    if (!CONTACTS_FILE || !fs.existsSync(CONTACTS_FILE)) {
        return {
            allowed: false,
            error: `ENFORCE_ALLOWLIST ativo, mas CONTACTS_FILE não encontrado (${CONTACTS_FILE}).`
        };
    }

    let catalog;
    try {
        catalog = JSON.parse(fs.readFileSync(CONTACTS_FILE, 'utf-8').replace(/^\uFEFF/, ''));
    } catch (err) {
        return { allowed: false, error: `Falha ao ler CONTACTS_FILE: ${err.message}` };
    }

    // Normaliza entradas: suporta objeto { contatos: { Nome: {...} } } e array legado [ { name/nome, id/chat_id, ... } ]
    const normalizedEntries = [];
    if (Array.isArray(catalog)) {
        for (const entry of catalog) {
            if (!entry || typeof entry !== 'object') continue;
            const entryId = entry.chat_id || entry.id || null;
            const names = [entry.nome, entry.name, ...(Array.isArray(entry.apelidos) ? entry.apelidos : [])]
                .filter((v) => typeof v === 'string' && v.trim())
                .map((v) => v.trim().toLowerCase());
            normalizedEntries.push({
                names,
                chatId: entryId ? String(entryId) : null,
                autonomia: entry.autonomia,
                raw: entry
            });
        }
    } else if (catalog && typeof catalog === 'object' && catalog.contatos && typeof catalog.contatos === 'object') {
        for (const [key, entry] of Object.entries(catalog.contatos)) {
            if (!entry || typeof entry !== 'object') continue;
            const entryId = entry.chat_id || entry.id || null;
            const names = [key, entry.nome, entry.name, ...(Array.isArray(entry.apelidos) ? entry.apelidos : [])]
                .filter((v) => typeof v === 'string' && v.trim())
                .map((v) => v.trim().toLowerCase());
            normalizedEntries.push({
                names,
                chatId: entryId ? String(entryId) : null,
                autonomia: entry.autonomia,
                raw: entry
            });
        }
    } else {
        return {
            allowed: false,
            error: 'Formato inválido de CONTACTS_FILE: esperado array ou objeto com chave "contatos".'
        };
    }

    const targetLower = String(chatName || '').trim().toLowerCase();

    // 1. Prioridade absoluta: correspondência exata por chat_id / id
    const idMatches = normalizedEntries.filter((e) => e.chatId && e.chatId === chatId);
    let matchedEntries = idMatches;

    // 2. Fallback por nome/chave/apelido apenas para entradas SEM chat_id divergente
    if (matchedEntries.length === 0) {
        matchedEntries = normalizedEntries.filter((e) => {
            if (e.chatId && e.chatId !== chatId) return false;
            return e.names.includes(targetLower);
        });
    }

    if (matchedEntries.length === 0) {
        return {
            allowed: false,
            error: `Ação bloqueada por ENFORCE_ALLOWLIST: "${chatName}" (${chatId}) não está cadastrado em CONTACTS_FILE.`
        };
    }

    if (matchedEntries.some((e) => e.autonomia === 'nunca_responder')) {
        return {
            allowed: false,
            error: `Ação bloqueada por política do contato "${chatName}" (autonomia: nunca_responder).`
        };
    }

    if (matchedEntries.length > 1) {
        return {
            allowed: false,
            error: `Ação bloqueada por entradas ambíguas em CONTACTS_FILE para "${chatName}". Cadastre o campo "chat_id" exato.`
        };
    }

    return { allowed: true, entry: matchedEntries[0].raw };
}

// Transcrição opcional segura (sem shell: true, usando pasta temporária isolada)
function transcribeAudioFile(audioPath) {
    return new Promise((resolve) => {
        if (!TRANSCRIBE_BIN) {
            return resolve({ skipped: true, reason: 'TRANSCRIBE_BIN não configurado no .env.' });
        }

        let tempDir = null;
        try {
            tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wab-transcribe-'));
        } catch (err) {
            return resolve({ ok: false, error: `Falha ao criar pasta temporária: ${err.message}` });
        }

        const cleanup = () => {
            if (tempDir) {
                try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch (e) {}
            }
        };

        const args = (TRANSCRIBE_ARGS || '{file}')
            .split(/\s+/)
            .filter(Boolean)
            .map((token) => token.replaceAll('{file}', audioPath).replaceAll('{dir}', tempDir));

        execFile(TRANSCRIBE_BIN, args, { timeout: 120000, windowsHide: true }, (err, stdout, stderr) => {
            if (err) {
                cleanup();
                return resolve({ ok: false, error: err.message, stderr: (stderr || '').slice(0, 300) });
            }

            try {
                const expectedTxt = path.join(tempDir, path.basename(audioPath, path.extname(audioPath)) + '.txt');
                if (fs.existsSync(expectedTxt) && !fs.lstatSync(expectedTxt).isSymbolicLink()) {
                    const txt = fs.readFileSync(expectedTxt, 'utf-8').trim();
                    cleanup();
                    return resolve({ ok: true, text: txt });
                }
                cleanup();
                return resolve({ ok: true, text: (stdout || '').trim() });
            } catch (readErr) {
                cleanup();
                return resolve({ ok: false, error: `Falha ao ler transcrição: ${readErr.message}` });
            }
        });
    });
}

// Localiza uma mensagem específica em um chat pelo ID serializado
async function encontrarMensagem(chatId, messageId, limit = 100) {
    const chat = await client.getChatById(chatId).catch(() => null);
    if (!chat || typeof chat.fetchMessages !== 'function') return null;
    const msgs = await chat.fetchMessages({ limit });
    return msgs.find((m) => m.id && m.id._serialized === messageId) || null;
}

// Obter lista segura de chats direto do modelo interno do WhatsApp Web
async function obterChatsSafe() {
    return await client.pupPage.evaluate(() => {
        const chatModels = window.require('WAWebCollections').Chat.getModelsArray();
        return chatModels.map((c) => {
            const widSerialized = c.id ? c.id._serialized : null;
            const widUser = c.id ? c.id.user : '';
            const name =
                c.name ||
                c.formattedTitle ||
                (c.contact ? c.contact.name || c.contact.pushname : null) ||
                'Sem Nome';
            return {
                id: widSerialized,
                user: widUser,
                name,
                isGroup: Boolean(c.isGroup || (widSerialized && widSerialized.endsWith('@g.us'))),
                unreadCount: c.unreadCount || 0,
                timestamp: c.t || 0
            };
        });
    });
}

// Buscar mensagens recentes de um chat com segurança
async function buscarMensagensChat(chatId, limit = 20) {
    return await client.pupPage.evaluate(async (cId, lim) => {
        const widFactory = window.require('WAWebWidFactory');
        const wid = widFactory.createWid(cId);
        let chat = window.require('WAWebCollections').Chat.get(wid);
        if (!chat) {
            const findAction = window.require('WAWebFindChatAction');
            const res = await findAction.findOrCreateLatestChat(wid);
            chat = res?.chat;
        }
        if (!chat) return [];

        // Cada loadEarlierMsgs traz só uma página (~50); repete até atingir o limite ou acabar o histórico.
        const lerMsgs = () => (chat.msgs ? chat.msgs.getModelsArray() : []);
        const contar = () => lerMsgs().filter((m) => !m.isNotification).length;
        try {
            while (contar() < lim) {
                const antes = lerMsgs().length;
                await window.require('WAWebChatLoadMessages').loadEarlierMsgs({ chat });
                if (lerMsgs().length <= antes) break;
            }
        } catch (e) {}

        const msgsFiltradas = lerMsgs().filter((m) => !m.isNotification);
        const sliced = msgsFiltradas.slice(-lim);

        return sliced.map((m) => {
            const isMe = Boolean(m.id && m.id.fromMe);
            let authorName = isMe ? 'Você' : null;
            if (!isMe) {
                if (m.author) {
                    authorName = m.author;
                } else if (m.from) {
                    authorName = m.from;
                }
            }

            const mediaTypes = new Set(['image', 'video', 'sticker', 'audio', 'ptt']);
            const bodyStr = typeof m.body === 'string' ? m.body : '';
            const looksLikeBase64Thumb =
                bodyStr.length > 80 && (/^\/9j\//.test(bodyStr) || /^UklGR/.test(bodyStr) || /^iVBOR/.test(bodyStr));
            const cleanBody =
                mediaTypes.has(m.type) || looksLikeBase64Thumb
                    ? (m.caption || `[Mídia: ${m.type}]`)
                    : (bodyStr || m.caption || (m.type !== 'chat' ? `[Mídia: ${m.type}]` : ''));

            return {
                id: m.id ? m.id._serialized : null,
                fromMe: isMe,
                author: authorName || 'Outro',
                body: cleanBody,
                type: m.type,
                hasMedia: Boolean(
                    m.isMedia ||
                    m.type === 'image' ||
                    m.type === 'video' ||
                    m.type === 'audio' ||
                    m.type === 'document' ||
                    m.type === 'ptt'
                ),
                timestamp: m.t,
                date: new Date(m.t * 1000).toLocaleString('pt-BR')
            };
        });
    }, chatId, limit);
}

// Localiza chat por ID, número ou nome. Em modo strictForSend, recusa correspondências ambíguas.
async function encontrarChat(identificador, { strictForSend = false } = {}) {
    if (!identificador || typeof identificador !== 'string') return null;
    const raw = identificador.trim();
    if (!raw) return null;
    const busca = raw.toLowerCase();

    // Chat consigo mesmo ("me", "self", "você")
    if (busca === 'me' || busca === 'self' || busca === 'você' || busca === 'voce') {
        const myWid = client.info.wid._serialized;
        return {
            id: { _serialized: myWid, user: client.info.wid.user },
            name: client.info.pushname || 'Você',
            isGroup: false,
            sendMessage: (text, opt) => client.sendMessage(myWid, text, opt)
        };
    }

    const chats = await obterChatsSafe();

    const wrap = (found) => ({
        id: { _serialized: found.id, user: found.user },
        name: found.name,
        isGroup: found.isGroup,
        unreadCount: found.unreadCount,
        timestamp: found.timestamp,
        sendMessage: (text, opt) => client.sendMessage(found.id, text, opt)
    });

    // 1. Match exato por ID serializado (@c.us / @g.us) ou número exato
    const exactIdOrUser = chats.filter((c) => c.id === raw || c.user === raw);
    if (exactIdOrUser.length === 1) return wrap(exactIdOrUser[0]);
    if (exactIdOrUser.length > 1) {
        return {
            ambiguous: true,
            candidates: exactIdOrUser.map((c) => ({ id: c.id, name: c.name, isGroup: c.isGroup }))
        };
    }

    // 2. Match exato por nome (case-insensitive)
    const exactName = chats.filter((c) => c.name && c.name.toLowerCase() === busca);
    if (exactName.length === 1) return wrap(exactName[0]);
    if (exactName.length > 1) {
        return {
            ambiguous: true,
            candidates: exactName.map((c) => ({ id: c.id, name: c.name, isGroup: c.isGroup }))
        };
    }

    // 3. Match parcial por substring (única correspondência aceita; múltiplas retornam 409 no modo estrito)
    const partial = chats.filter((c) => c.name && c.name.toLowerCase().includes(busca));
    if (partial.length === 1) {
        return wrap(partial[0]);
    }
    if (partial.length > 1) {
        if (strictForSend) {
            return {
                ambiguous: true,
                candidates: partial.slice(0, 10).map((c) => ({ id: c.id, name: c.name, isGroup: c.isGroup }))
            };
        }
        return wrap(partial[0]);
    }

    return null;
}

// ----------------------------------------------------
// ROTAS DA API LOCAL (127.0.0.1 + Bearer Token)
// ----------------------------------------------------

// 1. Status da conexão
app.get('/status', (req, res) => {
    res.json({
        ready: isReady,
        loading: currentLoading,
        hasQr: Boolean(currentQr),
        info: clientInfo
            ? {
                  name: clientInfo.pushname,
                  phone: clientInfo.wid.user,
                  wid: clientInfo.wid._serialized
              }
            : null
    });
});

// 2. Chat consigo mesmo (Self Chat)
app.get('/self-messages', async (req, res) => {
    if (!isReady) return res.status(503).json({ error: 'WhatsApp ainda não está pronto.' });
    try {
        const limit = clampLimit(req.query.limit, 50, 500);
        const myWid = client.info.wid._serialized;
        const mensagens = await buscarMensagensChat(myWid, limit);

        res.json({
            chatName: client.info.pushname || 'Você',
            chatId: myWid,
            count: mensagens.length,
            messages: mensagens
        });
    } catch (err) {
        res.status(500).json(formatError(err));
    }
});

// 3. Listar conversas / pesquisar
app.get('/chats', async (req, res) => {
    if (!isReady) return res.status(503).json({ error: 'WhatsApp ainda não está pronto.' });

    try {
        const search = typeof req.query.search === 'string' ? req.query.search : '';
        const limit = clampLimit(req.query.limit, 30, 500);
        let chats = await obterChatsSafe();

        if (search) {
            const s = search.toLowerCase();
            chats = chats.filter(
                (c) => (c.name && c.name.toLowerCase().includes(s)) || (c.user && c.user.includes(s))
            );
        }

        const resultado = chats.slice(0, limit).map((c) => ({
            id: c.id,
            name: c.name || 'Sem Nome',
            isGroup: c.isGroup,
            unreadCount: c.unreadCount,
            timestamp: c.timestamp
        }));

        res.json(resultado);
    } catch (err) {
        res.status(500).json(formatError(err));
    }
});

// 4. Buscar mensagens de um chat
app.get('/messages', async (req, res) => {
    if (!isReady) return res.status(503).json({ error: 'WhatsApp ainda não está pronto.' });

    try {
        const chatQuery = typeof req.query.chat === 'string' ? req.query.chat : '';
        const search = typeof req.query.search === 'string' ? req.query.search : '';
        const limit = clampLimit(req.query.limit, 50, 5000);
        if (!chatQuery) return res.status(400).json({ error: 'Parâmetro "chat" obrigatório.' });

        const chat = await encontrarChat(chatQuery);
        if (!chat) return res.status(404).json({ error: `Chat "${chatQuery}" não encontrado.` });
        if (chat.ambiguous) {
            return res.status(409).json({
                error: `Mais de um chat encontrado para "${chatQuery}". Informe o ID exato.`,
                candidates: chat.candidates
            });
        }

        let mensagens = await buscarMensagensChat(chat.id._serialized, limit);

        if (search) {
            const s = search.toLowerCase();
            mensagens = mensagens.filter((m) => m.body && m.body.toLowerCase().includes(s));
        }

        res.json({
            chatName: chat.name,
            chatId: chat.id._serialized,
            count: mensagens.length,
            messages: mensagens
        });
    } catch (err) {
        res.status(500).json(formatError(err));
    }
});

// 5. Download sob demanda (mídias, áudios PTT e histórico textual para uma pasta alvo)
app.post('/download', async (req, res) => {
    if (!isReady) return res.status(503).json({ error: 'WhatsApp ainda não está pronto.' });
    if (!req.body || typeof req.body !== 'object') {
        return res.status(400).json({ error: 'Corpo JSON obrigatório.' });
    }

    try {
        const {
            chat: chatQuery,
            targetDir,
            types: rawTypes = ['all'],
            limit: rawLimit = 50,
            messageIds = null,
            includeText = true,
            search = null,
            transcribe = false
        } = req.body;

        if (typeof chatQuery !== 'string' || !chatQuery.trim()) {
            return res.status(400).json({ error: 'Parâmetro "chat" (string) obrigatório.' });
        }
        if (typeof targetDir !== 'string' || !targetDir.trim()) {
            return res.status(400).json({ error: 'Parâmetro "targetDir" (string) obrigatório.' });
        }
        if (!Array.isArray(rawTypes) || rawTypes.some((t) => typeof t !== 'string')) {
            return res.status(400).json({ error: 'Parâmetro "types" deve ser um array de strings.' });
        }
        if (messageIds !== null && (!Array.isArray(messageIds) || messageIds.some((id) => typeof id !== 'string'))) {
            return res.status(400).json({ error: 'Parâmetro "messageIds" deve ser null ou array de strings.' });
        }
        if (search !== null && typeof search !== 'string') {
            return res.status(400).json({ error: 'Parâmetro "search" deve ser string ou null.' });
        }

        const types = rawTypes.length > 0 ? rawTypes : ['all'];
        const limit = clampLimit(rawLimit, 50, 500);

        const pathCheck = validateAllowedPath(targetDir, { isRead: false });
        if (!pathCheck.ok) {
            return res.status(403).json({ error: pathCheck.error });
        }
        const resolvedTargetDir = pathCheck.resolvedPath;

        const chatObj = await encontrarChat(chatQuery);
        if (!chatObj) return res.status(404).json({ error: `Chat "${chatQuery}" não encontrado.` });
        if (chatObj.ambiguous) {
            return res.status(409).json({
                error: `Mais de um chat encontrado para "${chatQuery}". Informe o ID exato.`,
                candidates: chatObj.candidates
            });
        }

        if (!fs.existsSync(resolvedTargetDir)) {
            fs.mkdirSync(resolvedTargetDir, { recursive: true });
        }

        let chat = await client.getChatById(chatObj.id._serialized).catch(() => null);

        let mensagens = [];
        if (chat && typeof chat.fetchMessages === 'function') {
            mensagens = await chat.fetchMessages({ limit });
        } else {
            // Fallback via pupPage + WAWebDownloadManager (respeita filtros e gera historico_mensagens.txt)
            const rawDownloaded = await client.pupPage.evaluate(
                async (cId, lim, allowedTypes, filterIds, filterSearch) => {
                    const widFactory = window.require('WAWebWidFactory');
                    const wid = widFactory.createWid(cId);
                    let c = window.require('WAWebCollections').Chat.get(wid);
                    if (!c) {
                        const findAction = window.require('WAWebFindChatAction');
                        const res = await findAction.findOrCreateLatestChat(wid);
                        c = res?.chat;
                    }
                    if (!c) return { error: 'Chat não encontrado' };

                    try {
                        await window.require('WAWebChatLoadMessages').loadEarlierMsgs({ chat: c });
                    } catch (e) {}

                    const allMsgs = c.msgs ? c.msgs.getModelsArray() : [];
                    let msgs = allMsgs.filter((m) => !m.isNotification).slice(-lim);

                    if (Array.isArray(filterIds) && filterIds.length > 0) {
                        msgs = msgs.filter((m) => m.id && filterIds.includes(m.id._serialized));
                    }
                    if (filterSearch) {
                        const s = filterSearch.toLowerCase();
                        msgs = msgs.filter((m) => {
                            const txt = m.body || m.caption || '';
                            return txt.toLowerCase().includes(s);
                        });
                    }

                    const classify = (mt, type) => {
                        const mType = mt || (type === 'ptt' || type === 'audio' ? 'audio/ogg' : '');
                        if (mType.startsWith('audio/') || mType.includes('codecs=opus') || mType.includes('ogg')) return 'audio';
                        if (mType.startsWith('image/')) return 'image';
                        if (mType.startsWith('video/')) return 'video';
                        return 'document';
                    };

                    const items = [];
                    for (const m of msgs) {
                        const hasMedia = Boolean(
                            m.isMedia ||
                            m.type === 'image' ||
                            m.type === 'video' ||
                            m.type === 'audio' ||
                            m.type === 'document' ||
                            m.type === 'ptt'
                        );

                        let mediaData = null;
                        const categoria = hasMedia ? classify(m.mimetype, m.type) : null;
                        const shouldDownload =
                            hasMedia && (allowedTypes.includes('all') || allowedTypes.includes(categoria));

                        if (shouldDownload) {
                            try {
                                if (m.mediaData && m.mediaData.renderableUrl) {
                                    try {
                                        const blobRes = await fetch(m.mediaData.renderableUrl);
                                        const blob = await blobRes.blob();
                                        const reader = new FileReader();
                                        const base64Promise = new Promise((resolve) => {
                                            reader.onloadend = () => resolve(reader.result.split(',')[1]);
                                        });
                                        reader.readAsDataURL(blob);
                                        const b64 = await base64Promise;
                                        mediaData = { data: b64, mimetype: m.mimetype, filename: m.filename };
                                    } catch (eBlob) {}
                                }

                                if (!mediaData) {
                                    if (m.mediaData && m.mediaData.mediaStage !== 'RESOLVED') {
                                        try {
                                            await m.downloadMedia({ downloadEvenIfExpensive: true, rmrReason: 1 });
                                        } catch (eResolve) {}
                                    }

                                    const mockQpl = {
                                        addAnnotations: function () { return this; },
                                        addPoint: function () { return this; }
                                    };

                                    const downloadManager = window.require('WAWebDownloadManager').downloadManager;
                                    const decryptedMedia = await downloadManager.downloadAndMaybeDecrypt({
                                        directPath: m.directPath,
                                        encFilehash: m.encFilehash,
                                        filehash: m.filehash,
                                        mediaKey: m.mediaKey,
                                        mediaKeyTimestamp: m.mediaKeyTimestamp,
                                        type: m.type,
                                        mimetype:
                                            m.mimetype ||
                                            (m.type === 'image'
                                                ? 'image/jpeg'
                                                : m.type === 'video'
                                                ? 'video/mp4'
                                                : m.type === 'ptt' || m.type === 'audio'
                                                ? 'audio/ogg; codecs=opus'
                                                : 'application/octet-stream'),
                                        signal: new AbortController().signal,
                                        downloadQpl: mockQpl
                                    });

                                    if (decryptedMedia) {
                                        const b64 = await window.WWebJS.arrayBufferToBase64Async(decryptedMedia);
                                        mediaData = { data: b64, mimetype: m.mimetype, filename: m.filename };
                                    }
                                }
                            } catch (e) {}
                        }

                        items.push({
                            id: m.id ? m.id._serialized : null,
                            timestamp: m.t,
                            type: m.type,
                            body: m.body || m.caption || '',
                            mimetype:
                                m.mimetype || (m.type === 'ptt' || m.type === 'audio' ? 'audio/ogg; codecs=opus' : null),
                            fromMe: Boolean(m.id && m.id.fromMe),
                            author: m.author || m.from,
                            mediaData
                        });
                    }
                    return { items };
                },
                chatObj.id._serialized,
                limit,
                types,
                messageIds,
                search
            );

            if (rawDownloaded && rawDownloaded.error) {
                return res.status(404).json({ error: rawDownloaded.error });
            }

            const arquivosBaixados = [];
            const linhasTexto = [];

            for (const item of (rawDownloaded && rawDownloaded.items) || []) {
                const dataStr = new Date(item.timestamp * 1000).toLocaleString('pt-BR');
                const remetente = item.fromMe ? 'Você' : item.author || 'Outro';

                if (item.body) {
                    linhasTexto.push(`[${dataStr}] [${remetente}]: ${item.body}`);
                }

                if (item.mediaData && item.mediaData.data) {
                    const categoria = classificarTipo(
                        item.mimetype ||
                            (item.mediaData && item.mediaData.mimetype) ||
                            (item.type === 'ptt' ? 'audio/ogg' : null)
                    );
                    let ext = mime.extension(item.mimetype) || 'bin';
                    if (
                        item.mimetype === 'audio/ogg; codecs=opus' ||
                        (item.mimetype && item.mimetype.includes('opus')) ||
                        item.type === 'ptt'
                    ) {
                        ext = 'ogg';
                    }

                    const tsFormatado = new Date(item.timestamp * 1000).toISOString().replace(/[:.]/g, '-');
                    const rawFilename =
                        item.mediaData.filename ||
                        `${tsFormatado}_${(item.id || '').slice(-12) || Math.random().toString(36).slice(2, 8)}.${ext}`;
                    const nomeArquivo = sanitizarNome(rawFilename, ext);
                    const caminhoCompleto = gerarCaminhoUnico(resolvedTargetDir, nomeArquivo);
                    const finalName = path.basename(caminhoCompleto);

                    writeFileNoSymlink(caminhoCompleto, Buffer.from(item.mediaData.data, 'base64'));

                    const fileEntry = {
                        filename: finalName,
                        type: categoria,
                        mimetype: item.mimetype,
                        path: caminhoCompleto,
                        messageId: item.id,
                        date: dataStr
                    };
                    if (transcribe === true && categoria === 'audio') {
                        fileEntry.transcription = await transcribeAudioFile(caminhoCompleto);
                    }
                    arquivosBaixados.push(fileEntry);

                    linhasTexto.push(`[${dataStr}] [${remetente}] [ARQUIVO BAIXADO]: ${finalName}`);
                }
            }

            let caminhoHistorico = null;
            if (includeText && linhasTexto.length > 0) {
                caminhoHistorico = gerarCaminhoUnico(resolvedTargetDir, 'historico_mensagens.txt');
                writeFileNoSymlink(caminhoHistorico, linhasTexto.join('\n') + '\n', 'utf-8');
            }

            return res.json({
                success: true,
                chatName: chatObj.name,
                targetDir: resolvedTargetDir,
                totalMessagesProcessed: ((rawDownloaded && rawDownloaded.items) || []).length,
                mediaDownloadedCount: arquivosBaixados.length,
                files: arquivosBaixados,
                historyFile: caminhoHistorico
            });
        }

        if (Array.isArray(messageIds) && messageIds.length > 0) {
            mensagens = mensagens.filter((m) => messageIds.includes(m.id._serialized));
        }

        if (search) {
            const s = search.toLowerCase();
            mensagens = mensagens.filter((m) => m.body && m.body.toLowerCase().includes(s));
        }

        const arquivosBaixados = [];
        const linhasTexto = [];

        for (const msg of mensagens) {
            const dataStr = new Date(msg.timestamp * 1000).toLocaleString('pt-BR');
            const remetente = msg.fromMe ? 'Você' : msg.author || msg.from;

            if (msg.body) {
                linhasTexto.push(`[${dataStr}] [${remetente}]: ${msg.body}`);
            }

            if (msg.hasMedia) {
                const preCategoria = classificarTipo(msg.type === 'ptt' || msg.type === 'audio' ? 'audio/ogg' : (msg.type === 'image' ? 'image/jpeg' : (msg.type === 'video' ? 'video/mp4' : 'application/octet-stream')));
                if (!types.includes('all') && !types.includes(preCategoria)) {
                    continue;
                }

                try {
                    const media = await msg.downloadMedia();
                    if (media && media.data) {
                        const categoria = classificarTipo(media.mimetype || (msg.type === 'ptt' ? 'audio/ogg' : null));
                        const tipoPermitido = types.includes('all') || types.includes(categoria);
                        if (tipoPermitido) {
                            let ext = mime.extension(media.mimetype) || 'bin';
                            if (
                                media.mimetype === 'audio/ogg; codecs=opus' ||
                                (media.mimetype && media.mimetype.includes('opus')) ||
                                msg.type === 'ptt'
                            ) {
                                ext = 'ogg';
                            }

                            const tsFormatado = new Date(msg.timestamp * 1000).toISOString().replace(/[:.]/g, '-');
                            const rawFilename = media.filename || `${tsFormatado}_${msg.id.id.substring(0, 8)}.${ext}`;
                            const nomeArquivo = sanitizarNome(rawFilename, ext);
                            const caminhoCompleto = gerarCaminhoUnico(resolvedTargetDir, nomeArquivo);
                            const finalName = path.basename(caminhoCompleto);

                            writeFileNoSymlink(caminhoCompleto, Buffer.from(media.data, 'base64'));

                            const fileEntry = {
                                filename: finalName,
                                type: categoria,
                                mimetype: media.mimetype,
                                path: caminhoCompleto,
                                messageId: msg.id._serialized,
                                date: dataStr
                            };
                            if (transcribe === true && categoria === 'audio') {
                                fileEntry.transcription = await transcribeAudioFile(caminhoCompleto);
                            }
                            arquivosBaixados.push(fileEntry);

                            linhasTexto.push(`[${dataStr}] [${remetente}] [ARQUIVO BAIXADO]: ${finalName}`);
                        }
                    }
                } catch (midiaErr) {
                    console.error(chalk.red(`Falha ao baixar mídia da mensagem ${msg.id.id}: ${midiaErr.message}`));
                }
            }
        }

        let caminhoHistorico = null;
        if (includeText && linhasTexto.length > 0) {
            caminhoHistorico = gerarCaminhoUnico(resolvedTargetDir, 'historico_mensagens.txt');
            writeFileNoSymlink(caminhoHistorico, linhasTexto.join('\n') + '\n', 'utf-8');
        }

        res.json({
            success: true,
            chatName: chat ? chat.name : chatObj.name,
            targetDir: resolvedTargetDir,
            totalMessagesProcessed: mensagens.length,
            mediaDownloadedCount: arquivosBaixados.length,
            files: arquivosBaixados,
            historyFile: caminhoHistorico
        });
    } catch (err) {
        res.status(500).json(formatError(err));
    }
});

// 6. Enviar mensagem de texto (ou resposta citada)
app.post('/send-message', async (req, res) => {
    if (!isReady) return res.status(503).json({ error: 'WhatsApp ainda não está pronto.' });
    if (!req.body || typeof req.body !== 'object') {
        return res.status(400).json({ error: 'Corpo JSON obrigatório.' });
    }

    try {
        const { to, text, replyTo } = req.body;
        if (typeof to !== 'string' || !to.trim() || typeof text !== 'string' || !text.trim()) {
            return res.status(400).json({ error: 'Campos "to" e "text" (strings não vazias) são obrigatórios.' });
        }
        if (replyTo !== undefined && replyTo !== null && typeof replyTo !== 'string') {
            return res.status(400).json({ error: 'Campo "replyTo" deve ser string.' });
        }

        const chat = await encontrarChat(to, { strictForSend: true });
        if (!chat) {
            return res.status(404).json({ error: `Destinatário "${to}" não encontrado.` });
        }
        if (chat.ambiguous) {
            return res.status(409).json({
                error: `Destinatário "${to}" é ambíguo (${chat.candidates.length} correspondências). Use o ID exato do chat.`,
                candidates: chat.candidates
            });
        }

        const policy = checkSendPolicy(chat.name, chat.id._serialized);
        if (!policy.allowed) {
            return res.status(403).json({ error: policy.error });
        }

        if (SAFE_SEND_MODE === 'draft_only') {
            return res.json({
                success: true,
                dryRun: true,
                mode: 'draft_only',
                chatName: chat.name,
                chatId: chat.id._serialized,
                text,
                replyTo: replyTo || null
            });
        }

        const options = {};
        if (replyTo) {
            options.quotedMessageId = replyTo;
        }

        const sentMsg = await chat.sendMessage(text, options);
        res.json({
            success: true,
            chatName: chat.name,
            chatId: chat.id._serialized,
            messageId: sentMsg && sentMsg.id ? sentMsg.id._serialized : 'sent',
            timestamp: sentMsg && sentMsg.timestamp ? sentMsg.timestamp : Math.floor(Date.now() / 1000),
            text
        });
    } catch (err) {
        res.status(500).json(formatError(err));
    }
});

// 7. Enviar mídia ou áudio como mensagem de voz (PTT)
app.post('/send-media', async (req, res) => {
    if (!isReady) return res.status(503).json({ error: 'WhatsApp ainda não está pronto.' });
    if (!req.body || typeof req.body !== 'object') {
        return res.status(400).json({ error: 'Corpo JSON obrigatório.' });
    }

    try {
        const { to, filePath, caption, asVoice } = req.body;
        if (typeof to !== 'string' || !to.trim() || typeof filePath !== 'string' || !filePath.trim()) {
            return res.status(400).json({ error: 'Campos "to" e "filePath" (strings não vazias) são obrigatórios.' });
        }
        if (caption !== undefined && caption !== null && typeof caption !== 'string') {
            return res.status(400).json({ error: 'Campo "caption" deve ser string.' });
        }
        if (asVoice !== undefined && typeof asVoice !== 'boolean') {
            return res.status(400).json({ error: 'Campo "asVoice" deve ser boolean (true/false).' });
        }

        const pathCheck = validateAllowedPath(filePath, { isRead: true });
        if (!pathCheck.ok) {
            return res.status(403).json({ error: pathCheck.error });
        }
        const resolvedFile = pathCheck.resolvedPath;

        if (!fs.existsSync(resolvedFile) || !fs.statSync(resolvedFile).isFile()) {
            return res.status(404).json({ error: `Arquivo não encontrado: "${resolvedFile}".` });
        }

        const chat = await encontrarChat(to, { strictForSend: true });
        if (!chat) {
            return res.status(404).json({ error: `Destinatário "${to}" não encontrado.` });
        }
        if (chat.ambiguous) {
            return res.status(409).json({
                error: `Destinatário "${to}" é ambíguo (${chat.candidates.length} correspondências). Use o ID exato do chat.`,
                candidates: chat.candidates
            });
        }

        const policy = checkSendPolicy(chat.name, chat.id._serialized);
        if (!policy.allowed) {
            return res.status(403).json({ error: policy.error });
        }

        if (SAFE_SEND_MODE === 'draft_only') {
            return res.json({
                success: true,
                dryRun: true,
                mode: 'draft_only',
                chatName: chat.name,
                chatId: chat.id._serialized,
                filePath: resolvedFile,
                caption: caption || '',
                asVoice: asVoice === true
            });
        }

        const media = MessageMedia.fromFilePath(resolvedFile);
        const options = {};
        if (caption) options.caption = caption;
        if (asVoice === true) options.sendAudioAsVoice = true;

        const sentMsg = await client.sendMessage(chat.id._serialized, media, options);
        res.json({
            success: true,
            chatName: chat.name,
            chatId: chat.id._serialized,
            messageId: sentMsg && sentMsg.id ? sentMsg.id._serialized : 'sent'
        });
    } catch (err) {
        res.status(500).json(formatError(err));
    }
});

// 8. Resumo das últimas N horas (padrão 24h, máx 168h) e mensagens não lidas
app.get('/daily-summary', async (req, res) => {
    if (!isReady) return res.status(503).json({ error: 'WhatsApp ainda não está pronto.' });

    try {
        const hours = clampLimit(req.query.hours, 24, 168);
        const agora = new Date();
        const agoraTs = Math.floor(agora.getTime() / 1000);
        const inicioJanela = agoraTs - hours * 3600;

        const chats = await obterChatsSafe();
        const chatsCandidatos = chats.filter((c) => c.timestamp >= inicioJanela || c.unreadCount > 0);
        chatsCandidatos.sort((a, b) => b.timestamp - a.timestamp);

        const chatsAtivosHoje = [];
        const limiteChats = Math.min(chatsCandidatos.length, 50);

        for (let i = 0; i < limiteChats; i++) {
            const chat = chatsCandidatos[i];
            try {
                const msgs = await buscarMensagensChat(chat.id, 25);
                const msgsJanela = msgs.filter((m) => m.timestamp >= inicioJanela);

                if (msgsJanela.length > 0 || chat.unreadCount > 0) {
                    chatsAtivosHoje.push({
                        id: chat.id,
                        name: chat.name || 'Sem Nome',
                        isGroup: chat.isGroup,
                        unreadCount: chat.unreadCount,
                        totalMensagensJanela: msgsJanela.length,
                        totalMensagens24h: msgsJanela.length,
                        mensagens: (msgsJanela.length > 0 ? msgsJanela : msgs.slice(-5)).map((m) => ({
                            id: m.id,
                            fromMe: m.fromMe,
                            author: m.author,
                            body: m.body,
                            hasMedia: m.hasMedia,
                            type: m.type,
                            date: m.date,
                            timestamp: m.timestamp
                        }))
                    });
                }
            } catch (e) {
                // Ignora erro pontual em chat individual para não abortar o resumo
            }
        }

        res.json({
            date: agora.toLocaleDateString('pt-BR'),
            hours,
            timestamp: agoraTs,
            totalChatsComAtividade: chatsAtivosHoje.length,
            chats: chatsAtivosHoje
        });
    } catch (err) {
        res.status(500).json(formatError(err));
    }
});

// 9. Criar e enviar enquete (Poll)
app.post('/send-poll', async (req, res) => {
    if (!isReady) return res.status(503).json({ error: 'WhatsApp ainda não está pronto.' });
    if (!req.body || typeof req.body !== 'object') {
        return res.status(400).json({ error: 'Corpo JSON obrigatório.' });
    }

    try {
        const { to, question, options: pollOptions, allowMultipleAnswers = false } = req.body;
        if (typeof to !== 'string' || !to.trim() || typeof question !== 'string' || !question.trim()) {
            return res.status(400).json({ error: 'Campos "to" e "question" (strings) são obrigatórios.' });
        }
        if (!Array.isArray(pollOptions) || pollOptions.length < 2 || pollOptions.length > 12 || pollOptions.some((o) => typeof o !== 'string' || !o.trim())) {
            return res.status(400).json({ error: 'Campo "options" deve ser um array de 2 a 12 strings não vazias.' });
        }
        if (typeof allowMultipleAnswers !== 'boolean') {
            return res.status(400).json({ error: 'Campo "allowMultipleAnswers" deve ser boolean.' });
        }

        const chat = await encontrarChat(to, { strictForSend: true });
        if (!chat) return res.status(404).json({ error: `Destinatário "${to}" não encontrado.` });
        if (chat.ambiguous) {
            return res.status(409).json({
                error: `Destinatário "${to}" é ambíguo (${chat.candidates.length} correspondências). Use o ID exato do chat.`,
                candidates: chat.candidates
            });
        }

        const policy = checkSendPolicy(chat.name, chat.id._serialized);
        if (!policy.allowed) return res.status(403).json({ error: policy.error });

        if (SAFE_SEND_MODE === 'draft_only') {
            return res.json({
                success: true,
                dryRun: true,
                mode: 'draft_only',
                chatName: chat.name,
                chatId: chat.id._serialized,
                question,
                options: pollOptions,
                allowMultipleAnswers
            });
        }

        const poll = new Poll(question, pollOptions, { allowMultipleAnswers });
        const sentMsg = await client.sendMessage(chat.id._serialized, poll);
        res.json({
            success: true,
            chatName: chat.name,
            chatId: chat.id._serialized,
            messageId: sentMsg && sentMsg.id ? sentMsg.id._serialized : 'sent'
        });
    } catch (err) {
        res.status(500).json(formatError(err));
    }
});

// 10. Reagir a uma mensagem com emoji
app.post('/react', async (req, res) => {
    if (!isReady) return res.status(503).json({ error: 'WhatsApp ainda não está pronto.' });
    if (!req.body || typeof req.body !== 'object') {
        return res.status(400).json({ error: 'Corpo JSON obrigatório.' });
    }

    try {
        const { chat: chatQuery, messageId, emoji } = req.body;
        if (typeof chatQuery !== 'string' || !chatQuery.trim() || typeof messageId !== 'string' || !messageId.trim() || typeof emoji !== 'string') {
            return res.status(400).json({ error: 'Campos "chat", "messageId" e "emoji" (strings) são obrigatórios.' });
        }

        const chat = await encontrarChat(chatQuery, { strictForSend: true });
        if (!chat) return res.status(404).json({ error: `Chat "${chatQuery}" não encontrado.` });
        if (chat.ambiguous) {
            return res.status(409).json({ error: 'Chat ambíguo. Informe o ID exato.', candidates: chat.candidates });
        }

        const policy = checkSendPolicy(chat.name, chat.id._serialized);
        if (!policy.allowed) return res.status(403).json({ error: policy.error });

        if (SAFE_SEND_MODE === 'draft_only') {
            return res.json({ success: true, dryRun: true, mode: 'draft_only', action: 'react', chatId: chat.id._serialized, messageId, emoji });
        }

        const msg = await encontrarMensagem(chat.id._serialized, messageId);
        if (!msg) return res.status(404).json({ error: `Mensagem "${messageId}" não encontrada no chat.` });

        await msg.react(emoji);
        res.json({ success: true, chatId: chat.id._serialized, messageId, emoji });
    } catch (err) {
        res.status(500).json(formatError(err));
    }
});

// 11. Editar mensagem própria
app.post('/edit-message', async (req, res) => {
    if (!isReady) return res.status(503).json({ error: 'WhatsApp ainda não está pronto.' });
    if (!req.body || typeof req.body !== 'object') {
        return res.status(400).json({ error: 'Corpo JSON obrigatório.' });
    }

    try {
        const { chat: chatQuery, messageId, text } = req.body;
        if (typeof chatQuery !== 'string' || !chatQuery.trim() || typeof messageId !== 'string' || !messageId.trim() || typeof text !== 'string' || !text.trim()) {
            return res.status(400).json({ error: 'Campos "chat", "messageId" e "text" são obrigatórios.' });
        }

        const chat = await encontrarChat(chatQuery, { strictForSend: true });
        if (!chat) return res.status(404).json({ error: `Chat "${chatQuery}" não encontrado.` });
        if (chat.ambiguous) {
            return res.status(409).json({ error: 'Chat ambíguo. Informe o ID exato.', candidates: chat.candidates });
        }

        const policy = checkSendPolicy(chat.name, chat.id._serialized);
        if (!policy.allowed) return res.status(403).json({ error: policy.error });

        if (SAFE_SEND_MODE === 'draft_only') {
            return res.json({ success: true, dryRun: true, mode: 'draft_only', action: 'edit', chatId: chat.id._serialized, messageId, text });
        }

        const msg = await encontrarMensagem(chat.id._serialized, messageId);
        if (!msg) return res.status(404).json({ error: `Mensagem "${messageId}" não encontrada.` });
        if (!msg.fromMe) return res.status(403).json({ error: 'Apenas mensagens enviadas por você podem ser editadas.' });

        const edited = await msg.edit(text);
        if (!edited) return res.status(400).json({ error: 'O WhatsApp recusou a edição desta mensagem (tempo limite ou tipo não suportado).' });
        res.json({ success: true, chatId: chat.id._serialized, messageId, text });
    } catch (err) {
        res.status(500).json(formatError(err));
    }
});

// 12. Apagar mensagem (localmente ou para todos)
app.post('/delete-message', async (req, res) => {
    if (!isReady) return res.status(503).json({ error: 'WhatsApp ainda não está pronto.' });
    if (!req.body || typeof req.body !== 'object') {
        return res.status(400).json({ error: 'Corpo JSON obrigatório.' });
    }

    try {
        const { chat: chatQuery, messageId, everyone = false } = req.body;
        if (typeof chatQuery !== 'string' || !chatQuery.trim() || typeof messageId !== 'string' || !messageId.trim()) {
            return res.status(400).json({ error: 'Campos "chat" e "messageId" são obrigatórios.' });
        }
        if (typeof everyone !== 'boolean') {
            return res.status(400).json({ error: 'Campo "everyone" deve ser boolean.' });
        }

        const chat = await encontrarChat(chatQuery, { strictForSend: true });
        if (!chat) return res.status(404).json({ error: `Chat "${chatQuery}" não encontrado.` });
        if (chat.ambiguous) {
            return res.status(409).json({ error: 'Chat ambíguo. Informe o ID exato.', candidates: chat.candidates });
        }

        const policy = checkSendPolicy(chat.name, chat.id._serialized);
        if (!policy.allowed) return res.status(403).json({ error: policy.error });

        if (SAFE_SEND_MODE === 'draft_only') {
            return res.json({ success: true, dryRun: true, mode: 'draft_only', action: 'delete', chatId: chat.id._serialized, messageId, everyone });
        }

        const msg = await encontrarMensagem(chat.id._serialized, messageId);
        if (!msg) return res.status(404).json({ error: `Mensagem "${messageId}" não encontrada.` });

        await msg.delete(everyone);
        res.json({ success: true, chatId: chat.id._serialized, messageId, requestedEveryone: everyone });
    } catch (err) {
        res.status(500).json(formatError(err));
    }
});

// 13. Marcar conversa como lida
app.post('/mark-read', async (req, res) => {
    if (!isReady) return res.status(503).json({ error: 'WhatsApp ainda não está pronto.' });
    if (!req.body || typeof req.body !== 'object') {
        return res.status(400).json({ error: 'Corpo JSON obrigatório.' });
    }

    try {
        const { chat: chatQuery } = req.body;
        if (typeof chatQuery !== 'string' || !chatQuery.trim()) {
            return res.status(400).json({ error: 'Campo "chat" obrigatório.' });
        }

        const chatObj = await encontrarChat(chatQuery, { strictForSend: true });
        if (!chatObj) return res.status(404).json({ error: `Chat "${chatQuery}" não encontrado.` });
        if (chatObj.ambiguous) {
            return res.status(409).json({ error: 'Chat ambíguo. Informe o ID exato.', candidates: chatObj.candidates });
        }

        const policy = checkSendPolicy(chatObj.name, chatObj.id._serialized);
        if (!policy.allowed) return res.status(403).json({ error: policy.error });

        if (SAFE_SEND_MODE === 'draft_only') {
            return res.json({ success: true, dryRun: true, mode: 'draft_only', action: 'mark-read', chatName: chatObj.name, chatId: chatObj.id._serialized });
        }

        const chat = await client.getChatById(chatObj.id._serialized);
        await chat.sendSeen();
        res.json({ success: true, chatName: chatObj.name, chatId: chatObj.id._serialized });
    } catch (err) {
        res.status(500).json(formatError(err));
    }
});

// Rota de diagnóstico opcional (apenas quando DEBUG=true)
if (DEBUG) {
    app.get('/debug-chats', async (req, res) => {
        if (!isReady) return res.status(503).json({ error: 'WhatsApp ainda não está pronto.' });
        try {
            const chats = await obterChatsSafe();
            res.json({ totalChats: chats.length, chats: chats.slice(0, 50) });
        } catch (err) {
            res.status(500).json(formatError(err));
        }
    });
}

// Encerramento limpo (fecha HTTP com timeout e destrói cliente Chromium sem duplicidade)
async function shutdown(signal, exitCode = 0) {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(chalk.yellow(`\n[STATUS] Sinal ${signal} recebido. Encerrando WhatsApp Agent Bridge...`));

    const forceExitTimer = setTimeout(() => {
        console.error(chalk.red('[AVISO] Tempo limite de encerramento atingido. Forçando saída.'));
        process.exit(exitCode || 1);
    }, 8000);
    forceExitTimer.unref();

    try {
        if (httpServer) {
            if (typeof httpServer.closeIdleConnections === 'function') {
                httpServer.closeIdleConnections();
            }
            await new Promise((resolve) => httpServer.close(resolve));
        }
    } catch (e) {}

    try {
        await client.destroy();
    } catch (e) {}

    clearTimeout(forceExitTimer);
    process.exit(exitCode);
}

process.on('SIGINT', () => shutdown('SIGINT', 0));
process.on('SIGTERM', () => shutdown('SIGTERM', 0));

process.on('uncaughtException', (err) => {
    console.error(chalk.red('[UNCAUGHT EXCEPTION]'), err);
    shutdown('uncaughtException', 1);
});

process.on('unhandledRejection', (reason) => {
    console.error(chalk.yellow('[UNHANDLED REJECTION]'), reason);
});

// Inicia o servidor HTTP exclusivamente em localhost (127.0.0.1)
httpServer = app.listen(PORT, HOST, () => {
    console.log(chalk.gray(`Iniciando cliente WhatsApp... Servidor local em http://${HOST}:${PORT}`));
    client.initialize().catch((err) => {
        console.error(chalk.red('[ERRO] Falha ao inicializar o cliente WhatsApp:'), err.message || err);
        shutdown('init_failure', 1);
    });
});
