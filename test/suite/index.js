// Runs inside the VS Code extension host. Checks the real outcome: the
// vscode-icons manifest must point at our icons, and removal must undo it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as vscode from 'vscode';

const VSCODE_ICONS = 'vscode-icons-team.vscode-icons';
const BUNDLED = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'icons');
const ICON_FILES = fs.readdirSync(BUNDLED).filter(name => name.endsWith('.svg'));

function manifestPath() {
    const vscodeIcons = vscode.extensions.getExtension(VSCODE_ICONS);
    assert.ok(vscodeIcons, 'vscode-icons is installed');
    return path.join(vscodeIcons.extensionPath, 'dist', 'src', 'vsicons-icon-theme.json');
}

const readManifest = () => JSON.parse(fs.readFileSync(manifestPath(), 'utf8'));

/** The Erden icon definitions in the manifest, with their paths made absolute. */
function erdenDefinitions(manifest) {
    return Object.entries(manifest.iconDefinitions)
        .filter(([key]) => key.includes('erden'))
        .map(([key, { iconPath }]) => ({ key, file: path.resolve(path.dirname(manifestPath()), iconPath) }));
}

async function until(check, what, timeoutMs = 60_000) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
        const result = check();
        if (result) {
            return result;
        }
        if (Date.now() > deadline) {
            throw new Error(`Timed out waiting for ${what}`);
        }
        await new Promise(resolve => setTimeout(resolve, 250));
    }
}

const userAssociations = kind =>
    vscode.workspace.getConfiguration('vsicons').inspect(`associations.${kind}`)?.globalValue;

async function iconsAreInstalled() {
    const manifest = await until(() => {
        const current = readManifest();
        const definitions = erdenDefinitions(current);
        return definitions.length === ICON_FILES.length && definitions.every(d => fs.existsSync(d.file))
            ? current
            : undefined;
    }, 'vscode-icons to list every Erden icon');

    for (const { key, file } of erdenDefinitions(manifest)) {
        const name = path.basename(file);
        assert.ok(ICON_FILES.includes(name), `${key} points at one of our icons (${name})`);
        assert.deepEqual(fs.readFileSync(file), fs.readFileSync(path.join(BUNDLED, name)), name);
    }
    assert.equal(manifest.folderNames['.erden'], '_fd_erden');
    assert.equal(manifest.folderNamesExpanded['.erden'], '_fd_erden_open');
    assert.equal(manifest.light.folderNames['.erden'], '_fd_light_erden');
    assert.equal(manifest.light.folderNamesExpanded['.erden'], '_fd_light_erden_open');
    assert.equal(manifest.fileNames['erden.config.json'], '_f_erdenconfig');
    assert.equal(manifest.fileNames['erden.config.jsonc'], '_f_erdenconfig');
    assert.equal(manifest.fileNames['erden.lock'], '_f_erdenlock');
    assert.equal(manifest.fileNames['.erdenignore'], '_f_erdenignore');
    assert.equal(manifest.fileExtensions.erdenpkg, '_f_erden');
    assert.deepEqual(userAssociations('files')[0], { icon: 'js', extensions: ['myjs'], format: 'svg' });
    return erdenDefinitions(manifest).map(d => d.file);
}

export async function run() {
    const files = await iconsAreInstalled();
    console.log('ok - icons are installed on startup');

    await vscode.commands.executeCommand('erdenIcons.remove');
    await until(() => erdenDefinitions(readManifest()).length === 0, 'vscode-icons to drop the Erden icons');
    assert.deepEqual(files.filter(file => fs.existsSync(file)), [], 'icon files are deleted');
    assert.deepEqual(userAssociations('files'), [{ icon: 'js', extensions: ['myjs'], format: 'svg' }]);
    assert.equal(userAssociations('folders'), undefined);
    console.log('ok - the remove command undoes everything and keeps the user entry');

    await vscode.commands.executeCommand('erdenIcons.install');
    await iconsAreInstalled();
    console.log('ok - the install command puts them back');
}
