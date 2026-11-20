# KageNote Requirements

An auto-hiding Markdown notepad for Chrome: move to a chosen page edge or press a shortcut, take a note, and return to browsing. Five workspaces share the same saved content across tabs and windows, including incognito windows in the same Chrome profile.

**Status:** An installable unpacked extension is available. The checklist below tracks verification. See [README.md](README.md) for installation and known limits.

## Requirements

[draft.txt](draft.txt) is the source of the product requirements. This document expands it with researched Chrome constraints and proposed behavior for details it leaves open. If they conflict, `draft.txt` takes precedence.

| Requirement | Intended behavior |
| --- | --- |
| Auto-hiding note-taking extension | A compact panel starts hidden and appears on demand. |
| Usual sidebar size | A narrow panel two-thirds of the viewport height, with adjustable width. |
| Eight selectable trigger positions | Choose among four corners and four edge midpoints. |
| `K N` or a custom shortcut | Toggle the panel with the default `K+N` chord or a shortcut configured in Options. |
| Disable corner triggering | Keyboard-only mode removes all pointer trigger zones. |
| Shared content in every window | One collection of spaces per Chrome profile, shared with incognito when enabled. |
| Default or custom persistence location | Save notes and revision diffs as ordinary files in a user-selected folder. |
| Left or right placement | Choose the panel side in Options, independently of the trigger position. |
| Historical diffs and preview | Browse saved revisions, inspect changes, and preview earlier content. |
| Up to five spaces/files | Switch spaces using small `<` and `>` buttons at the top right. |
| Beautiful Markdown preview | Switch from editing to a readable, styled Markdown view through the panel menu. |

**Interpretations added here:** “eight corners” means the eight positions below; `K N` means holding `K` and `N` together, in either order; “all windows” means windows in one Chrome profile. The timings, sizes, storage design, and recovery rules below are proposed defaults, not additional instructions from `draft.txt`.

## Using the panel

1. Hover over the selected trigger zone or press `K+N` while the webpage has focus.
2. Write in the current space. Changes save automatically, with a visible save status.
3. Use the top-right `<` and `>` buttons to move between spaces.
4. Use the preview icon to toggle Markdown. Open the menu icon for **History**, **iCloud conflicts**, or **Options**.
5. Move away from a panel opened by hovering, or press `Esc` to hide it. Hiding never clears the note.

### Trigger positions

These positions belong to the **webpage viewport**, below Chrome's toolbar, rather than the operating system's screen edges:

```text
top-left          top-center          top-right
     +-------------------------------+
     |                               |
middle-left                     middle-right
     |                               |
     +-------------------------------+
bottom-left      bottom-center      bottom-right
```

Options should allow one or more positions, or none for keyboard-only mode. Selecting a trigger on the left must still work when the panel is configured on the right.

### Proposed defaults and settings

| Setting | Default | Customization |
| --- | --- | --- |
| Initial visibility | Hidden on each page load | Always begins hidden; saved content is retained. |
| Panel side | Right | Left or right. |
| Vertical position | Top | Top or bottom. |
| Panel width | 360 CSS px | Resize between 280 and 600 px, capped at the viewport width. |
| Pointer triggers | Top center only | Any combination of the eight positions, or disabled. |
| Trigger geometry | 18 px deep, 128 px along the edge | Adjustable depth and length; overlapping zones are combined. |
| Hover delay | 200 ms | Adjustable to reduce accidental opening. |
| Auto-hide delay | 600 ms | Adjustable; applies when the pointer leaves the panel and the note has no focus. |
| Page shortcut | `K+N` chord | Record another chord in Options; reject unsupported combinations. |
| Browser command | `Alt+Shift+N` (`Option+Shift+N` on macOS) | Configure through `chrome://extensions/shortcuts`. |
| Autosave delay | 500 ms after the last edit | Flush on space changes and deliberate hiding. |
| Spaces | Shodaime, Nidaime, Sandaime, Yondaime, Godaime | Five workspaces are always available. Click the title to rename the active workspace. |
| History interval | 5 minutes | Set hours and minutes in five-minute increments. Set both to 0 for one checkpoint per save. |
| History retention | Latest 100 revisions per space | Configurable; history is stored in files alongside notes. |
| Theme | Follow the system | Light or dark. |
| Persistence | User-selected folder | Choose or change the folder in Options. |

