import os from 'node:os';
import path from 'node:path';
import * as vscode from 'vscode';

import {
    ASSOCIATIONS,
    mergeAssociations,
    removeAssociations,
    removeIcons,
    resolveCustomIconsDir,
    syncIcons
} from './lib/sync.js';

const VSCODE_ICONS_ID = 'vscode-icons-team.vscode-icons';
const VSCODE_ICONS_THEME = 'vscode-icons';
const APPLY_COMMAND = 'vscode-icons.regenerateIcons';
const REMOVED_KEY = 'removedByUser';
const COMMAND_WAIT_MS = 30_000;

const hasVscodeIcons = () => !!vscode.extensions.getExtension(VSCODE_ICONS_ID);

function customIconsDir() {
    return resolveCustomIconsDir({
        customIconFolderPath: vscode.workspace.getConfiguration('vsicons').get('customIconFolderPath'),
        appName: vscode.env.appName,
        env: process.env,
        platform: process.platform,
        homeDir: os.homedir()
    });
}

/** Applies `change` to the user-level value of each association list. */
async function updateAssociations(change) {
    const config = vscode.workspace.getConfiguration('vsicons');
    let changed = false;
    for (const kind of ['files', 'folders']) {
        const key = `associations.${kind}`;
        const current = config.inspect(key)?.globalValue;
        const result = change(current, ASSOCIATIONS[kind]);
        if (!result.changed) {
            continue;
        }
        const value = Array.isArray(result.value) && result.value.length ? result.value : undefined;
        await config.update(key, value, vscode.ConfigurationTarget.Global);
        changed = true;
    }
    return changed;
}

/**
 * Asks vscode-icons to rebuild its icon manifest with the current customizations.
 *
 * vscode-icons registers its commands first thing on activation, but the
 * activation itself can stay pending on a notification (its welcome and
 * new-version messages). So this waits for the command to exist instead of
 * waiting for vscode-icons to finish activating.
 */
async function applyCustomization() {
    const deadline = Date.now() + COMMAND_WAIT_MS;
    while (!(await vscode.commands.getCommands(true)).includes(APPLY_COMMAND)) {
        if (Date.now() > deadline) {
            throw new Error(
                'vscode-icons did not start. Run "Icons: Apply Icons Customization" once it is running.'
            );
        }
        await new Promise(resolve => setTimeout(resolve, 500));
    }
    await vscode.commands.executeCommand(APPLY_COMMAND);
}

async function offerVscodeIcons() {
    const install = 'Install vscode-icons';
    const choice = await vscode.window.showWarningMessage(
        'Erden Icons adds its icons to the vscode-icons theme, which is not installed.',
        install
    );
    if (choice === install) {
        await vscode.commands.executeCommand('workbench.extensions.installExtension', VSCODE_ICONS_ID);
    }
}

async function offerReload(message) {
    const reload = 'Reload Window';
    const choice = await vscode.window.showInformationMessage(message, reload);
    if (choice === reload) {
        await vscode.commands.executeCommand('workbench.action.reloadWindow');
    }
}

/**
 * Puts the icons and associations in place. Run by hand (`manual`) it also
 * rebuilds the vscode-icons manifest when nothing was missing, which repairs
 * a manifest that was restored to its defaults.
 */
async function install(context, { manual }) {
    if (!hasVscodeIcons()) {
        // Not awaited: the message stays up until the user answers it.
        void offerVscodeIcons();
        return;
    }
    const copied = syncIcons(path.join(context.extensionPath, 'icons'), customIconsDir());
    const settingsChanged = await updateAssociations(mergeAssociations);
    await context.globalState.update(REMOVED_KEY, false);
    if (!manual && !copied.length && !settingsChanged) {
        return;
    }
    await applyCustomization();
    const theme = vscode.workspace.getConfiguration('workbench').get('iconTheme');
    if (theme !== VSCODE_ICONS_THEME) {
        vscode.window.showInformationMessage(
            'Erden icons were added to vscode-icons. They show once vscode-icons is your file icon theme.'
        );
        return;
    }
    void offerReload('Erden icons were added to vscode-icons. Reload the window if they do not show yet.');
}

async function remove(context) {
    const removed = removeIcons(path.join(context.extensionPath, 'icons'), customIconsDir());
    const settingsChanged = await updateAssociations(removeAssociations);
    await context.globalState.update(REMOVED_KEY, true);
    if ((removed.length || settingsChanged) && hasVscodeIcons()) {
        await applyCustomization();
    }
    vscode.window.showInformationMessage(
        'Erden icons were removed from vscode-icons. Run "Erden Icons: Install or Repair Icons" to add them back.'
    );
}

const reportingErrors = action => async () => {
    try {
        await action();
    } catch (error) {
        vscode.window.showErrorMessage(`Erden Icons: ${error instanceof Error ? error.message : error}`);
    }
};

export function activate(context) {
    const autoInstall = reportingErrors(async () => {
        const enabled = vscode.workspace.getConfiguration('erdenIcons').get('autoInstall');
        if (enabled && !context.globalState.get(REMOVED_KEY)) {
            await install(context, { manual: false });
        }
    });

    let hadVscodeIcons = hasVscodeIcons();
    context.subscriptions.push(
        vscode.commands.registerCommand(
            'erdenIcons.install',
            reportingErrors(() => install(context, { manual: true }))
        ),
        vscode.commands.registerCommand(
            'erdenIcons.remove',
            reportingErrors(() => remove(context))
        ),
        // Finish the job when vscode-icons is installed after this extension.
        vscode.extensions.onDidChange(() => {
            const has = hasVscodeIcons();
            if (has && !hadVscodeIcons) {
                void autoInstall();
            }
            hadVscodeIcons = has;
        })
    );

    // Not returned: activation must not wait on vscode-icons.
    void autoInstall();
}

export function deactivate() {}
