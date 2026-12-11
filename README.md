# Erden Icons for vscode-icons

This VS Code extension adds [Erden](https://erden.sh) icons to the [vscode-icons](https://marketplace.visualstudio.com/items?itemName=vscode-icons-team.vscode-icons) file icon theme.

![Example](assets/example.png)

| Icon                          | Shown for                                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------------------- |
| Erden folder (closed, opened) | `.erden`                                                                                                |
| Erden mark with a gear        | `erden.config.json`, `erden.config.jsonc`, `erden.config.yaml`, `erden.config.yml`, `erden.config.toml` |
| Erden mark with a padlock     | `erden.lock`                                                                                            |
| Grayed Erden mark, struck out | `.erdenignore`                                                                                          |
| Erden mark                    | `*.erdenpkg`                                                                                            |

## Usage

Install the extension. If vscode-icons is your file icon theme, the icons show up on their own; there is nothing to configure.

## How it works

VS Code shows one file icon theme at a time, and one extension cannot add icons to another extension's theme. vscode-icons has its own way to take extra icons, though: a folder of custom icons plus association settings. This extension does those steps for you:

1. It copies its SVG files into the `vsicons-custom-icons` folder that vscode-icons reads (in your editor's `User` folder, or under `vsicons.customIconFolderPath` if you set one).
2. It adds the entries for those icons to `vsicons.associations.files` and `vsicons.associations.folders` in your user settings. Your own entries are kept.
3. It runs vscode-icons' **Apply Icons Customization** command.

This happens when the extension starts, and it only does work when something is missing. vscode-icons may show its own notice that its configuration changed; that is expected.

## Commands

- **Erden Icons: Install or Repair Icons** puts the icons and settings back.
- **Erden Icons: Remove Icons** deletes the icons and takes the entries out of your settings. Run it before you uninstall the extension, because an extension cannot clean up user settings while it is being uninstalled.

## Settings

- `erdenIcons.autoInstall` (default `true`): keep the icons installed automatically. Turn it off to manage them only with the commands above.

## Limits

- Desktop editors only. The extension runs where your editor window runs, so it also works when the workspace is remote (SSH, containers, WSL).
- The icons follow vscode-icons. With another file icon theme active, nothing changes.

## Icons

The SVG files in `icons/` follow the [vscode-icons icon conventions](https://github.com/vscode-icons/vscode-icons/wiki/Contributing) and pass that project's `svglint` and `svgo` checks. The folder icons were made with its [folder-icon-maker](https://github.com/vscode-icons/folder-icon-maker), with default settings.

## Development

```sh
pnpm install
pnpm test          # unit tests
pnpm test:vscode   # runs the extension in a real VS Code with vscode-icons
pnpm package       # builds the .vsix
```

`pnpm test:vscode` uses a throwaway profile and needs a display. On headless Linux, run it as `xvfb-run -a pnpm test:vscode`. Set `VSCODE_EXECUTABLE` to use an installed VS Code instead of downloading one.

## Releasing

Changes are described with [changesets](https://github.com/changesets/changesets). On every push to `main`, the release workflow opens or updates a **Version Packages** pull request. Merging that pull request publishes the extension to the Visual Studio Marketplace.

Publishing uses [Marketplace trusted publishing](https://github.com/microsoft/vscode-vsce#trusted-publishing): the workflow proves its identity with a GitHub OIDC token, so there is no access token to store or renew. The publisher needs a trusted publishing policy for this repository and the `release.yml` workflow.

## License

The code in this repository is licensed under the MIT License. See the [LICENSE.md](LICENSE.md) file for details.

The Erden icons are licensed separately by Ingenio Ventures Inc. under CC BY 4.0. See [icons/LICENSE.md](icons/LICENSE.md).

Erden, the Erden logo, and all related names, marks, and logos are trademarks of Ingenio Ventures Inc.
