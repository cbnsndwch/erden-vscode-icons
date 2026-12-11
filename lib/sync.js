import fs from 'node:fs';
import path from 'node:path';

/** Folder name of vscode-icons' custom icon directory. */
export const CUSTOM_ICONS_DIR_NAME = 'vsicons-custom-icons';

/**
 * The vscode-icons associations this extension owns. Each `icon` maps to
 * `icons/file_type_<icon>.svg` or `icons/folder_type_<icon>[_opened].svg`.
 * `light: true` adds the `folder_type_light_<icon>` pair for light themes.
 *
 * `format` is required: without it vscode-icons 13 looks for a file ending in
 * `.undefined`, does not find the custom icon, and falls back to a bundled
 * path that does not exist.
 */
export const ASSOCIATIONS = {
    folders: [{ icon: 'erden', extensions: ['.erden'], light: true, format: 'svg' }],
    files: [
        {
            icon: 'erdenconfig',
            extensions: [
                'erden.config.json',
                'erden.config.jsonc',
                'erden.config.yaml',
                'erden.config.yml',
                'erden.config.toml'
            ],
            filename: true,
            format: 'svg'
        },
        { icon: 'erdenlock', extensions: ['erden.lock'], filename: true, format: 'svg' },
        { icon: 'erdenignore', extensions: ['.erdenignore'], filename: true, format: 'svg' },
        { icon: 'erden', extensions: ['erdenpkg'], format: 'svg' }
    ]
};

const sameEntry = (a, b) =>
    a && typeof a === 'object' && a.icon === b.icon && !!a.filename === !!b.filename;

/**
 * Adds our entries to a user's association list. An existing entry for the
 * same icon keeps everything the user put in it and only gains the names and
 * options it is missing.
 */
export function mergeAssociations(existing, ours) {
    const value = Array.isArray(existing) ? existing.map(e => e) : [];
    let changed = false;
    for (const entry of ours) {
        const index = value.findIndex(e => sameEntry(e, entry));
        if (index === -1) {
            value.push({ ...entry, extensions: [...entry.extensions] });
            changed = true;
            continue;
        }
        const current = value[index];
        const names = Array.isArray(current.extensions) ? current.extensions : [];
        const missingNames = entry.extensions.filter(name => !names.includes(name));
        const missingOptions = Object.keys(entry).filter(key => current[key] === undefined);
        if (!missingNames.length && !missingOptions.length) {
            continue;
        }
        const next = { ...current, extensions: [...names, ...missingNames] };
        for (const key of missingOptions) {
            next[key] = entry[key];
        }
        value[index] = next;
        changed = true;
    }
    return { value, changed };
}

/**
 * Takes our names back out of a user's association list. An entry is dropped
 * only when no names are left in it.
 */
export function removeAssociations(existing, ours) {
    if (!Array.isArray(existing)) {
        return { value: existing, changed: false };
    }
    let changed = false;
    const value = [];
    for (const current of existing) {
        const entry = ours.find(o => sameEntry(current, o));
        if (!entry || !Array.isArray(current.extensions)) {
            value.push(current);
            continue;
        }
        const left = current.extensions.filter(name => !entry.extensions.includes(name));
        if (left.length === current.extensions.length) {
            value.push(current);
            continue;
        }
        changed = true;
        if (left.length) {
            value.push({ ...current, extensions: left });
        }
    }
    return { value, changed };
}

const iconFiles = sourceDir =>
    fs.readdirSync(sourceDir).filter(name => name.endsWith('.svg')).sort();

/** Copies the bundled icons that are missing or differ. Returns their names. */
export function syncIcons(sourceDir, targetDir) {
    fs.mkdirSync(targetDir, { recursive: true });
    const written = [];
    for (const name of iconFiles(sourceDir)) {
        const source = fs.readFileSync(path.join(sourceDir, name));
        const target = path.join(targetDir, name);
        if (fs.existsSync(target) && fs.readFileSync(target).equals(source)) {
            continue;
        }
        fs.writeFileSync(target, source);
        written.push(name);
    }
    return written;
}

/**
 * Deletes our icons from the custom icon directory. A file the user replaced
 * with their own artwork is left alone. Returns the names removed.
 */
export function removeIcons(sourceDir, targetDir) {
    const removed = [];
    for (const name of iconFiles(sourceDir)) {
        const target = path.join(targetDir, name);
        if (!fs.existsSync(target)) {
            continue;
        }
        if (!fs.readFileSync(target).equals(fs.readFileSync(path.join(sourceDir, name)))) {
            continue;
        }
        fs.unlinkSync(target);
        removed.push(name);
    }
    return removed;
}

/**
 * Resolves the directory vscode-icons reads custom icons from:
 * `<vsicons.customIconFolderPath>/vsicons-custom-icons`, or the same folder in
 * the editor's `User` directory when the setting is empty.
 *
 * vscode-icons does not ask the editor for the `User` directory. It derives it
 * from the application name and the platform (`getAppUserDirPath` in its
 * `vscodeManager`), so this follows the same rules to land in the same place.
 */
export function resolveCustomIconsDir({ customIconFolderPath, appName, env, platform, homeDir }) {
    const configured = (customIconFolderPath || '').trim();
    if (configured) {
        if (!path.isAbsolute(configured)) {
            throw new Error(
                `"vsicons.customIconFolderPath" is a relative path (${configured}). ` +
                    'Erden Icons needs an absolute path, or no value, to know where to put its icons.'
            );
        }
        return path.join(configured, CUSTOM_ICONS_DIR_NAME);
    }
    const isDev = /dev/i.test(appName);
    const isOss = !isDev && /oss/i.test(appName);
    const isInsiders = /insiders/i.test(appName);
    const appDirName = env.VSCODE_PORTABLE
        ? 'user-data'
        : isInsiders
          ? 'Code - Insiders'
          : isOss
            ? 'Code - OSS'
            : isDev
              ? 'code-oss-dev'
              : 'Code';
    const appDataDir = env.VSCODE_PORTABLE || appDataDirFor(platform, env, homeDir);
    return path.join(appDataDir, appDirName, 'User', CUSTOM_ICONS_DIR_NAME);
}

function appDataDirFor(platform, env, homeDir) {
    switch (platform) {
        case 'darwin':
            return path.join(homeDir, 'Library', 'Application Support');
        case 'linux':
            return path.join(homeDir, '.config');
        case 'win32':
            return env.APPDATA;
        default:
            return '/var/local';
    }
}
