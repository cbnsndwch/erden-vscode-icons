import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { assert, test } from 'vitest';

import {
    ASSOCIATIONS,
    mergeAssociations,
    removeAssociations,
    removeIcons,
    resolveCustomIconsDir,
    syncIcons
} from '../../lib/sync.js';

const ICONS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'icons');

test('every association has its icon files', () => {
    for (const { icon } of ASSOCIATIONS.files) {
        assert.ok(fs.existsSync(path.join(ICONS, `file_type_${icon}.svg`)), icon);
    }
    for (const { icon, light } of ASSOCIATIONS.folders) {
        for (const prefix of light ? ['folder_type_', 'folder_type_light_'] : ['folder_type_']) {
            assert.ok(fs.existsSync(path.join(ICONS, `${prefix}${icon}.svg`)), icon);
            assert.ok(fs.existsSync(path.join(ICONS, `${prefix}${icon}_opened.svg`)), icon);
        }
    }
});

test('merge adds all entries to an empty or missing list and is then a no-op', () => {
    const first = mergeAssociations(undefined, ASSOCIATIONS.files);
    assert.equal(first.changed, true);
    assert.deepEqual(first.value, ASSOCIATIONS.files);
    const second = mergeAssociations(first.value, ASSOCIATIONS.files);
    assert.equal(second.changed, false);
    assert.deepEqual(second.value, ASSOCIATIONS.files);
});

test('merge keeps user entries and user additions to our entries', () => {
    const existing = [
        { icon: 'js', extensions: ['mjs'] },
        { icon: 'erdenlock', extensions: ['my.lock'], filename: true, light: true }
    ];
    const { value, changed } = mergeAssociations(existing, ASSOCIATIONS.files);
    assert.equal(changed, true);
    assert.deepEqual(value[0], { icon: 'js', extensions: ['mjs'] });
    assert.deepEqual(value[1], {
        icon: 'erdenlock',
        extensions: ['my.lock', 'erden.lock'],
        filename: true,
        light: true,
        format: 'svg'
    });
    assert.equal(value.length, 1 + ASSOCIATIONS.files.length);
    assert.deepEqual(existing[1].extensions, ['my.lock'], 'input is not mutated');
});

test('merge adds a missing format to an entry and leaves a chosen one alone', () => {
    const withoutFormat = [{ icon: 'erdenlock', extensions: ['erden.lock'], filename: true }];
    const fixed = mergeAssociations(withoutFormat, ASSOCIATIONS.files);
    assert.equal(fixed.changed, true);
    assert.equal(fixed.value[0].format, 'svg');
    const png = [{ icon: 'erdenlock', extensions: ['erden.lock'], filename: true, format: 'png' }];
    assert.equal(mergeAssociations(png, ASSOCIATIONS.files).value[0].format, 'png');
});

test('every association names its format', () => {
    for (const entry of [...ASSOCIATIONS.files, ...ASSOCIATIONS.folders]) {
        assert.equal(entry.format, 'svg', entry.icon);
    }
});

test('the file-extension "erden" entry and a filename "erden" entry stay separate', () => {
    const existing = [{ icon: 'erden', extensions: ['Erdenfile'], filename: true }];
    const { value } = mergeAssociations(existing, ASSOCIATIONS.files);
    assert.deepEqual(value[0], existing[0]);
    assert.ok(value.some(e => e.icon === 'erden' && !e.filename && e.extensions.includes('erdenpkg')));
});

test('remove undoes merge and keeps what the user added', () => {
    const existing = [
        { icon: 'js', extensions: ['mjs'] },
        { icon: 'erdenlock', extensions: ['my.lock'], filename: true }
    ];
    const merged = mergeAssociations(existing, ASSOCIATIONS.files).value;
    const { value, changed } = removeAssociations(merged, ASSOCIATIONS.files);
    assert.equal(changed, true);
    assert.deepEqual(value, [
        { icon: 'js', extensions: ['mjs'] },
        { icon: 'erdenlock', extensions: ['my.lock'], filename: true, format: 'svg' }
    ]);
    assert.equal(removeAssociations(value, ASSOCIATIONS.files).changed, false);
    assert.deepEqual(removeAssociations(undefined, ASSOCIATIONS.files), { value: undefined, changed: false });
});

test('icons are copied once, repaired when changed, and removed unless replaced', () => {
    const target = fs.mkdtempSync(path.join(os.tmpdir(), 'erden-icons-'));
    try {
        const dir = path.join(target, 'vsicons-custom-icons');
        assert.equal(syncIcons(ICONS, dir).length, 8);
        assert.deepEqual(syncIcons(ICONS, dir), []);
        fs.writeFileSync(path.join(dir, 'file_type_erden.svg'), '<svg/>');
        fs.writeFileSync(path.join(dir, 'file_type_mine.svg'), '<svg/>');
        assert.deepEqual(syncIcons(ICONS, dir), ['file_type_erden.svg']);
        fs.writeFileSync(path.join(dir, 'file_type_erdenlock.svg'), '<svg/>');
        assert.equal(removeIcons(ICONS, dir).length, 7);
        assert.deepEqual(fs.readdirSync(dir).sort(), ['file_type_erdenlock.svg', 'file_type_mine.svg']);
    } finally {
        fs.rmSync(target, { recursive: true, force: true });
    }
});

test('the custom icon directory follows vscode-icons', () => {
    const at = (overrides = {}) =>
        resolveCustomIconsDir({
            customIconFolderPath: '',
            appName: 'Visual Studio Code',
            env: {},
            platform: 'linux',
            homeDir: '/home/u',
            ...overrides
        });
    assert.equal(at(), '/home/u/.config/Code/User/vsicons-custom-icons');
    assert.equal(
        at({ appName: 'Visual Studio Code - Insiders' }),
        '/home/u/.config/Code - Insiders/User/vsicons-custom-icons'
    );
    assert.equal(at({ appName: 'Code - OSS' }), '/home/u/.config/Code - OSS/User/vsicons-custom-icons');
    assert.equal(at({ appName: 'Code - OSS Dev' }), '/home/u/.config/code-oss-dev/User/vsicons-custom-icons');
    assert.equal(
        at({ platform: 'darwin', homeDir: '/Users/u' }),
        '/Users/u/Library/Application Support/Code/User/vsicons-custom-icons'
    );
    assert.equal(
        at({ platform: 'win32', env: { APPDATA: '/appdata' } }),
        path.join('/appdata', 'Code', 'User', 'vsicons-custom-icons')
    );
    assert.equal(
        at({ env: { VSCODE_PORTABLE: '/portable/data' } }),
        '/portable/data/user-data/User/vsicons-custom-icons'
    );
    assert.equal(at({ customIconFolderPath: ' /icons ' }), '/icons/vsicons-custom-icons');
    assert.throws(() => at({ customIconFolderPath: 'relative/dir' }), /relative path/);
});
