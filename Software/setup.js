#!/usr/bin/env node
/**
 * Instalador interativo do WhatsApp Agent Bridge (V2)
 * - Cria Software/.env a partir de .env.example (se ainda não existir)
 * - Instala a pasta Skill/ no diretório do agente escolhido
 * - Exibe o snippet pronto de configuração do MCP opcional
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');

const SOFTWARE_DIR = __dirname;
const REPO_ROOT = path.resolve(SOFTWARE_DIR, '..');
const SKILL_SRC = path.join(REPO_ROOT, 'Skill');
const HOME = os.homedir();

const AGENT_TARGETS = [
    { key: '1', name: 'Claude Code (global)', dest: path.join(HOME, '.claude', 'skills', 'whatsapp-agent-bridge') },
    { key: '2', name: 'OpenAI Codex CLI (global)', dest: path.join(HOME, '.codex', 'skills', 'whatsapp-agent-bridge') },
    { key: '3', name: 'Gemini CLI (global)', dest: path.join(HOME, '.gemini', 'skills', 'whatsapp-agent-bridge') },
    { key: '4', name: 'Qwen Code (global)', dest: path.join(HOME, '.qwen', 'skills', 'whatsapp-agent-bridge') },
    { key: '5', name: 'OpenCode (global)', dest: path.join(HOME, '.config', 'opencode', 'skills', 'whatsapp-agent-bridge') },
    { key: '6', name: 'Outro caminho personalizado', dest: null },
    { key: '0', name: 'Pular instalação da Skill por enquanto', dest: '' }
];

const SKILL_FILES = ['SKILL.md', 'README.md', 'contacts_classification.example.json'];

function copySkillFiles(srcDir, destDir) {
    fs.mkdirSync(destDir, { recursive: true });
    for (const file of SKILL_FILES) {
        const srcPath = path.join(srcDir, file);
        if (fs.existsSync(srcPath)) {
            fs.copyFileSync(srcPath, path.join(destDir, file));
        }
    }
}

function ask(rl, question) {
    return new Promise((resolve) => rl.question(question, (ans) => resolve(ans.trim())));
}

async function main() {
    console.log('====================================================');
    console.log('   WHATSAPP AGENT BRIDGE — SETUP INTERATIVO (v2.0)  ');
    console.log('====================================================\n');

    const envFile = path.join(SOFTWARE_DIR, '.env');
    const envExample = path.join(SOFTWARE_DIR, '.env.example');
    if (!fs.existsSync(envFile) && fs.existsSync(envExample)) {
        fs.copyFileSync(envExample, envFile);
        console.log(`✔ Criado ${envFile} a partir de .env.example.`);
    } else if (fs.existsSync(envFile)) {
        console.log(`ℹ ${envFile} já existe (mantido sem alterações).`);
    }

    const contactsDir = path.join(HOME, '.whatsapp-agent-bridge');
    fs.mkdirSync(contactsDir, { recursive: true });
    console.log(`✔ Pasta pessoal de catálogo garantida em ${contactsDir}\n`);

    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    try {
        console.log('Onde deseja instalar a Skill (SKILL.md + contacts_classification.example.json)?');
        for (const item of AGENT_TARGETS) {
            console.log(`  [${item.key}] ${item.name}${item.dest ? ` -> ${item.dest}` : ''}`);
        }

        const choice = await ask(rl, '\nEscolha uma opção [0-6]: ');
        const selected = AGENT_TARGETS.find((t) => t.key === choice);

        if (selected && selected.key !== '0') {
            let dest = selected.dest;
            if (selected.key === '6') {
                dest = await ask(rl, 'Informe o caminho absoluto da pasta de destino: ');
            }
            if (dest) {
                const resolvedDest = path.resolve(dest);
                if (fs.existsSync(path.join(resolvedDest, 'SKILL.md'))) {
                    const overwrite = await ask(rl, `A Skill já existe em ${resolvedDest}. Sobrescrever arquivos da Skill? [s/N]: `);
                    if (overwrite.toLowerCase() !== 's' && overwrite.toLowerCase() !== 'y') {
                        console.log('\nℹ Sobrescrita cancelada.');
                    } else {
                        copySkillFiles(SKILL_SRC, resolvedDest);
                        console.log(`\n✔ Skill atualizada em: ${resolvedDest}`);
                    }
                } else {
                    copySkillFiles(SKILL_SRC, resolvedDest);
                    console.log(`\n✔ Skill instalada em: ${resolvedDest}`);
                }
            }
        } else {
            console.log('\nℹ Instalação automática da Skill pulada.');
        }

        const mcpPath = path.join(SOFTWARE_DIR, 'mcp-server.js');
        console.log('\n--- Variável recomendada para CLI + Skill ---');
        if (process.platform === 'win32') {
            console.log(`PowerShell: [Environment]::SetEnvironmentVariable("WHATSAPP_BRIDGE_DIR", "${SOFTWARE_DIR}", "User")`);
        } else {
            console.log(`Bash/Zsh:   export WHATSAPP_BRIDGE_DIR="${SOFTWARE_DIR}"`);
        }

        console.log('\n--- Snippet opcional para clientes MCP (Claude Desktop, Cursor, T3 Code) ---');
        console.log(
            JSON.stringify(
                {
                    mcpServers: {
                        'whatsapp-agent-bridge': {
                            command: 'node',
                            args: [mcpPath]
                        }
                    }
                },
                null,
                2
            )
        );

        console.log('\nPróximo passo: rode "npm start" em Software/ para parear o QR Code na primeira vez.');
    } finally {
        rl.close();
    }
}

main().catch((err) => {
    console.error('ERRO no setup:', err.message);
    process.exit(1);
});
