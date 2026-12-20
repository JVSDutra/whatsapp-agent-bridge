const fs = require('fs');
const path = require('path');

// Carrega .env local se existir (sem sobrescrever variáveis do ambiente)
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

const BOOLEAN_FLAGS = new Set(['voice', 'asVoice', 'help', 'transcribe', 'multi', 'everyone']);

function resolveBridgeToken() {
    const envToken = (process.env.BRIDGE_TOKEN || '').trim();
    if (envToken) return envToken;
    if (fs.existsSync(TOKEN_FILE)) {
        const fileToken = fs.readFileSync(TOKEN_FILE, 'utf-8').trim();
        if (fileToken) return fileToken;
    }
    return '';
}

function parseArgs() {
    const rawArgs = process.argv.slice(2);
    const command = rawArgs[0];
    const options = {};

    for (let i = 1; i < rawArgs.length; i++) {
        const arg = rawArgs[i];
        if (arg.startsWith('--')) {
            const withoutPrefix = arg.slice(2);
            const eqIdx = withoutPrefix.indexOf('=');
            if (eqIdx !== -1) {
                const key = withoutPrefix.slice(0, eqIdx);
                const val = withoutPrefix.slice(eqIdx + 1);
                if (BOOLEAN_FLAGS.has(key)) {
                    options[key] = val === 'true';
                } else {
                    options[key] = val;
                }
                continue;
            }

            const key = withoutPrefix;
            if (BOOLEAN_FLAGS.has(key)) {
                const nextVal = rawArgs[i + 1];
                if (nextVal === 'true' || nextVal === 'false') {
                    options[key] = nextVal === 'true';
                    i++;
                } else {
                    options[key] = true;
                }
            } else {
                const nextVal = rawArgs[i + 1];
                if (nextVal === undefined) {
                    throw new Error(`A opção "--${key}" exige um valor.`);
                }
                options[key] = nextVal;
                i++;
            }
        } else if (!options._extra) {
            options._extra = arg;
        }
    }

    return { command, options };
}

function isConnRefused(err) {
    if (!err) return false;
    if (err.code === 'ECONNREFUSED') return true;
    if (err.cause) {
        if (err.cause.code === 'ECONNREFUSED') return true;
        if (Array.isArray(err.cause.errors)) {
            return err.cause.errors.some((e) => e && e.code === 'ECONNREFUSED');
        }
    }
    return false;
}

async function apiRequest(endpoint, method = 'GET', body = null, timeoutMs = REQUEST_TIMEOUT_MS) {
    try {
        const url = `${BASE_URL}${endpoint}`;
        const token = resolveBridgeToken();
        const headers = { 'Content-Type': 'application/json' };
        if (token) {
            headers.Authorization = `Bearer ${token}`;
        }

        const config = {
            method,
            headers,
            signal: AbortSignal.timeout(timeoutMs)
        };
        if (body) {
            config.body = JSON.stringify(body);
        }

        const res = await fetch(url, config);
        const text = await res.text();
        let data;
        try {
            data = JSON.parse(text);
        } catch {
            throw new Error(`Resposta inesperada do servidor (HTTP ${res.status}): ${text.slice(0, 200)}`);
        }

        if (!res.ok) {
            if (res.status === 409 && Array.isArray(data.candidates)) {
                console.error(JSON.stringify(data, null, 2));
                process.exit(2);
            }
            throw new Error(data.error || `Erro HTTP ${res.status}`);
        }
        return data;
    } catch (err) {
        if (isConnRefused(err)) {
            console.error(`ERRO: O servidor WhatsApp Agent Bridge não está rodando em ${BASE_URL}.`);
            console.error('Inicie o servidor primeiro executando "npm start", "start.bat" (Windows) ou "./start.sh" (Linux/macOS).');
            process.exit(1);
        }
        if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
            console.error(`ERRO: Tempo limite (${REQUEST_TIMEOUT_MS / 1000}s) excedido ao comunicar com ${BASE_URL}.`);
            process.exit(1);
        }
        throw err;
    }
}

