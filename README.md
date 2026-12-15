# 🥷 KageNote

[![Microsoft Edge Add-ons](https://img.shields.io/badge/Microsoft_Edge_Add--ons-Available-d7263d?logo=data:image/svg%2bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxNiIgaGVpZ2h0PSIxNiIgZmlsbD0id2hpdGUiIGNsYXNzPSJiaSBiaS1icm93c2VyLWVkZ2UiIHZpZXdCb3g9IjAgMCAxNiAxNiI+IDxwYXRoIGQ9Ik05LjQ4MiA5LjM0MWMtLjA2OS4wNjItLjE3LjE1My0uMTcuMzA5IDAgLjE2Mi4xMDcuMzI1LjMuNDU2Ljg3Ny42MTMgMi41MjEuNTQgMi41OTIuNTM4aC4wMDJjLjY2NyAwIDEuMzItLjE4IDEuODk0LS41MTlBMy44NCAzLjg0IDAgMCAwIDE2IDYuODE5Yy4wMTgtMS4zMTYtLjQ0LTIuMjE4LS42NjYtMi42NjRsLS4wNC0uMDhDMTMuOTYzIDEuNDg3IDExLjEwNiAwIDggMEE4IDggMCAwIDAgLjQ3MyA1LjI5QzEuNDg4IDQuMDQ4IDMuMTgzIDMuMjYyIDUgMy4yNjJjMi44MyAwIDUuMDEgMS44ODUgNS4wMSA0Ljc5N2gtLjAwNHYuMDAyYzAgLjMzOC0uMTY4LjgzMi0uNDg3IDEuMjQ0bC4wMDYtLjAwNnoiLz4gPHBhdGggZD0iTS4wMSA3Ljc1M2E4LjE0IDguMTQgMCAwIDAgLjc1MyAzLjY0MSA4IDggMCAwIDAgNi40OTUgNC41NjQgNSA1IDAgMCAxLS43ODUtLjM3N2gtLjAxbC0uMTItLjA3NWE1LjUgNS41IDAgMCAxLTEuNTYtMS40NjNBNS41NDMgNS41NDMgMCAwIDEgNi44MSA1LjhsLjAxLS4wMDQuMDI1LS4wMTJjLjIwOC0uMDk4LjYyLS4yOTIgMS4xNjctLjI4NXEuMTk0LjAwMS4zODQuMDMzYTQgNCAwIDAgMC0uOTkzLS42OThsLS4wMS0uMDA1QzYuMzQ4IDQuMjgyIDUuMTk5IDQuMjYzIDUgNC4yNjNjLTIuNDQgMC00LjgyNCAxLjYzNC00Ljk5IDMuNDltMTAuMjYzIDcuOTEycS4xMzMtLjA0LjI2NS0uMDg0LS4xNTMuMDQ3LS4zMDcuMDg2eiIvPiA8cGF0aCBkPSJNMTAuMjI4IDE1LjY2N2E1IDUgMCAwIDAgLjMwMy0uMDg2bC4wODItLjAyNWE4LjAyIDguMDIgMCAwIDAgNC4xNjItMy4zLjI1LjI1IDAgMCAwLS4zMzEtLjM1cS0uMzIyLjE2OC0uNjYzLjI5NGE2LjQgNi40IDAgMCAxLTIuMjQzLjRjLTIuOTU3IDAtNS41MzItMi4wMzEtNS41MzItNC42NDRxLjAwMy0uMjAzLjA0Ni0uMzk5YTQuNTQgNC41NCAwIDAgMC0uNDYgNS44OThsLjAwMy4wMDVjLjMxNS40NDEuNzA3LjgyMSAxLjE1OCAxLjEyMWguMDAzbC4xNDQuMDljLjg3Ny41NSAxLjcyMSAxLjA3OCAzLjMyOC45OTYiLz4gPC9zdmc+)](https://microsoftedge.microsoft.com/addons/detail/kagenote/cpdidekibdkhafkgnbeikfpibolfjikn)
[![Opera add-ons](https://img.shields.io/badge/Opera_add--ons-Available-d7263d?logo=opera&logoColor=white)](https://addons.opera.com/extensions/details/kagenote/)
![Chrome Web Store](https://img.shields.io/badge/Chrome_Web_Store-Coming_soon-555555?logo=chromewebstore&logoColor=white)

**Website:** <https://kagenote.pages.dev> · [Notes viewer](https://kagenote.pages.dev/preview/) · [Privacy policy](https://kagenote.pages.dev/privacy_policy/)

KageNote is a browser extension for quick Markdown notes. It runs in Chromium-based desktop browsers, because it saves notes through the File System Access API. The panel starts hidden and opens at a configured viewport edge, with a keyboard shortcut, or from the toolbar. It shares five workspaces across windows in one browser profile.

## Install and use

1. Download [`kage-note.zip`](https://github.com/atnanahidiw/kage-note/releases/latest/download/kage-note.zip) and unzip it to a folder you will keep (or clone this repository). Earlier versions are on the [releases page](https://github.com/atnanahidiw/kage-note/releases). Open your browser's extensions page (for example `chrome://extensions`, `brave://extensions` or `edge://extensions`), enable **Developer mode**, and select **Load unpacked**. Choose the unzipped folder.
2. Open KageNote’s Options and choose a folder, for example a new folder named KageNote. If the browser later asks you to grant permission again, use **Reconnect folder**.
3. Open a supported webpage. Hover over the center of the top edge, press **⌘+/** on macOS or **Ctrl+/** elsewhere, or click the toolbar button. The panel auto-hides after the pointer leaves and the note no longer has focus. Use the same shortcut while the note is focused to hide the panel. On restricted pages, the toolbar or browser command opens a standalone editor.
4. Use the arrows to switch between five workspaces. Click the current title to rename it. Notes autosave as you type. Use the eye icon for Markdown preview and the menu icon for History and Options. The menu shows iCloud conflicts when the current workspace has numbered copies. Restore a backup from Options into an empty folder. This activates the restored folder and applies its settings.
5. For private windows or local files, enable **Allow in incognito** or **Allow access to file URLs** in extension details. Incognito notes persist in the same selected folder as regular notes.

When updating an unpacked extension, keep using the same installed extension and folder rather than removing and reinstalling it. KageNote remembers the selected notes folder, but the browser controls its permission. If access is lost, choose **Reconnect folder** in Options and choose **Allow on every visit**, so access lasts without Options open. With only **Allow**, access ends when you close Options. If you deny or dismiss the **Allow on every visit** prompt more than three times, Chrome stops offering it.

The first prompt for a folder has only **Allow**. To get **Allow on every visit**, choose **Allow**, close Options, reopen it and click **Reconnect folder** again.

If the browser asks again after every restart, it is clearing site permissions when it closes, which erases the saved folder access and the **Allow on every visit** choice. In Microsoft Edge, open `edge://settings/privacy/clearBrowsingData/clearOnClose` in that profile and turn off **Site permissions**.

The panel is two-thirds of the viewport height. Options controls its position, width, hover zones, timings, shortcuts, opening view and workspace, theme, and history interval and retention. Press **⌘+'** on macOS or **Ctrl+'** elsewhere to toggle edge detection. Open **Options → Pointer triggers → Edge detection** to see or change its current state. Settings save automatically and apply to open tabs. Options shows the address of your browser's extension shortcuts page, where you can set the browser command.

The default workspaces are **Shodaime**, **Nidaime**, **Sandaime**, **Yondaime**, and **Godaime**. Use **Left** or **Right** to switch workspaces, or hold **Alt** with the arrow key while editing. Choose the opening workspace in Options. On first setup, Shodaime starts with the example from `src/placeholder.md`. Edit that file to change the starter for new workspaces, or edit `1 Shodaime.md` in your notes folder to change the existing note.

Use the arrows in the editor gutter to fold or unfold Markdown heading sections. Preview opens parent sections so all heading levels are visible and starts with sections without subheadings folded. Click a heading or its arrow to toggle its text and any subheadings. Empty sections show an inactive right arrow. Folding changes the view only.

### Folder access in Brave

If the folder picker is unavailable, open `brave://flags/#file-system-access-api` in Brave, set **File System Access API** to **Enabled**, and relaunch. Return to KageNote Options and choose the notes folder. If your Brave build does not offer the flag, use another Chromium-based desktop browser for folder-backed notes. See [Brave’s test plan](https://github.com/brave/brave-browser/issues/18979).

If folder access ends after a browser restart, reopen Options and use **Reconnect folder** on the remembered folder. Choose **Allow on every visit** if your browser offers it. With iCloud Drive, use **Keep Downloaded** in Finder or **Always keep on this device** in Windows File Explorer if the folder or files are available only online.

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

[Requirements and acceptance checklist](requirements.md)