The panel stays open while it contains keyboard focus, the pointer, a menu, or a history dialog. It auto-hides when the pointer leaves and the panel no longer has focus. The page chord toggles the panel. Do not collapse it during typing, text selection, or IME composition. `Esc` closes an open menu/dialog first, then hides the panel and returns focus to the page.

The page shortcut must ignore auto-repeat, IME composition, and input in text fields, textareas, editable elements, and embedded editors. Clear held-key state when the page loses focus. Shortcut recording and the KageNote editor must not trigger the page chord. Browser shortcuts may be reserved or already assigned; show the actual binding instead of assuming the proposed default was registered. Chrome's Commands API requires a modifier, so an unmodified two-letter chord needs a page key listener. See the [Commands API requirements](https://developer.chrome.com/docs/extensions/reference/api/commands#key-combination-requirements).

Keyboard-only mode removes the hover zones without disabling shortcuts. The toolbar icon remains an alternative way to open notes. Icon buttons need accessible names, visible focus, keyboard operation, and usable contrast; respect reduced-motion preferences.

## Spaces and shared content

Each space is one Markdown document with a stable ID, title, content, update time, and revision number. A space has its own history. Renaming moves both workspace files to the new title while preserving its identity and revisions.

The top-right controls show the current title and position, for example `Work  2/3  <  >`. Navigation wraps between the five workspaces. Flush pending edits before switching. Keep the active space and editor scroll position local to each tab so switching in one window does not move another window's editor.

Saved edits, space titles, and settings propagate to all open KageNote views. For idle views, target an update within one second after a successful save. If another view has an unsaved draft of the same space, preserve it and offer a comparison before replacing anything. Editing different spaces should never produce a conflict.

Serialize writes through the background service worker and include the revision being edited in every save request. Reject stale writes, retain the competing draft, and let the user choose or combine versions. A last-write-wins overwrite would lose notes when two windows edit together. Reload authoritative state from the files whenever the worker restarts.

### Incognito behavior

Users must enable **Allow in incognito** under KageNote's details at `chrome://extensions`. Chrome documents this setting in [Manage your extensions](https://support.google.com/chrome/answer/2664769?hl=en).

