/**
 * Marketing-tech detection helpers.
 *
 * All functions accept the iframe's `window` object. Cross-origin access
 * will throw — callers should wrap in try/catch and surface a "blocked by
 * CORS" state when that happens.
 */

export function detectOptimizely(win) {
  const result = {
    present: false,
    active: false,
    snippetUrl: null,
    accountId: null,
    projectId: null,
    sdkKey: null,
    activeExperiments: [],
    activeVariations: [],
    queueLength: null,
    note: null,
  };

  if (!win) return result;

  const doc = win.document;

  // 1) Script-tag heuristic — catches every Optimizely flavor (Web
  //    Experimentation, Feature Experimentation, Performance Edge).
  if (doc) {
    const optScript = doc.querySelector(
      'script[src*="cdn.optimizely.com"], script[src*="optimizelyedge.com"], script[src*="cdn.optimizelyedge.com"], script[src*="cdn-pci.optimizely.com"], script[src*="cdn3.optimizely.com"]',
    );
    if (optScript) {
      result.present = true;
      result.snippetUrl = optScript.getAttribute("src");
      const projMatch = result.snippetUrl?.match(/\/(\d{6,})\.js/);
      if (projMatch) result.projectId = projMatch[1];
    }
  }

  // 2) Legacy Web Experimentation: window.optimizely is either an Array
  //    (push queue, pre-bootstrap) or an Object exposing `.get(...)`.
  const opt = win.optimizely;
  if (opt) {
    result.present = true;

    if (typeof opt.get === "function") {
      try {
        const data = opt.get("data");
        const state = opt.get("state");

        if (data?.sdkKey) result.sdkKey = data.sdkKey;
        if (data?.accountId) result.accountId = data.accountId;
        if (data?.projectId) result.projectId = data.projectId;

        const hasActiveApi =
          state && typeof state.getActiveExperimentIds === "function";

        if (hasActiveApi) {
          const ids = state.getActiveExperimentIds() || [];
          const variationMap =
            (typeof state.getVariationMap === "function" &&
              state.getVariationMap()) ||
            {};

          result.activeExperiments = ids.map((id) => {
            const variation = variationMap[id];
            const exp = data?.experiments?.[id];
            return {
              id,
              name: exp?.name || null,
              variationId: variation?.id || null,
              variationName: variation?.name || null,
            };
          });

          result.activeVariations = result.activeExperiments
            .filter((e) => e.variationId)
            .map((e) => `${e.id} → ${e.variationName || e.variationId}`);

          result.active = ids.length > 0;
        }

        if (!result.active && data) {
          // Snippet booted (data is loaded) but no experiments are
          // currently targeted to this page/visitor.
          result.note = "Snippet booted, no experiments active on this page.";
        }
      } catch (err) {
        result.error = err?.message || String(err);
      }
    } else if (Array.isArray(opt) || typeof opt.push === "function") {
      // Queue is in place but the snippet hasn't replaced it with the
      // full API yet — common before the project library finishes loading.
      result.queueLength = Array.isArray(opt) ? opt.length : null;
      result.note =
        "Snippet present, waiting for project library to bootstrap.";
    }
  }

  // 3) Datafile / event endpoint hint (Feature Experimentation Web SDK).
  if (!result.present) {
    if (
      win.optimizelyDatafile ||
      win.optimizelyClient ||
      win.optimizelyEdgeClient
    ) {
      result.present = true;
      result.note = "Optimizely Feature Experimentation SDK detected.";
    }
  }

  return result;
}

export function detectGTM(win) {
  const result = {
    present: false,
    containerIds: [],
    dataLayerLength: 0,
  };

  if (!win) return result;

  const gtm = win.google_tag_manager;
  if (!gtm) return result;

  result.present = true;
  result.containerIds = Object.keys(gtm).filter((k) => /^GTM-/i.test(k));

  if (Array.isArray(win.dataLayer)) {
    result.dataLayerLength = win.dataLayer.length;
  }

  return result;
}

export function detectTrustedForm(win) {
  const result = {
    present: false,
    certificateUrl: null,
    certificateToken: null,
  };

  if (!win) return result;

  const doc = win.document;
  if (!doc) return result;

  const scriptPresent = !!doc.querySelector(
    'script[src*="api.trustedform.com"], script[src*="trustedform.js"], script[src*="trustedform-cert.com"]',
  );

  // Check inputs that TrustedForm injects (xxTrustedFormCertUrl / Token / PingUrl).
  const certInput = doc.querySelector(
    'input[name="xxTrustedFormCertUrl"], input[name*="TrustedFormCertUrl" i]',
  );
  const tokenInput = doc.querySelector(
    'input[name="xxTrustedFormToken"], input[name*="TrustedFormToken" i]',
  );

  if (scriptPresent || certInput || tokenInput) {
    result.present = true;
  }

  if (certInput?.value) result.certificateUrl = certInput.value;
  if (tokenInput?.value) result.certificateToken = tokenInput.value;

  // Some implementations set window.trustedForm
  if (!result.certificateUrl && win.trustedForm?.cert_url) {
    result.certificateUrl = win.trustedForm.cert_url;
  }

  return result;
}

/**
 * Read URL search params from a string. Returns `[{ key, value }]`.
 */
export function parseUrlParams(url) {
  if (!url) return [];
  try {
    const u = new URL(url);
    return Array.from(u.searchParams.entries()).map(([key, value]) => ({
      key,
      value,
    }));
  } catch {
    return [];
  }
}

