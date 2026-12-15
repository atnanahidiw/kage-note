# KageNote store listing (all extension stores)

One package, one description and one set of images serve every store. Only the account setup and a few form fields differ (see "Stores" at the end of this file).

## Where KageNote can be published

KageNote saves notes through the File System Access API (`showDirectoryPicker`). Only Chromium-based browsers ship it, so every target is a Chromium store:

| Store | Browsers it serves | Status |
|---|---|---|
| Chrome Web Store | Chrome, Brave, Vivaldi, Arc, Yandex and other Chromium browsers that install from it | Submit |
| Microsoft Edge Add-ons | Edge | Submit |
| Opera add-ons | Opera, Opera GX | Submit |
| Naver Whale Store | Whale | Submit |

Firefox (AMO) and Safari (App Store) cannot be targets: neither browser supports `showDirectoryPicker`, and both vendors have said they oppose it. A port would need a different storage design.

Keep the listing text free of browser and store brand names. Edge rejects listings that mention "Chrome", and Opera rejects extensions that use Opera branding. Say "your browser" and "the extension shortcuts page" instead.

## Package

Upload `build/kage-note.zip` to every store. `scripts/build-release.sh` builds it and bumps the version. `manifest.json` in the repo keeps the placeholder version `1.1YYYY.2MMDD.3HHMM`; do not commit the stamped one. To publish the public download, push the `v<version>` tag the script prints: `.github/workflows/release.yml` stamps that version into the manifest, builds the same zip and attaches it to a GitHub release, which the website and README link to (`https://github.com/atnanahidiw/kage-note/releases/latest/download/kage-note.zip`). (`webstore/kagenote.zip` is an older build.)

- The manifest is at the archive root, with no `update_url` and no remote code.
- `src/icons/ico.png` (unused 2.6 MB source artwork) is excluded.
- Name and short description come from `manifest.json`:
  - **Name:** KageNote
  - **Short description / summary** (113 characters; Chrome allows 132): Your loyal retainer in the shadows, always ready to answer your summons whenever you need to jot something down.
- **Version:** must be higher than any earlier upload to the same store. `scripts/build-release.sh` bumps it. Use the same version everywhere so support reports match.

## Category and language

Productivity · English

## Description

1,665 characters (Edge requires 250 to 10,000). Browser-neutral and store-neutral, so it works unchanged in every store.

Your loyal retainer in the shadows, always ready to answer your summons whenever you need to jot something down.

Unseen at the edge,
a brush waits in the shadow.
Speak, and it will write.

Kage means "shadow." KageNote serves quietly at the edge of every page. Summon it and a small Markdown notepad steps into view. Dismiss it and it bows out, leaving your page as it was.

THE SUMMONING
• Hover at the top center of a page, or at any edge or corner you appoint
• Press Cmd+/ on Mac or Ctrl+/ elsewhere
• Press Alt+Shift+N, or click the toolbar button
Where the browser forbids entry, your retainer answers in a window of its own.

THE FIVE SCROLLS
• Five workspaces, switched with the arrows or the keyboard
• Markdown preview with tables, task lists, and sections that fold by heading
• Every word kept as a plain .md file in a folder you choose, saved automatically
• A record of earlier versions, ready to review and restore
• Numbered sync-conflict copies laid side by side, for you to settle
• Side, position, width, light or dark theme, and opening workspace, as you command

SWORN TO SECRECY
KageNote makes no network requests of its own, and your writing stays in your folder. Keep it in OneDrive, iCloud Drive, or Dropbox and your notes follow you between devices. Files are named in workspace order (for example "1 Shodaime.md"), so any text editor can open them.
Even in private windows, your retainer writes to the same folder, so nothing is lost when the window closes.

FIRST ORDERS
Open KageNote's options and appoint a notes folder. Your retainer then stands ready. Change the shortcut on your browser's extension shortcuts page.

## Images