Use a proposed `"incognito": "spanning"` manifest setting so regular and incognito content scripts reach the same writer and the same user-selected files. Chrome requires the user to enable incognito access. See [Manifest: Incognito](https://developer.chrome.com/docs/extensions/reference/manifest/incognito).

**Notes written in incognito intentionally remain after incognito windows close and appear in regular windows.** Explain this in Options beside the incognito instructions. Sharing stops at the Chrome profile boundary; separate profiles, Guest sessions, browsers, and devices have separate stores. Cloud sync is outside the initial scope.

## Saving, files, and recovery

### File storage

Notes and their revision history are ordinary files in a user-selected folder. Each workspace has an editable Markdown file for its latest contents and a JSON file for metadata and ordered reverse diffs, for ten files across five workspaces. These files are the source of truth; do not store note text or revision history in `localStorage`, `chrome.storage.local`, IndexedDB, or an extension-private mirror. Settings and directory handles may be stored separately. Selecting a folder and granting write permission are required before saving. Offer a suggested folder name, but do not assume Chrome can silently create or access a default path.

Use `showDirectoryPicker({ mode: "readwrite" })` from a user gesture and retain the directory handle in extension-origin IndexedDB. Check permission before access and provide a reconnect action when needed. Permission may need to be granted again. See the [File System Access guide](https://developer.chrome.com/docs/capabilities/web-apis/file-system-access).

Read note files on opening and refresh them while the panel is active. Before saving, compare the file with the version the editor opened. Merge independent changes with a known common base and ask for a decision when changes overlap. Let users review and resolve numbered iCloud Markdown copies while retaining the original copies on disk. Capture replaced content as a reverse diff so it remains recoverable. Serialize KageNote writes and coordinate history and note updates so interrupted writes can be detected and recovered; do not report success until both are durable.

Show saving and error states. If the folder is unavailable, permission is denied, or a write fails, preserve the unsaved draft so the user can retry or copy it and do not claim it was saved. The user can change the selected folder in Options; changing folders must not delete the previous files.

Allow users to restore portable backups of note files, diff history, and settings. Validate imports and preview replacements before applying them.

## History and diff preview

Advance the save revision on each content change for conflict detection. Group autosaves within the configured interval into a single history checkpoint. Cursor movement and unchanged saves do not create checkpoints. Store only ordered reverse line-based diffs with timestamp, space ID, and parent revision in a separate history file. Reconstruct older versions by applying diffs backwards from the current note file; do not store full snapshots. Pruning must retain a contiguous chain.

The History view should provide:

- A newest-first list of revisions with line changes, numbered consecutively from the oldest retained revision, with local date/time, a short change summary, and up to five visible rows before scrolling.
- Added and removed lines, with labels as well as color.
- The complete selected revision as plain text in a collapsed section.
- A **Back** button that returns to the workspace menu.
- A comparison from the selected revision to the current note.
- **Restore this version**, which creates a new revision and preserves the current version in history.

Previewing history is read-only until Restore is chosen. Keep current drafts and editor position when opening or closing history.

## Markdown preview

The preview icon switches the current workspace between **Edit** and **Markdown preview** without changing its source. Preview should support headings, lists, task lists, links, blockquotes, tables, inline code, and fenced code blocks, with readable typography, spacing, light/dark colors, and horizontal scrolling for long code or tables.

Bundle the Markdown renderer, sanitizer, styles, and fonts locally so editing and preview work offline. Marked plus DOMPurify is one candidate; Marked explicitly warns that it does not sanitize generated HTML. See [Marked's security guidance](https://marked.js.org/#usage). Treat note text and imported backups as untrusted input, disable raw HTML, sanitize rendered output, and reject executable URL schemes in links.

Remote images should require an explicit load action to avoid background network requests from note previews. Open external links in a new tab with `noopener` and `noreferrer`. History preview uses the same renderer and sanitation rules as current notes.

## Chrome architecture and limits

The proposed implementation uses Manifest V3, a background service worker, a content script for trigger detection, an extension-owned editor frame, and a full Options page. Plain HTML, CSS, and JavaScript are sufficient; no framework or package manager has been selected.

### Why a page overlay

Use a fixed panel over the webpage, styled like a sidebar. This is a design inference from the hover requirement: Chrome's native `sidePanel.open()` requires a user gesture, so passive pointer hover cannot be relied on to open it. An overlay also allows KageNote to control left/right placement directly. See the [Side Panel API](https://developer.chrome.com/docs/extensions/reference/api/sidePanel#programmatically-open-the-side-panel-on-user-interaction).

The overlay covers part of the page rather than resizing Chrome's content area. Inject one trigger controller in the top-level document; do not create duplicate panels in every iframe. Hover and the page chord only operate where the content script runs and receives input. A cross-origin embedded page may consume keyboard events; use the browser command or toolbar when that happens.

Keep note text and preview inside an extension-origin iframe, with only trigger and visibility controls in the host page. Content-script isolation separates JavaScript environments but shares the host DOM, so a plain page textarea or Shadow DOM alone must not be treated as a privacy boundary. Use validated extension messages for note access, restrict storage access to trusted extension contexts, and expose only the resources needed for the frame. See [Content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts).

### Proposed permissions

| Declaration | Purpose |
| --- | --- |
| `storage` | Persist extension settings only; never use it as the source of truth for note text or history. |
| Content-script matches for `http://*/*` and `https://*/*` | Make page triggers available automatically on permitted websites. Site access is necessary even in keyboard-only mode for the page chord. |
| Optional `file:///*` content-script access | Run on local file pages only when declared and separately enabled by the user. |
| `commands` manifest entry | Register a browser shortcut; this is a manifest key, not a permission. |
| `incognito: "spanning"` | Use the proposed shared writer when incognito access is enabled; also a manifest key. |
| Narrowly scoped web-accessible resources | Allow the editor frame to load in supported host pages. This is a manifest declaration, not a permission. |

Automatic page triggers need persistent site access; `activeTab` alone only grants temporary access after a user action. Chrome's [content-script documentation](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts#inject-with-static-declarations) describes static matching, and [match patterns](https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns#special-cases) explains local-file access.

No account, analytics, note upload, page-content collection, or browsing-history collection is planned. Folder access comes from the picker, not a general filesystem permission. Bundle executable dependencies inside the extension; Manifest V3 restricts remotely hosted code. See [Chrome's remote-code guidance](https://developer.chrome.com/docs/extensions/develop/migrate/remote-hosted-code).

### Unsupported pages and access restrictions

Plan for pages where Chrome prohibits content-script injection, including browser-internal pages such as `chrome://settings`, the Chrome Web Store, and other extensions' pages. A browser shortcut cannot bypass an injection restriction. See MDN's [content-script restrictions](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Content_scripts#restricted_domains). The toolbar/browser-command fallback should open a standalone extension editor when the overlay is unavailable. In spanning incognito mode, Chrome restricts extension pages in incognito main frames; open that fallback in a regular window instead and explain the transition. See [incognito mode restrictions](https://developer.chrome.com/docs/extensions/reference/manifest/incognito#spanning-mode).

Withheld site permission also prevents automatic triggers; show how to enable access. Local file pages require **Allow access to file URLs** in extension details. Automatic triggers are limited to supported document viewports, not Chrome's toolbar or other desktop applications.

## Implementation acceptance checklist

The boxes track manual desktop Chrome verification. Automated checks exercise stale saves, reverse diffs, simulated interruptions, external edits, backup validation, and preview rendering.

- [ ] New tabs and browser restarts begin with the panel hidden and saved notes intact.
- [ ] All eight positions open the panel on both panel sides; delays and width settings apply correctly.
- [ ] Keyboard-only mode removes all hover zones; `K+N`, custom chords, toolbar opening, and browser commands work in their supported contexts.
- [ ] Typing in webpage editors, IME composition, repeated keys, and losing focus do not cause accidental activation.
- [ ] Auto-hide respects focus, selection, menus, and dialogs. The page chord toggles the panel.
- [ ] The panel, menu, space controls, and history work with the keyboard, visible focus, and light/dark themes.
- [ ] Five workspaces are available automatically and can be renamed and switched without mixing their text or history.
- [ ] Edits propagate between regular and permitted incognito windows; simultaneous same-space edits preserve both versions.
- [ ] Switching spaces in one tab does not change another tab's selected space or cursor position.
- [ ] Autosave status reflects completed file writes; worker restarts, permission errors, and failed saves preserve unsaved drafts and expose recovery actions.
- [ ] Folder selection, restart/reconnection, denied permission, collisions, external edits, and disconnected/full disks preserve unsaved drafts and report failures.
- [ ] Restoring a JSON backup preserves content, metadata, and retained history.
- [ ] Diff-only history reconstructs correctly after pruning; preview is read-only and restoration creates a new revision.
- [ ] Markdown renders the listed syntax; hostile HTML/links stay inert and remote images make no request until approved.
- [ ] Notes are not readable through the host page DOM; malformed or untrusted messages cannot read or alter notes.
- [ ] Restricted pages and withheld site access provide a working fallback; incognito fallback follows spanning-mode limits.
- [ ] Manually verify the supported flows in current desktop Chrome on Windows, macOS, and Linux before declaring platform support.

## Development and installation

Load the extension unpacked as described in [README.md](README.md). The manual desktop Chrome acceptance checklist is still open.

Once an unpacked extension exists, the intended development flow is to open `chrome://extensions`, enable **Developer mode**, select **Load unpacked**, and choose the directory containing its manifest. Configure site access, optionally enable incognito, and check the shortcut binding before testing. This is Chrome's documented [unpacked-extension workflow](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked).

Keep `draft.txt` as the original brief. Update the project status and setup instructions in [README.md](README.md), and the acceptance checklist in this document, when working code and runtime evidence are available.
