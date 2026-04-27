import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Activity,
  Beaker,
  Tag,
  ShieldCheck,
  Copy,
} from "lucide-react";

function StatusDot({ state }) {
  if (state === "ok")
    return <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />;
  if (state === "warn")
    return <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />;
  return <XCircle className="w-4 h-4 text-rose-400 shrink-0" />;
}

function CopyButton({ value }) {
  if (!value) return null;
  return (
    <button
      onClick={() => navigator.clipboard?.writeText(value)}
      className="text-slate-500 hover:text-slate-200 transition-colors"
      title="Copy to clipboard"
    >
      <Copy className="w-3.5 h-3.5" />
    </button>
  );
}

function Card({ icon: Icon, title, state, children }) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-900/60">
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800">
        <div className="flex items-center gap-2 text-slate-200">
          <Icon className="w-4 h-4 text-slate-400" />
          <span className="text-xs font-semibold uppercase tracking-wide">
            {title}
          </span>
        </div>
        <StatusDot state={state} />
      </div>
      <div className="p-3 text-xs text-slate-300 space-y-1.5">{children}</div>
    </div>
  );
}

function KV({ label, value, mono = true }) {
  return (
    <div className="flex items-start justify-between gap-2">
      <span className="text-slate-500 shrink-0">{label}</span>
      <div className="flex items-center gap-1.5 min-w-0">
        <span
          className={`truncate text-right ${
            mono ? "font-mono text-[11px]" : ""
          } text-slate-200`}
          title={value || ""}
        >
          {value || "—"}
        </span>
        <CopyButton value={value} />
      </div>
    </div>
  );
}

export default function TrackingSidebar({
  optimizely,
  gtm,
  trustedForm,
  corsBlocked,
  hasIframe,
}) {
  const optState = !hasIframe
    ? "fail"
    : corsBlocked
      ? "warn"
      : optimizely.active
        ? "ok"
        : optimizely.present
          ? "warn"
          : "fail";

  const gtmState = !hasIframe
    ? "fail"
    : corsBlocked
      ? "warn"
      : gtm.present
        ? "ok"
        : "fail";

  const tfState = !hasIframe
    ? "fail"
    : corsBlocked
      ? "warn"
      : trustedForm.present
        ? trustedForm.certificateUrl
          ? "ok"
          : "warn"
        : "fail";

  return (
    <aside className="w-80 shrink-0 border-l border-slate-800 bg-slate-900/40 overflow-y-auto">
      <div className="p-3 border-b border-slate-800 sticky top-0 bg-slate-900/80 backdrop-blur z-10">
        <div className="flex items-center gap-2 text-slate-100">
          <Activity className="w-4 h-4 text-blue-400" />
          <h2 className="text-sm font-semibold tracking-tight">
            Tracking Status
          </h2>
        </div>
        {corsBlocked && (
          <p className="mt-2 text-[11px] text-amber-300/90 leading-snug">
            Cross-origin frame — switch on{" "}
            <span className="font-semibold">Proxy</span> in the top bar to
            inspect window/DOM.
          </p>
        )}
      </div>

      <div className="p-3 space-y-3">
        <Card icon={Beaker} title="Optimizely" state={optState}>
          <KV
            label="Snippet"
            value={
              optimizely.present
                ? optimizely.active
                  ? "Active"
                  : "Loaded (idle)"
                : "Not detected"
            }
            mono={false}
          />
          {optimizely.projectId && (
            <KV label="Project" value={String(optimizely.projectId)} />
          )}
          {optimizely.accountId && (
            <KV label="Account" value={String(optimizely.accountId)} />
          )}
          {optimizely.sdkKey && (
            <KV label="SDK Key" value={optimizely.sdkKey} />
          )}
          {optimizely.queueLength != null && (
            <KV
              label="Queue"
              value={`${optimizely.queueLength} cmd${
                optimizely.queueLength === 1 ? "" : "s"
              }`}
              mono={false}
            />
          )}
          {optimizely.activeExperiments?.length > 0 && (
            <div className="pt-1.5 border-t border-slate-800/70">
              <div className="text-slate-500 mb-1">Active experiments</div>
              <ul className="space-y-1">
                {optimizely.activeExperiments.map((e) => (
                  <li
                    key={e.id}
                    className="font-mono text-[11px] text-slate-200"
                  >
                    <div className="truncate" title={e.name || e.id}>
                      {e.name || e.id}
                    </div>
                    <div className="text-emerald-300/90 truncate">
                      ↳ {e.variationName || e.variationId || "(no variation)"}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {optimizely.note && (
            <p className="text-amber-300/80 text-[11px] leading-snug pt-1">
              {optimizely.note}
            </p>
          )}
          {optimizely.error && (
            <p className="text-rose-300/90 text-[11px]">{optimizely.error}</p>
          )}
        </Card>

        <Card icon={Tag} title="Google Tag Manager" state={gtmState}>
          <KV
            label="Detected"
            value={gtm.present ? "Yes" : "No"}
            mono={false}
          />
          {gtm.containerIds.length > 0 ? (
            gtm.containerIds.map((id) => (
              <KV key={id} label="Container" value={id} />
            ))
          ) : gtm.present ? (
            <KV label="Container" value="(none reported)" />
          ) : null}
          <KV
            label="dataLayer"
            value={gtm.dataLayerLength ? `${gtm.dataLayerLength} events` : "—"}
            mono={false}
          />
        </Card>

        <Card icon={ShieldCheck} title="TrustedForm" state={tfState}>
          <KV
            label="Detected"
            value={trustedForm.present ? "Yes" : "No"}
            mono={false}
          />
          <KV
            label="Cert URL"
            value={trustedForm.certificateUrl}
          />
          <KV label="Token" value={trustedForm.certificateToken} />
          {trustedForm.present && !trustedForm.certificateUrl && (
            <p className="text-amber-300/90 text-[11px] leading-snug">
              Script present, awaiting certificate generation. Some forms only
              produce a cert after user interaction.
            </p>
          )}
        </Card>
      </div>
    </aside>
  );
}