| Asset | File | Chrome | Edge |
|---|---|---|---|
| Store icon / logo | `logo-300x300.png` | Use `../src/icons/icon128.png` (128 × 128) | 300 × 300 ✅ |
| Small promo tile | `promo-440x280.png` | 440 × 280 ✅ | 440 × 280 ✅ |
| Screenshots | `screenshot-preview.png`, `screenshot-editor.png`, `screenshot-dark-preview.png`, `screenshot-history.png` | 1280 × 800, up to 5 ✅ | 1280 × 800, up to 6 ✅ |

Recreate the screenshots with `node scripts/capture-screenshots.cjs "/path/to/Chromium or Edge"`. The script needs Playwright. It uses a temporary profile and a browser-local folder.

## Privacy answers (same in every store)

**Single purpose**
Provide an accessible, file-backed Markdown notepad while the user browses.

**`storage` permission**
Stores the user's preferences (panel position, theme, triggers, opening workspace) and temporary view state so the note panel and its controls work across tabs and sessions. Notes themselves are saved as files in a folder the user chooses.

**Host access (content script on http, https and file pages)**
Runs the content script on supported pages to show the note panel the user summons and to listen locally for the user-configured hover and keyboard triggers. The script does not read, collect or transmit page contents or browsing history.

**Remote code**
No. All scripts and fonts are bundled. The starter note is loaded from the package. A user may choose to load an external image in a Markdown preview, which the browser fetches from that image's host.

**Data usage**
KageNote handles user-entered note text, workspace titles and revision history. These may contain personal information depending on what the user writes. The data is stored only in the user-selected folder and in browser extension storage. A cloud provider may sync that folder if the user places it in one. Nothing is sent to the developer or to third parties. There is no analytics and no advertising.

**Website / homepage URL**
<https://kagenote.pages.dev/> The notes viewer is at <https://kagenote.pages.dev/preview/>.

**Privacy policy URL**
<https://kagenote.pages.dev/privacy_policy/> (rendered from `privacy-policy.md`). Every store asks for one.

## Notes for reviewers (Chrome: test instructions · Edge: notes for certification · Opera and Whale: notes to the reviewer)

No account or credentials are required.

1. Open the extension's Options page and click "Choose folder". Select an empty local folder and allow read and write access (this uses the File System Access API).
2. Open any normal http or https webpage. Press Cmd+/ on Mac or Ctrl+/ elsewhere. You can also hover at the top center or click the toolbar button. The notepad opens with a starter note.
3. Edit the note and wait for "Saved". The folder now contains files such as "1 Shodaime.md" plus hidden metadata.
4. Click the eye icon to preview Markdown. Use the arrow buttons to switch workspaces.
5. Open Menu → History after an edit and select a revision to review or restore it.
6. Options also controls panel position, theme, opening workspace and history interval.

The extension makes no network requests of its own. The single "storage" permission holds preferences only.

## Opera add-ons: step by step

1. **Account.** Sign in at <https://addons.opera.com/developer/> with an Opera account (free). If you plan to automate uploads later, give the account a password, not only Google sign-in.
2. **Package.** Run `scripts/build-release.sh` and use `build/kage-note.zip`. Opera accepts the same Manifest V3 zip as the other stores. Check that the manifest `name` is "KageNote", with no "Opera" in it.
3. **Upload.** In the developer dashboard choose **Upload extension**, select the zip, and fill in:
   - **Name:** KageNote · **Category:** Productivity · **Language:** English
   - **Summary:** the short description above (113 characters).
   - **Description:** the long description above (it names no browser or store).
   - **Icon:** taken from the package (128 × 128). Upload `logo-300x300.png` if the form asks for a larger one.
   - **Screenshots:** `webstore/opera/screenshot-preview-612x408.png`, `screenshot-dark-preview-612x408.png` and `screenshot-history-612x408.png`. Opera prefers 612 × 408 and takes 1 to 3. They are cropped from the 1280 × 800 store screenshots. Screenshots taken in Opera itself are welcome too.
   - **License:** your choice of distribution license (the form asks for one).
   - **Privacy policy URL** and **support contact**, if asked: <https://kagenote.pages.dev/privacy_policy/> and your support email.
