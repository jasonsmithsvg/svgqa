# URL Debugger & Preview

A React + Tailwind tool for QA‑inspecting marketing pages. It loads a target
URL in an iframe (Desktop or 375px Mobile), and reports live on:

- **Optimizely** — presence, account/project/SDK key, active experiments and
  variations.
- **Google Tag Manager** — presence, container ID(s), `dataLayer` size.
- **TrustedForm** — presence and the resulting Certificate URL / Token once
  the script generates one.
- **URL → hidden input mapping** — every query‑string param is checked
  against `<input type="hidden">` elements in the loaded DOM, with a green
  check / amber warning / red X for match / mismatch / missing.

## Stack

- React 19 + Vite 6
- Tailwind CSS 3
- `lucide-react` for icons
- A tiny Express proxy (`server/proxy.js`) for CORS / iframe embedding

## Getting started

```bash
npm install
npm run dev
```

This boots two processes via `concurrently`:

| Process | Port  | What it does                                    |
| ------- | ----- | ----------------------------------------------- |
| `web`   | 5173  | Vite dev server — the React UI                  |
| `proxy` | 5174  | Express CORS / X‑Frame‑Options stripping proxy  |

Vite's dev server forwards `/proxy` to the Express service, so the iframe
src is just `/proxy?url=https://target.example.com` — same origin as the
parent app.

## Why a proxy? (CORS handling)

To detect Optimizely / GTM / TrustedForm and scrape hidden inputs, the
parent app needs to read the iframe's `contentWindow` and
`contentDocument`. Browsers block that whenever the iframe is on a
different origin (the Same‑Origin Policy), and many sites also send
`X-Frame-Options: DENY|SAMEORIGIN` or `Content-Security-Policy:
frame-ancestors …` to forbid embedding entirely.

There are three workable strategies; this project ships **#1** by default
and is structured so #2 / #3 are easy drop‑ins.

### 1. Local proxy (the default)

`server/proxy.js` is an Express service that, for any request to
`/proxy?url=…`:

1. Fetches the target server‑side.
2. **Strips** `X-Frame-Options` and any `frame-ancestors` directives from
   the upstream `Content-Security-Policy`.
3. Rewrites `href` / `src` / `action` / `srcset` / inline `url(...)`
   references so subsequent requests stay on the proxy origin.
4. Injects a `<base>` tag and a tiny readiness flag.

Because the iframe is now served from `http://localhost:5173`, it shares
an origin with the React app — `iframe.contentWindow.optimizely`,
`iframe.contentWindow.google_tag_manager`, and
`iframe.contentDocument.querySelectorAll('input[type=hidden]')` all
work.

Caveats:

- Pages with strict SPA / framework routing or rigid absolute‑URL JS may
  break under naïve HTML rewriting. The proxy only rewrites HTML and
  CSS; JS‑constructed URLs that don't go through `<link>`/`<script>`/
  `fetch()` may need additional handling.
- The proxy is intended for local QA. Don't expose it publicly without
  authentication / allow‑listed targets.

### 2. Chrome Extension bridge

A more robust approach for production sites is a companion Chrome
extension that uses `chrome.scripting.executeScript` (with
`"all_frames": true`) to inject a small content script into the iframe.
The content script `postMessage`s a snapshot of `window.optimizely`,
`window.google_tag_manager`, `document.querySelectorAll('input[hidden]')`,
etc. back to the parent app via `window.parent.postMessage(...)`.

Sketch:

```jsonc
// manifest.json (MV3)
{
  "manifest_version": 3,
  "name": "URL Debugger Bridge",
  "version": "1.0",
  "permissions": ["scripting", "tabs"],
  "host_permissions": ["<all_urls>"],
  "content_scripts": [{
    "matches": ["<all_urls>"],
    "all_frames": true,
    "js": ["bridge.js"],
    "run_at": "document_idle"
  }]
}
```

```js
// bridge.js
function snapshot() {
  return {
    optimizely: !!window.optimizely,
    gtm: Object.keys(window.google_tag_manager || {}),
    trustedForm:
      document.querySelector('input[name="xxTrustedFormCertUrl"]')?.value ||
      null,
    hidden: [...document.querySelectorAll('input[type="hidden"]')].map(i => ({
      name: i.name, value: i.value
    })),
  };
}
setInterval(() => {
  window.parent.postMessage({ source: "svgqa-bridge", payload: snapshot() }, "*");
}, 1500);
```

The React app would then `window.addEventListener('message', …)` and
merge the payload into its existing detection state. This avoids the
proxy entirely and works on any site the user can browse to.

### 3. Headless browser snapshot (CI / non‑interactive)

For automated checks (e.g. running this against a list of URLs in CI),
spin up Puppeteer or Playwright server‑side, navigate to the target,
evaluate `window.optimizely` / `window.google_tag_manager` / scrape
`input[type=hidden]`, and stream the JSON back to the UI. This trades
"live preview" for "works against any site, no DOM rewriting".

## Project layout

```
server/proxy.js                 Express CORS / X-Frame-Options proxy
src/main.jsx                    React entry
src/App.jsx                     Top-level layout + polling loop
src/components/TopBar.jsx       URL input, viewport toggle, proxy switch
src/components/IframePreview.jsx  Iframe with desktop / 375px mobile widths
src/components/TrackingSidebar.jsx  Optimizely / GTM / TrustedForm cards
src/components/ParamPanel.jsx   URL params ↔ hidden input table
src/lib/detect.js               Pure detection helpers (unit-testable)
```

## Notes on detection

- **Optimizely** uses the public Web SDK API
  (`window.optimizely.get('data' | 'state')`) which exposes `sdkKey`,
  `accountId`, `projectId`, active experiment IDs and variation map.
- **GTM** is identified by `window.google_tag_manager` and the
  `GTM-XXXXXX` keys it contains. `dataLayer` length gives a sanity
  signal for whether events have fired.
- **TrustedForm** is detected by the script tag pattern
  (`api.trustedform.com`, `trustedform.js`) and the presence of the
  `xxTrustedFormCertUrl` / `xxTrustedFormToken` hidden inputs that the
  script populates after page interaction. The cert URL only appears
  once TrustedForm has built it, so the UI surfaces "Script present,
  awaiting certificate generation" until then.

The detection runs on a 1.5s polling interval (these scripts load and
populate state asynchronously, so a single check at iframe `load` is
unreliable).
