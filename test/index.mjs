//@ts-check
// Runs the extension inside a real VS Code with vscode-icons installed, in a
// throwaway profile. Needs a display: on headless Linux use `xvfb-run -a`.
// Set VSCODE_EXECUTABLE to use an installed VS Code instead of downloading one.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
    downloadAndUnzipVSCode,
    resolveCliPathFromVSCodeExecutablePath,
    runTests
} from '@vscode/test-electron';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VSCODE_ICONS = 'vscode-icons-team.vscode-icons';

// In a VS Code terminal these make the `code` CLI talk to the window you are
// working in. This run must only ever touch its own throwaway profile.
delete process.env.VSCODE_IPC_HOOK_CLI;
delete process.env.ELECTRON_RUN_AS_NODE;

async function main() {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'erden-icons-test-'));
    const home = path.join(root, 'home');
    const userData = path.join(root, 'user-data');
    const extensions = path.join(root, 'extensions');
    const workspace = path.join(root, 'workspace');
    for (const dir of [home, path.join(userData, 'User'), extensions, path.join(workspace, '.erden')]) {
        fs.mkdirSync(dir, { recursive: true });
    }
    for (const name of ['erden.config.json', 'erden.lock', '.erdenignore', 'factory.erdenpkg']) {
        fs.writeFileSync(path.join(workspace, name), '');
    }
    // One entry of the user's own, to check that it survives install and remove.
    fs.writeFileSync(
        path.join(userData, 'User', 'settings.json'),
        JSON.stringify(
            {
                'workbench.iconTheme': 'vscode-icons',
                'vsicons.associations.files': [{ icon: 'js', extensions: ['myjs'], format: 'svg' }]
            },
            null,
            4
        )
    );

    // vscode-icons looks for custom icons under the home directory, whatever
    // --user-data-dir says, so the home directory is replaced as well.
    const env = { HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'AppData', 'Roaming') };

    try {
        const vscodeExecutablePath = process.env.VSCODE_EXECUTABLE || (await downloadAndUnzipVSCode('stable'));
        const profileArgs = ['--user-data-dir', userData, '--extensions-dir', extensions];

        const installed = spawnSync(
            resolveCliPathFromVSCodeExecutablePath(vscodeExecutablePath),
            [...profileArgs, '--install-extension', VSCODE_ICONS],
            { env: { ...process.env, ...env }, stdio: 'inherit', shell: process.platform === 'win32' }
        );
        if (installed.status !== 0) {
            throw new Error(`Could not install ${VSCODE_ICONS}`);
        }

        await runTests({
            vscodeExecutablePath,
            extensionDevelopmentPath: path.resolve(__dirname, '..'),
            extensionTestsPath: path.resolve(__dirname, 'suite/index.js'),
            extensionTestsEnv: env,
            launchArgs: [workspace, ...profileArgs, '--disable-workspace-trust']
        });
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
}

main().catch(err => {
    console.error('Failed to run tests', err);
    process.exit(1);
});