4. **Notes to the reviewer.** Paste:

   > No account is needed. Open the extension's Options page, click "Choose folder" and pick an empty local folder (File System Access API). Then open any http(s) page and click the toolbar button, or press Cmd+/ on Mac or Ctrl+/ elsewhere. Notes save as .md files in that folder.
   >
   > Minified code: src/vendor/codemirror.js is a bundle of the third-party CodeMirror 6 and Lezer libraries (MIT; versions and licences in src/vendor/CODEMIRROR-LICENSES.md) plus KageNote's readable entry file src/vendor/codemirror-entry.mjs. To rebuild it byte for byte: scripts/build-codemirror.sh --check (Node.js and npm; esbuild 0.28.2 with the pinned package versions). src/vendor/jsdiff.js is the unmodified jsdiff library (BSD-3-Clause, src/vendor/JSDIFF-LICENSE). All other code is unminified. The extension makes no network requests of its own.

   If the form has no notes field, send that text to the moderators when they contact you. Opera asks for a download link to the unminified source, so also provide a link to the project source (for example a public repository or a zip of the project) that includes `scripts/build-codemirror.sh`.
5. **Submit and wait.** Moderators test the extension and then publish or return it with reasons. Review can take from days to several weeks; there is no fixed time.
6. **After approval.** Turn the Opera chip on the homepage into a link to the listing, and mark it "Available". You may also swap in Opera's "Get it from Opera add-ons" badge, linked to the listing.

## Website store badges

The homepage (`web/index.html`) lists each store with a one-colour logo and no link while KageNote is unlisted. When a listing goes live, link its item to the listing. You may also swap in that store's official badge, which every store allows only when it links to the live listing:

- Chrome Web Store: "Available in the Chrome Web Store" badge. No pre-approval, resize only, don't make it the page's main element. <https://developer.chrome.com/docs/webstore/branding>
- Microsoft Edge Add-ons: "Get it from Microsoft Edge" badge. Use as provided, 32 px or taller, no recolouring, rotating or animation. <https://learn.microsoft.com/microsoft-edge/extensions/publish/add-ons-badge>
- Opera add-ons: "Get it from Opera add-ons" badge. No pre-approval, use as shown. <https://dev.opera.com/extensions/branding-guidelines>

The badges can't go inside the floating or tilted screenshot frame, because Edge forbids rotating or animating its badge.

## Stores: only these differ

| | Chrome Web Store | Microsoft Edge Add-ons | Opera add-ons | Naver Whale Store |
|---|---|---|---|---|
| Account | Developer registration, one-time fee, 2-Step Verification | Partner Center, free, personal Microsoft account (not work or school) | Opera account, free | Whale developer registration (fee may apply) |
| Icon field | 128 × 128 (`src/icons/icon128.png`) | Logo, 300 × 300 recommended (`logo-300x300.png`) | From the package; upload `logo-300x300.png` if asked | 128 × 128 (`src/icons/icon128.png`) |
| Brand rule | — | No "Chrome" anywhere in the listing | No "Opera" in the title or branding | — |
| Search terms | None | Up to 7 terms, 21 words, 30 characters each: markdown notes · notepad · sidebar notes · quick notes · note taking · scratchpad · local files | Tags field: reuse the Edge terms | None |
| Visibility | Public / Unlisted / Private | Public / Hidden, plus market selection | Public | Public |
| Website field | Homepage URL: <https://kagenote.pages.dev/> | Website: <https://kagenote.pages.dev/> | Homepage: <https://kagenote.pages.dev/> | Homepage: <https://kagenote.pages.dev/> |
| Support contact | Required in the listing | Optional field, but provide one | Provide one | Provide one |
| Review time | Varies, often 1 to 2 days | Up to 7 business days | Can take weeks; plan updates ahead | Often hours to days |

Check each form's current image sizes when you submit, because stores change them. The 1280 × 800 screenshots and 440 × 280 tile here are the most widely accepted sizes. Whale requests only the permissions the extension actually uses, and KageNote asks for `storage` alone.

Before submitting to any store, test the real folder picker, saving and reopening, permission recovery, shortcuts, and the private-window flow in that browser.