function printHelp() {
    console.log(`
Comandos do WhatsApp Agent Bridge CLI (${BASE_URL}):

  node cli.js status
      Verifica se o servidor e a sessão do WhatsApp estão prontos.

  node cli.js chats [termo_de_busca] [--limit 30]
      Lista conversas e grupos recentes ou filtra por nome/número.

  node cli.js messages --chat "NomeOuID" [--limit 50] [--search "termo"]
      Lê as últimas mensagens de uma conversa (use "me" para o chat consigo mesmo).

  node cli.js download --chat "NomeOuID" --target "./destino" [--types audio,image,video,document] [--limit 50] [--search "palavra"] [--includeText false] [--transcribe]
      Baixa mídias sob demanda, exporta historico_mensagens.txt e (opcional) transcreve áudios com TRANSCRIBE_BIN.

  node cli.js send --to "IDouNomeUnico" --text "Mensagem" [--replyTo MESSAGE_ID]
      Envia uma mensagem de texto (retorna código 2 + lista de candidatos se o destinatário for ambíguo).

  node cli.js send-media --to "IDouNomeUnico" --file "./arquivo.ogg" [--caption "Legenda"] [--voice]
      Envia arquivo, imagem, vídeo ou áudio (use --voice para enviar como nota de voz PTT).

  node cli.js poll --to "IDouNomeUnico" --question "Pergunta?" --options "Opcao 1,Opcao 2" [--multi]
      Cria e envia uma enquete para um contato ou grupo.

  node cli.js react --chat "IDouNomeUnico" --messageId "MESSAGE_ID" --emoji "👍"
      Reage a uma mensagem específica com emoji (use "" para remover reação).

  node cli.js edit --chat "IDouNomeUnico" --messageId "MESSAGE_ID" --text "Novo texto"
      Edita uma mensagem enviada por você.

  node cli.js delete --chat "IDouNomeUnico" --messageId "MESSAGE_ID" [--everyone]
      Apaga uma mensagem (use --everyone para apagar para todos).

  node cli.js mark-read --chat "IDouNomeUnico"
      Marca uma conversa como lida.

  node cli.js summary [--hours 24]
      Gera o resumo JSON das conversas ativas nas últimas N horas (padrão 24h, máx 168h) e mensagens não lidas.
`);
}

