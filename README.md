# KageNote

KageNote is a browser extension for quick Markdown notes. It runs in Chromium-based desktop browsers, because it saves notes through the File System Access API. The panel starts hidden and opens at a configured viewport edge, with a keyboard chord, or from the toolbar. It shares five workspaces across windows in one browser profile.

## Install and use

1. Open your browser's extensions page (for example `chrome://extensions` or `edge://extensions`), enable **Developer mode**, and select **Load unpacked**. Choose this directory.
2. Open KageNote’s Options and choose a folder, for example a new folder named KageNote. If the browser later asks you to grant permission again, use **Reconnect folder**.
3. Open a supported webpage. Hover over the center of the top edge, hold **K** and **N** together to toggle the panel, or click the toolbar button. The panel auto-hides after the pointer leaves and the note no longer has focus. To toggle while the note is focused, click the webpage first or press Esc to close. On restricted pages, the toolbar or browser command opens a standalone editor.
4. Use the arrows to switch between five workspaces. Click the current title to rename it. Notes autosave as you type. Use the eye icon for Markdown preview and the menu icon for History, iCloud conflicts, and Options. Restore a backup from Options into an empty folder. This activates the restored folder and applies its settings.
5. For private windows or local files, enable **Allow in incognito** or **Allow access to file URLs** in extension details. Incognito notes persist in the same selected folder as regular notes.

When updating an unpacked extension, keep using the same installed extension and folder rather than removing and reinstalling it. KageNote remembers the selected notes folder, but the browser controls its permission. If access is lost, choose **Reconnect folder** in Options; if the browser offers **Allow on every visit**, select it to retain access between sessions.

The panel is two-thirds of the viewport height. Options controls its side, top or bottom position, and width, plus hover zones and timings, page chord, theme, and history interval and retention. Settings save automatically and apply to open tabs. Set the browser command on your browser's extension shortcuts page (`<browser>://extensions/shortcuts`); Options shows the address for the browser in use.

The default workspaces are **Shodaime**, **Nidaime**, **Sandaime**, **Yondaime**, and **Godaime**. Use **Left** or **Right** to switch workspaces, or hold **Alt** with the arrow key while editing. Choose the opening workspace in Options. On first setup, Shodaime starts with the example from `src/placeholder.md`. Edit that file to change the starter for new workspaces, or edit `1 Shodaime.md` in your notes folder to change the existing note.

Use the arrows in the editor gutter to fold or unfold Markdown heading sections. Preview opens parent sections so all heading levels are visible and starts with sections without subheadings folded. Click a heading or its arrow to toggle its text and any subheadings. Empty sections show an inactive right arrow. Folding changes the view only.

### Folder access in Brave

If the folder picker is unavailable, open `brave://flags/#file-system-access-api` in Brave, set **File System Access API** to **Enabled**, and relaunch. Return to KageNote Options and choose the notes folder. If your Brave build does not offer the flag, use another Chromium-based desktop browser for folder-backed notes. See [Brave’s test plan](https://github.com/brave/brave-browser/issues/18979).

If folder access ends when you close Options, reopen Options and use **Reconnect folder** on the remembered folder. Choose **Allow on every visit** if your browser offers it. When Brave offers only temporary access, leave Options open while you edit or use a browser profile that offers persistent access. With iCloud Drive, use **Keep Downloaded** in Finder or **Always keep on this device** in Windows File Explorer if the folder or files are available only online.

By default, autosaves within five minutes share one history checkpoint. Change the interval under **Options → Revision history** using the hours and minutes fields. Set both to 0 to keep each save in history.

## Notes on disk

KageNote manages ten files for five workspaces. Each workspace has a pair named after its position (1–5) and title, so any file browser lists them in KageNote's order:

- `1 Workspace title.md` contains the latest note and can be edited in another app.
- `.1 Workspace title.workspace.json` contains the title, position, revision metadata, reverse diffs, and any recovery data for an interrupted save. Existing workspace metadata files gain the leading dot, and files without the position prefix are renamed to include it, the next time KageNote opens the folder.

New history entries store separate line edits computed with Myers diff. KageNote can still restore revisions and backups written with the earlier single-edit format.

Renaming a workspace moves both files. KageNote adjusts characters that cannot be used in filenames and rejects a rename if the destination is already in use. If a folder contains old ID-named files, KageNote leaves them untouched and creates fresh title-named workspaces. When an external edit detaches older diffs and the previous contents are unavailable, KageNote keeps those diffs in the same JSON file.

When the panel hides, KageNote unloads the editor. It keeps only the workspace, preview mode, and cursor positions for that tab. The background worker writes changes only when the note differs from the saved file. Unsaved drafts live in the open editor. If a write fails, copy the draft before closing or reloading the tab. After reconnecting the folder, switch workspaces to retry saving the draft.

### iCloud Drive conflicts

KageNote compares the file on disk with the version you opened before it saves. When both sides changed different regions of the note, it can combine those edits. Overlapping changes open a comparison so you can choose or edit the result.

If Finder shows an iCloud conflict, keep both versions to make them available as files. Open the affected workspace and choose **Menu → iCloud conflicts** to review a numbered copy, keep the main note, use the copy, or save an edited merge. KageNote leaves the numbered Markdown and JSON files in place. Native conflict versions still have to be exposed by Finder before KageNote can read them.

## Verification

Run `node --test tests/*.cjs` from the extension directory. The automated checks cover stale saves, revision reconstruction, simulated interruptions, external edits, backup validation, and Markdown rendering. A headless Brave smoke test on macOS also verified extension loading and saving and reopening a note with browser file handles. The desktop browser acceptance checklist, including the native folder picker, incognito sharing, and cross-platform interaction, remains open.

[Original brief](draft.txt) · [Requirements and acceptance checklist](requirements.md)
