# Auto Approve

A Chrome extension (Manifest V3) that automatically approves confirmation
dialogs, consent banners and permission popups on the web — so you stop
clicking "OK / Allow / Accept" all day.

## What it does

Auto Approve works on three layers, on every http/https page:

1. **Native page dialogs** — `window.confirm()` is answered with *OK*,
   `window.alert()` boxes are dismissed instantly, `window.prompt()` is
   answered with a value you choose, and "Leave site?" (`beforeunload`)
   dialogs are suppressed so navigation is never blocked.
2. **Consent banners** — well-known cookie/GDPR banner buttons
   (OneTrust, Cookiebot, CookieYes, Funding Choices, Usercentrics,
   TrustArc, Quantcast, LinkedIn, …) are clicked automatically.
3. **Keyword engine** — any visible button whose label is an approval
   phrase ("OK", "Yes", "Allow", "Accept all", "Continue", "同意",
   "Accepter", "موافق", …) is clicked. Cancel phrases ("Cancel",
   "Block", "Not now", "拒绝", …) are never clicked, and in safe mode
   money/destructive contexts (pay, buy, delete, subscribe, …) are
   skipped.

You can also define **custom CSS selectors** to auto-click any element on
any site — including a specific web app or AI tool "Approve" button.

A badge on the toolbar icon counts how many actions were auto-approved,
and the popup lists the most recent ones.

## Installation

### From the zip (quickest)

1. Unzip `auto-approve-extension-v1.0.0.zip`.
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the unzipped
   `auto-approve-extension` folder.

### From this repository

```bash
git clone https://github.com/mohamedahmedzahi/auto-approve-extension.git
```

Then follow steps 2–4 above, selecting the cloned folder.
(No build step and no npm install are required.)

## Quick start

- Click the toolbar icon to open the popup.
- **Enable Auto Approve** — master switch.
- **This site** — pause the extension on the current site.
- **Safe mode** — keep it on to never click pay/delete/subscribe buttons.
- **Auto-leave dialogs** — suppress "Leave site?" popups.
- **Settings** — full options (see below).

## Settings reference

| Setting | Default | Description |
| --- | --- | --- |
| Enable Auto Approve | on | Master switch for every site |
| Safe mode | on | Skip buttons in pay / delete / subscribe contexts |
| Click delay | 250 ms | Wait before clicking an approval button |
| Auto-accept `confirm()` | on | `window.confirm` always returns true |
| Auto-close `alert()` | on | Alerts are suppressed |
| Auto-answer `prompt()` | off | Return the configured text |
| Suppress "Leave site?" | on | Navigation is never blocked |
| Built-in consent selectors | on | Click known cookie banner buttons |
| Approve / cancel / danger words | built-in lists | Editable, multi-language |
| Custom selectors | empty | Element + site pattern pairs |
| Paused sites | empty | Per-site pause list |

Settings can be exported and imported as JSON.

## Custom selectors (auto-approve anything)

Add a CSS selector plus an optional site pattern:

- **Hostname pattern** — `example.com` (subdomains included, `www` ignored)
- **URL glob** — `*://*.example.com/*`
- **Empty pattern** — applies on every site

Example — auto-click the "Approve" button of an AI tool you use:

| Pattern | Selector |
| --- | --- |
| `app.your-ai-tool.com` | `button.approve-btn` |
| *(empty = all sites)* | `#consent-banner .btn-primary` |

Custom selectors bypass the keyword engine and safe mode — they express
explicit intent — but they still respect the master switch and per-site
pause.

## Safety

- **Safe mode (on by default)** never clicks a button whose label or
  dialog context contains money or destructive words (pay, purchase,
  delete, unsubscribe, 支付, 删除, …).
- Cancel and deny phrases are always ignored, and matched on word
  boundaries ("ok" never matches "book").
- At most 100 clicks happen per page load — no runaway clicking.
- Nothing ever leaves your browser: no network calls, no analytics,
  no accounts. All settings and counters live in `chrome.storage.local`.

## Limitations (honest ones)

- **Chrome's own permission prompts** — camera, microphone,
  notifications, downloads, location, HTTP authentication, WebUSB — are
  rendered by the browser outside of web pages. No extension can (or
  should) auto-approve those; they are out of reach by design.
- OS-level dialogs (file pickers, print dialogs) and CAPTCHAs cannot be
  approved either.
- Approvals that happen entirely server-side (with no button in the
  page) obviously cannot be clicked. If an approval gate has a DOM
  button (e.g. an AI tool's "Approve" button), use a custom selector.
- Elements inside closed shadow DOM are not reached by the keyword
  engine; custom selectors work for elements exposed via `::part` or
  slotted light DOM.

## Development

```bash
# unit tests for the matching engine
node tests/rules.test.js

# syntax check every script
for f in background.js content.js injected.js popup.js options.js lib/rules.js; do
  node --check "$f"
done

# optional toolbar icons (requires Pillow)
python tools/make_icons.py
```

The same checks run on every push via
[GitHub Actions](.github/workflows/ci.yml).

The manifest ships without icon entries so the repo loads with zero
build steps; run `tools/make_icons.py` if you want icons and add the
printed block to `manifest.json`.

### Project layout

```
manifest.json          MV3 manifest
background.js          service worker: defaults, stats, badge, broadcast
content.js             scanning engine (isolated world, every frame)
injected.js            page-context overrides (confirm/alert/prompt/beforeunload)
lib/rules.js           shared word lists + matching engine (unit tested)
popup.html/css/js      toolbar popup
options.html/css/js    full settings page
tests/rules.test.js    unit tests
tools/make_icons.py    optional icon generator
```

## License

[MIT](LICENSE)
