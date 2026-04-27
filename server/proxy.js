/**
 * Local CORS / iframe-embedding proxy.
 *
 * Why this exists:
 *  - Browsers block cross-origin iframes from being inspected (the SOP).
 *  - Many sites also send `X-Frame-Options: DENY/SAMEORIGIN` or
 *    `Content-Security-Policy: frame-ancestors ...` to prevent embedding
 *    altogether.
 *
 * What it does:
 *  - GET /proxy?url=<encoded URL> fetches the target server-side.
 *  - Strips X-Frame-Options and any frame-ancestors directives in CSP.
 *  - Rewrites <a href>, <link href>, <script src>, <img src>, form actions,
 *    and CSS url(...) so subsequent requests stay on the same proxy origin.
 *  - Injects a <base> tag so relative requests still work, and a small
 *    bootstrap script that exposes `__svgqaReady` for the parent app to
 *    detect that the document finished loading.
 *
 * Result: the iframe is same-origin with the parent app, so the React UI
 * can read iframe.contentDocument and iframe.contentWindow to detect
 * Optimizely, GTM and TrustedForm.
 */
import express from "express";

const app = express();
const PORT = process.env.PROXY_PORT ? Number(process.env.PROXY_PORT) : 5174;

const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailers",
  "transfer-encoding",
  "upgrade",
  "content-encoding",
  "content-length",
]);

function buildProxiedUrl(targetUrl) {
  return `/proxy?url=${encodeURIComponent(targetUrl)}`;
}