async function main() {
    const { command, options } = parseArgs();

    if (!command || command === 'help' || command === '--help' || command === '-h') {
        printHelp();
        return;
    }

    switch (command) {
        case 'status': {
            const data = await apiRequest('/status');
            console.log(JSON.stringify(data, null, 2));
            break;
        }

        case 'chats': {
            const query = options.search || options._extra || '';
            const limit = options.limit || '30';
            const data = await apiRequest(
                `/chats?search=${encodeURIComponent(query)}&limit=${encodeURIComponent(limit)}`
            );
            console.log(JSON.stringify(data, null, 2));
            break;
        }

        case 'messages': {
            const chat = options.chat || options._extra;
            if (!chat || typeof chat !== 'string') {
                console.error('Uso: node cli.js messages --chat "NomeOuID" [--limit 50] [--search "termo"]');
                process.exit(1);
            }
            const limit = options.limit || '50';
            const search = options.search || '';
            const data = await apiRequest(
                `/messages?chat=${encodeURIComponent(chat)}&limit=${encodeURIComponent(limit)}&search=${encodeURIComponent(search)}`
            );
            console.log(JSON.stringify(data, null, 2));
            break;
        }

        case 'download': {
            const chat = options.chat || options._extra;
            const targetDir = options.target || options.dest;

            if (!chat || !targetDir || typeof chat !== 'string' || typeof targetDir !== 'string') {
                console.error(
                    'Uso: node cli.js download --chat "NomeOuID" --target "./destino" [--types audio,image] [--limit 50] [--search "palavra"]'
                );
                process.exit(1);
            }

            const types = options.types ? String(options.types).split(',').map((t) => t.trim()).filter(Boolean) : ['all'];
            const limit = parseInt(options.limit || '50', 10);
            const search = options.search || null;
            const includeText = options.includeText !== 'false';
            const transcribe = options.transcribe === true;

            const payload = {
                chat,
                targetDir: path.resolve(targetDir),
                types,
                limit,
                search,
                includeText,
                transcribe
            };

            const data = await apiRequest('/download', 'POST', payload, transcribe ? 180000 : REQUEST_TIMEOUT_MS);
            console.log(JSON.stringify(data, null, 2));
            break;
        }

        case 'send': {
            const to = options.to || options.chat || options._extra;
            const text = options.text || options.msg;
            const replyTo = options.replyTo;

            if (!to || !text || typeof to !== 'string' || typeof text !== 'string') {
                console.error('Uso: node cli.js send --to "IDouNomeUnico" --text "Mensagem aqui" [--replyTo ID]');
                process.exit(1);
            }

            const data = await apiRequest('/send-message', 'POST', { to, text, replyTo });
            console.log(JSON.stringify(data, null, 2));
            break;
        }

        case 'send-media': {
            const to = options.to || options.chat || options._extra;
            const filePath = options.file || options.path;
            const caption = options.caption || '';
            const asVoice = options.voice === true || options.asVoice === true;

            if (!to || !filePath || typeof to !== 'string' || typeof filePath !== 'string') {
                console.error(
                    'Uso: node cli.js send-media --to "IDouNomeUnico" --file "./arquivo.jpg" [--caption "texto"] [--voice]'
                );
                process.exit(1);
            }

            const data = await apiRequest('/send-media', 'POST', {
                to,
                filePath: path.resolve(filePath),
                caption,
                asVoice
            });
            console.log(JSON.stringify(data, null, 2));
            break;
        }

        case 'poll': {
            const to = options.to || options.chat || options._extra;
            const question = options.question || options.q;
            const rawOpts = options.options || '';
            const pollOptions = String(rawOpts).split(',').map((s) => s.trim()).filter(Boolean);
            const allowMultipleAnswers = options.multi === true;

            if (!to || !question || pollOptions.length < 2) {
                console.error('Uso: node cli.js poll --to "IDouNomeUnico" --question "Pergunta?" --options "A,B,C" [--multi]');
                process.exit(1);
            }

            const data = await apiRequest('/send-poll', 'POST', {
                to,
                question,
                options: pollOptions,
                allowMultipleAnswers
            });
            console.log(JSON.stringify(data, null, 2));
            break;
        }

        case 'react': {
            const chat = options.chat || options.to || options._extra;
            const messageId = options.messageId || options.id;
            const emoji = options.emoji !== undefined ? String(options.emoji) : undefined;

            if (!chat || !messageId || emoji === undefined) {
                console.error('Uso: node cli.js react --chat "IDouNomeUnico" --messageId "ID" --emoji "👍"');
                process.exit(1);
            }

            const data = await apiRequest('/react', 'POST', { chat, messageId, emoji });
            console.log(JSON.stringify(data, null, 2));
            break;
        }

        case 'edit': {
            const chat = options.chat || options.to || options._extra;
            const messageId = options.messageId || options.id;
            const text = options.text || options.msg;

            if (!chat || !messageId || !text) {
                console.error('Uso: node cli.js edit --chat "IDouNomeUnico" --messageId "ID" --text "Novo texto"');
                process.exit(1);
            }

            const data = await apiRequest('/edit-message', 'POST', { chat, messageId, text });
            console.log(JSON.stringify(data, null, 2));
            break;
        }

        case 'delete': {
            const chat = options.chat || options.to || options._extra;
            const messageId = options.messageId || options.id;
            const everyone = options.everyone === true;

            if (!chat || !messageId) {
                console.error('Uso: node cli.js delete --chat "IDouNomeUnico" --messageId "ID" [--everyone]');
                process.exit(1);
            }

            const data = await apiRequest('/delete-message', 'POST', { chat, messageId, everyone });
            console.log(JSON.stringify(data, null, 2));
            break;
        }

        case 'mark-read': {
            const chat = options.chat || options.to || options._extra;
            if (!chat) {
                console.error('Uso: node cli.js mark-read --chat "IDouNomeUnico"');
                process.exit(1);
            }

            const data = await apiRequest('/mark-read', 'POST', { chat });
            console.log(JSON.stringify(data, null, 2));
            break;
        }

        case 'summary': {
            const hours = options.hours || '24';
            const data = await apiRequest(`/daily-summary?hours=${encodeURIComponent(hours)}`);
            console.log(JSON.stringify(data, null, 2));
            break;
        }

        default:
            console.error(`Comando desconhecido: "${command}"`);
            printHelp();
            process.exit(1);
    }
}

main().catch((err) => {
    console.error('ERRO:', err.message);
    process.exit(1);
});
