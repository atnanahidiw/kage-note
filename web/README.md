# KageNote website

Live at <https://kagenote.pages.dev/>.

The site has three pages. Run it through an HTTP server so the browser can resolve the root-relative asset paths and load the privacy policy Markdown.

| Route | Page |
| --- | --- |
| `/` | KageNote homepage and screenshots |
| `/preview/` | Read-only Markdown viewer for notes selected on the device |
| `/privacy_policy/` | Rendered privacy policy |

## Run locally

From the repository root, run the following command. The local server uses Python 3.

```sh
./scripts/serve-web.sh
```

Open the printed localhost URL. The default port is `47821`. The script checks for a free port if that one is in use. For a specific starting port, pass it as an argument, for example `./scripts/serve-web.sh 8080`. The server also listens on the local network, so another device on the same Wi-Fi can use the printed network URL when available. Press `Ctrl+C` to stop it.

## Package for Cloudflare Pages

From the repository root, run the packaging script. It uses `zip` and refreshes the site assets before building.

```sh
./scripts/package-cloudflare.sh
```

Upload `web/kagenote-site.zip` in the Cloudflare Pages dashboard using Direct Upload, or deploy the unpacked output with Wrangler. Replace `kagenote` if your Pages project uses a different name. [Cloudflare Direct Upload guide](https://developers.cloudflare.com/pages/get-started/direct-upload/)

```sh
npx wrangler pages deploy web/dist --project-name kagenote
```

## Source and generated files

| Path relative to this README | Purpose |
| --- | --- |
| `index.html`, `preview/index.html`, `privacy_policy/index.html` | Editable website pages |
| `src/` | Generated copies of the extension stylesheet, Markdown renderer, workspace helpers, fonts, and icons from `../src/` |
| `shots/`, `privacy-policy.md` | Generated copies of screenshots and the policy from `../webstore/` |
| `dist/` | Generated upload folder with the complete site, including Cloudflare `_headers` and `_redirects` |
| `kagenote-site.zip` | ZIP of the same deployment files |

The homepage HTML needs the shared fonts, icons, and screenshots. Its viewer and privacy links also need the other pages and their assets. On a fresh checkout, make sure `webstore/screenshot-*.png` and `webstore/privacy-policy.md` are available before running either script.

Generated files are Git-ignored. You can delete `dist/` after packaging if you plan to upload the ZIP. You can also delete the copied assets between runs. Both scripts regenerate them, or you can refresh just the assets with `./scripts/sync-web.sh` from the repository root.