function rewriteHtml(html, baseUrl) {
  const base = new URL(baseUrl);

  const absolutize = (raw) => {
    if (!raw) return raw;
    const trimmed = raw.trim();
    if (
      !trimmed ||
      trimmed.startsWith("data:") ||
      trimmed.startsWith("blob:") ||
      trimmed.startsWith("javascript:") ||
      trimmed.startsWith("mailto:") ||
      trimmed.startsWith("tel:") ||
      trimmed.startsWith("#")
    ) {
      return raw;
    }
    try {
      const abs = new URL(trimmed, base).toString();
      return buildProxiedUrl(abs);
    } catch {
      return raw;
    }
  };

  let out = html;

  // 0. Mask <script> bodies so URL rewriting can't touch them. JS code
  //    legitimately uses `new URL(...)` / property chains like
  //    `window.location.href` that look enough like CSS `url(...)` calls
  //    or attribute values to confuse naive regex rewriting.
  const scriptBodies = [];
  const SCRIPT_TOKEN = (i) => `\u0000__SVGQA_SCRIPT_${i}__\u0000`;
  out = out.replace(
    /(<script\b[^>]*>)([\s\S]*?)(<\/script\s*>)/gi,
    (_m, open, body, close) => {
      const i = scriptBodies.push(body) - 1;
      return open + SCRIPT_TOKEN(i) + close;
    },
  );

  // Strip any upstream <base> tags. We want all root-relative URLs (which
  // we've rewritten to /proxy?url=...) to resolve against the iframe's
  // actual origin (the proxy), NOT the original site.
  out = out.replace(/<base\b[^>]*>/gi, "");

  // Rewrite href / src / action attributes.
  out = out.replace(
    /(\s(?:href|src|action|formaction)\s*=\s*)(['"])([^'"]*)\2/gi,
    (_m, attr, q, val) => `${attr}${q}${absolutize(val)}${q}`,
  );

  // Rewrite srcset entries.
  out = out.replace(
    /(\ssrcset\s*=\s*)(['"])([^'"]*)\2/gi,
    (_m, attr, q, val) => {
      const rewritten = val
        .split(",")
        .map((part) => {
          const segs = part.trim().split(/\s+/);
          if (!segs[0]) return part;
          segs[0] = absolutize(segs[0]);
          return segs.join(" ");
        })
        .join(", ");
      return `${attr}${q}${rewritten}${q}`;
    },
  );

  // Rewrite url(...) inside inline styles / <style> blocks. Note: we
  // already masked <script> bodies above, but use a case-sensitive match
  // anyway so JS `URL()` constructors are never touched even if they
  // appear in attributes.
  out = out.replace(/\burl\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, q, val) => {
    const v = (val || "").trim();
    // Skip values that don't look URL-shaped (defensive against ever
    // matching JS-like content).
    if (!q && /^[a-zA-Z_$][\w$]*(?:\.[a-zA-Z_$][\w$]*){2,}/.test(v)) {
      return m;
    }
    return `url(${q}${absolutize(val)}${q})`;
  });

  // Strip Subresource Integrity — we mutate responses, so SRI hashes will
  // fail and block stylesheets/scripts. Also strip `crossorigin` on
  // <link>/<script> for the same reason.
  out = out.replace(/\s+integrity=(['"])[^'"]*\1/gi, "");
  out = out.replace(/\s+crossorigin(=(['"])[^'"]*\2)?/gi, "");

  // Strip CSP <meta> tags (they can block inline scripts and rewritten
  // resources from non-original origins).
  out = out.replace(
    /<meta[^>]+http-equiv=["']?Content-Security-Policy(?:-Report-Only)?["']?[^>]*>/gi,
    "",
  );

  // Bootstrap script: route JS-built URLs that point at the original
  // origin (or are relative to it) through the proxy at runtime, AND
  // make window.location reflect the original URL so the page's own
  // URL-param logic (e.g. landing-page tag managers populating hidden
  // form fields from utm params) works the same as in production.
  const bootstrap = `
<script>
(function () {
  var ORIGIN = ${JSON.stringify(base.origin)};
  var PAGE   = ${JSON.stringify(baseUrl)};

  // 1. Rewrite the URL bar (same-origin replaceState is allowed) so that
  //    window.location.search / .pathname / .href reflect the ORIGINAL
  //    URL. This is the critical bit for sites whose JS reads
  //    \`new URLSearchParams(window.location.search)\` to populate
  //    hidden inputs from utm params, gclid, etc.
  try {
    var pageUrl = new URL(PAGE);
    var newPath = pageUrl.pathname + pageUrl.search + pageUrl.hash;
    if (history && typeof history.replaceState === "function") {
      history.replaceState(null, "", newPath);
    }
  } catch (e) {}

  function toProxy(raw) {
    if (raw == null) return raw;
    var s = String(raw);
    if (!s) return s;
    if (/^(?:data:|blob:|javascript:|mailto:|tel:|#)/i.test(s)) return s;
    if (s.indexOf("/proxy?url=") === 0) return s;
    if (/^https?:\\/\\/[^/]+\\/proxy\\?url=/i.test(s)) return s;
    try {
      var abs = new URL(s, PAGE).toString();
      return "/proxy?url=" + encodeURIComponent(abs);
    } catch (e) { return s; }
  }
  // fetch
  if (window.fetch) {
    var origFetch = window.fetch;
    window.fetch = function (input, init) {
      try {
        if (typeof input === "string") {
          input = toProxy(input);
        } else if (input && input.url) {
          input = new Request(toProxy(input.url), input);
        }
      } catch (e) {}
      return origFetch.call(this, input, init);
    };
  }
  // XHR
  if (window.XMLHttpRequest) {
    var origOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (method, url) {
      try { url = toProxy(url); } catch (e) {}
      arguments[1] = url;
      return origOpen.apply(this, arguments);
    };
  }
  // Dynamically created <script>/<link>/<img> via setAttribute or .src/.href
  function patchDescriptor(proto, prop) {
    var d = Object.getOwnPropertyDescriptor(proto, prop);
    if (!d || !d.set) return;
    Object.defineProperty(proto, prop, {
      configurable: true,
      enumerable: d.enumerable,
      get: d.get,
      set: function (v) { return d.set.call(this, toProxy(v)); }
    });
  }
  try { patchDescriptor(HTMLScriptElement.prototype, "src"); } catch (e) {}
  try { patchDescriptor(HTMLImageElement.prototype, "src"); } catch (e) {}
  try { patchDescriptor(HTMLLinkElement.prototype, "href"); } catch (e) {}
  try { patchDescriptor(HTMLIFrameElement.prototype, "src"); } catch (e) {}

  window.__svgqaProxied = PAGE;
  window.__svgqaReady = false;
  document.addEventListener("DOMContentLoaded", function () {
    window.__svgqaReady = true;
  });
})();
</script>`;

  // Inject as the FIRST thing in <head> so it runs before any inline page
  // scripts (which may build URLs immediately on parse).
  if (/<head[^>]*>/i.test(out)) {
    out = out.replace(/<head([^>]*)>/i, `<head$1>${bootstrap}`);
  } else if (/<html[^>]*>/i.test(out)) {
    out = out.replace(/<html([^>]*)>/i, `<html$1><head>${bootstrap}</head>`);
  } else {
    out = bootstrap + out;
  }

  // Restore the masked <script> bodies untouched.
  out = out.replace(
    /\u0000__SVGQA_SCRIPT_(\d+)__\u0000/g,
    (_m, idx) => scriptBodies[Number(idx)] || "",
  );

  return out;
}

app.get("/proxy", async (req, res) => {
  const target = req.query.url;
  if (!target || typeof target !== "string") {
    res.status(400).send("Missing ?url= parameter");
    return;
  }

  let targetUrl;
  try {
    targetUrl = new URL(target);
  } catch {
    res.status(400).send("Invalid url");
    return;
  }
  if (!/^https?:$/.test(targetUrl.protocol)) {
    res.status(400).send("Only http(s) URLs are supported");
    return;
  }

  try {
    const upstream = await fetch(targetUrl.toString(), {
      redirect: "follow",
      headers: {
        "User-Agent":
          req.headers["user-agent"] ||
          "Mozilla/5.0 (compatible; svgqa-debugger/1.0)",
        Accept:
          req.headers["accept"] ||
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": req.headers["accept-language"] || "en-US,en;q=0.9",
      },
    });

    const finalUrl = upstream.url || targetUrl.toString();
    const contentType = upstream.headers.get("content-type") || "";

    // Forward most headers, stripping ones that block embedding.
    upstream.headers.forEach((value, key) => {
      const k = key.toLowerCase();
      if (HOP_BY_HOP.has(k)) return;
      if (k === "x-frame-options") return;
      if (k === "content-security-policy") {
        const stripped = value
          .split(";")
          .map((d) => d.trim())
          .filter(
            (d) =>
              !/^frame-ancestors\b/i.test(d) &&
              !/^report-uri\b/i.test(d) &&
              !/^report-to\b/i.test(d),
          )
          .join("; ");
        if (stripped) res.setHeader("content-security-policy", stripped);
        return;
      }
      if (k === "content-security-policy-report-only") return;
      if (k === "set-cookie") {
        // Drop Secure / SameSite=None so cookies aren't a footgun on http://localhost.
        const cookies = Array.isArray(value) ? value : [value];
        res.setHeader(
          "set-cookie",
          cookies.map((c) =>
            c.replace(/;\s*Secure/gi, "").replace(/;\s*SameSite=None/gi, ""),
          ),
        );
        return;
      }
      res.setHeader(key, value);
    });

    res.status(upstream.status);

    if (contentType.includes("text/html")) {
      const html = await upstream.text();
      const rewritten = rewriteHtml(html, finalUrl);
      res.setHeader("content-type", "text/html; charset=utf-8");
      res.send(rewritten);
      return;
    }

    if (contentType.includes("text/css")) {
      const css = await upstream.text();
      const rewritten = css.replace(
        /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi,
        (_m, q, val) => {
          if (
            !val ||
            val.startsWith("data:") ||
            val.startsWith("#") ||
            val.startsWith("blob:")
          ) {
            return `url(${q}${val}${q})`;
          }
          try {
            const abs = new URL(val, finalUrl).toString();
            return `url(${q}${buildProxiedUrl(abs)}${q})`;
          } catch {
            return `url(${q}${val}${q})`;
          }
        },
      );
      res.setHeader("content-type", "text/css; charset=utf-8");
      res.send(rewritten);
      return;
    }

    // Binary / other: stream as buffer.
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.send(buf);
  } catch (err) {
    console.error("[proxy] error fetching", targetUrl.toString(), err);
    res.status(502).send(`Proxy error: ${err.message}`);
  }
});

app.get("/health", (_req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`[proxy] listening on http://localhost:${PORT}`);
});