// Normalize a field name for fuzzy matching.
//   "utm_source" -> "source"
//   "Traffic-Source" -> "trafficsource"
//   "UTM_CAMPAIGN" -> "campaign"
function normalizeName(name) {
  if (!name) return "";
  return String(name)
    .toLowerCase()
    .replace(/^utm[_\-\s]*/, "")
    .replace(/[_\-\s.]+/g, "");
}

const NAME_ALIASES = {
  source: ["source", "src", "trafficsource", "leadsource", "channel"],
  medium: ["medium", "med"],
  campaign: ["campaign", "campaignname", "camp"],
  keyword: ["keyword", "kw", "searchterm", "term"],
  term: ["term", "keyword", "kw"],
  content: ["content", "adcontent"],
  network: ["network", "net"],
  creative: ["creative", "creativeid", "ad", "adid"],
  device: ["device", "devicetype"],
  gclid: ["gclid", "googleclickid"],
  fbclid: ["fbclid", "facebookclickid"],
  msclkid: ["msclkid", "microsoftclickid"],
  placement: ["placement", "adplacement"],
  matchtype: ["matchtype", "match"],
};

function expandAliases(normalized) {
  const aliases = NAME_ALIASES[normalized];
  return aliases ? aliases : [normalized];
}

/**
 * Snapshot every <input type="hidden"> on the page.
 *
 * In addition to `name`, we capture a list of "alias" names for fuzzy
 * matching:
 *   - normalized name
 *   - common data-* attributes that landing-page form plugins use to
 *     bind a field to a URL parameter (e.g. Formassembly's
 *     data-url-param, Marketo's data-field-name, etc.)
 *   - id (some forms only set id, not name)
 */
export function collectHiddenInputs(doc) {
  if (!doc) return [];
  return Array.from(doc.querySelectorAll('input[type="hidden"]'))
    .filter((el) => el.name || el.id)
    .map((el) => {
      const aliasAttrs = [
        el.getAttribute("data-url-param"),
        el.getAttribute("data-param"),
        el.getAttribute("data-name"),
        el.getAttribute("data-field"),
        el.getAttribute("data-field-name"),
        el.id,
      ].filter(Boolean);

      const aliases = new Set(
        aliasAttrs.map((a) => normalizeName(a)).filter(Boolean),
      );
      if (el.name) aliases.add(normalizeName(el.name));

      return {
        name: el.name || el.id,
        value: el.value || "",
        normalized: normalizeName(el.name || el.id),
        aliases: Array.from(aliases),
      };
    });
}

/**
 * For each URL param, look up matching `<input type="hidden">` in the doc.
 *   status: "match"        — name (or alias) found AND value matches
 *           "name-only"    — name found, value differs
 *           "value-only"   — some hidden input has the URL value but a
 *                            different name (likely the right field, just
 *                            named differently)
 *           "missing"      — no signal at all
 */
export function mapParamsToHiddenInputs(doc, params) {
  const hidden = collectHiddenInputs(doc);

  if (!doc || hidden.length === 0) {
    return params.map((p) => ({
      key: p.key,
      urlValue: p.value,
      hiddenName: null,
      hiddenValue: null,
      status: "missing",
    }));
  }

  // Track which hidden inputs we've already attributed to a URL param so
  // duplicate values (e.g. campaign=test, keyword=test) don't all claim
  // the same field.
  const claimed = new Set();
  const claim = (h) => {
    claimed.add(h.name);
    return h;
  };

  return params.map(({ key, value }) => {
    const normalizedKey = normalizeName(key);
    const candidates = expandAliases(normalizedKey);

    // 1) Strong match: any alias (name, id, data-url-param, etc.) matches
    //    a candidate name AND the value matches.
    const aliasMatches = hidden.filter((h) =>
      h.aliases.some((a) => candidates.includes(a)),
    );

    if (aliasMatches.length > 0) {
      const exact = aliasMatches.find((h) => h.value === value);
      if (exact) {
        claim(exact);
        return {
          key,
          urlValue: value,
          hiddenName: exact.name,
          hiddenValue: exact.value,
          status: "match",
          matchedBy: "name",
        };
      }
      const first = aliasMatches[0];
      claim(first);
      return {
        key,
        urlValue: value,
        hiddenName: first.name,
        hiddenValue: first.value,
        status: "name-only",
        matchedBy: "name",
      };
    }

    // 2) Fallback: a hidden field whose value equals the URL value. On
    //    sites that map params into opaque field names (Formassembly's
    //    `tfa_NNN`, Salesforce-style obfuscated names, etc.) this is
    //    the most reliable signal that the param did flow into the form.
    if (value) {
      const unclaimed = hidden.find(
        (h) => h.value === value && !claimed.has(h.name),
      );
      if (unclaimed) {
        claim(unclaimed);
        return {
          key,
          urlValue: value,
          hiddenName: unclaimed.name,
          hiddenValue: unclaimed.value,
          status: "match",
          matchedBy: "value",
        };
      }
      // Value matches but a previous param already claimed it.
      const alreadyClaimed = hidden.find((h) => h.value === value);
      if (alreadyClaimed) {
        return {
          key,
          urlValue: value,
          hiddenName: alreadyClaimed.name,
          hiddenValue: alreadyClaimed.value,
          status: "match",
          matchedBy: "value",
        };
      }
    }

    return {
      key,
      urlValue: value,
      hiddenName: null,
      hiddenValue: null,
      status: "missing",
    };
  });
}
