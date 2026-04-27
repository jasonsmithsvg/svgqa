import { useState } from "react";
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Link2,
  ChevronDown,
  ChevronRight,
  Eye,
} from "lucide-react";

function StatusIcon({ status }) {
  if (status === "match")
    return <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />;
  if (status === "name-only" || status === "value-only")
    return <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />;
  return <XCircle className="w-4 h-4 text-rose-400 shrink-0" />;
}

const STATUS_LABEL = {
  match: "Mapped",
  "name-only": "Name only",
  "value-only": "Value only",
  missing: "Missing",
};

const STATUS_BADGE = {
  match: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  "name-only": "bg-amber-500/15 text-amber-300 border-amber-500/30",
  "value-only": "bg-amber-500/15 text-amber-300 border-amber-500/30",
  missing: "bg-rose-500/15 text-rose-300 border-rose-500/30",
};

function StatusBadge({ status }) {
  return (
    <span
      className={`text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded border ${STATUS_BADGE[status]}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

export default function ParamPanel({
  params,
  mappedParams,
  hiddenInputs,
  corsBlocked,
}) {
  const [showAllHidden, setShowAllHidden] = useState(false);

  const total = mappedParams.length;
  const matched = mappedParams.filter((p) => p.status === "match").length;
  const partial = mappedParams.filter(
    (p) => p.status === "name-only" || p.status === "value-only",
  ).length;

  return (
    <div className="border-t border-slate-800 bg-slate-900/60">
      <div className="px-4 py-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Link2 className="w-4 h-4 text-blue-400" />
          <h3 className="text-sm font-semibold text-slate-100">
            URL Parameter Mapping
          </h3>
          {total > 0 && (
            <span className="text-xs text-slate-400">
              {matched}/{total} mapped
              {partial > 0 ? (
                <span className="text-amber-400/90"> · {partial} partial</span>
              ) : null}
            </span>
          )}
        </div>

        <button
          onClick={() => setShowAllHidden((v) => !v)}
          className="text-xs text-slate-400 hover:text-slate-100 inline-flex items-center gap-1"
        >
          {showAllHidden ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
          <Eye className="w-3.5 h-3.5" />
          {hiddenInputs.length} hidden input
          {hiddenInputs.length === 1 ? "" : "s"}
        </button>
      </div>

      <div className="px-4 pb-3 max-h-72 overflow-y-auto">
        {params.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            No query parameters in the current URL.
          </p>
        ) : (
          <table className="w-full text-xs">
            <thead className="text-slate-500 text-left">
              <tr>
                <th className="font-medium pb-1.5 pr-3">URL param</th>
                <th className="font-medium pb-1.5 pr-3">URL value</th>
                <th className="font-medium pb-1.5 pr-3">Hidden field</th>
                <th className="font-medium pb-1.5 pr-3">Hidden value</th>
                <th className="font-medium pb-1.5 w-24">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {mappedParams.map((p, i) => (
                <tr key={`${p.key}-${i}`} className="text-slate-200">
                  <td className="py-1.5 pr-3 font-mono text-[11px] truncate max-w-[140px]">
                    {p.key}
                  </td>
                  <td className="py-1.5 pr-3 font-mono text-[11px] text-slate-300 truncate max-w-[160px]">
                    {p.urlValue}
                  </td>
                  <td
                    className={`py-1.5 pr-3 font-mono text-[11px] truncate max-w-[160px] ${
                      p.hiddenName ? "text-slate-200" : "text-slate-600"
                    }`}
                    title={p.hiddenName || ""}
                  >
                    {p.hiddenName || "—"}
                    {p.matchedBy === "value" && (
                      <span
                        className="ml-1 text-[9px] uppercase tracking-wide text-amber-300/80"
                        title="Field name didn't match, but its value equals the URL param value"
                      >
                        (by value)
                      </span>
                    )}
                  </td>
                  <td
                    className={`py-1.5 pr-3 font-mono text-[11px] truncate max-w-[160px] ${
                      p.status === "match"
                        ? "text-emerald-300"
                        : p.status === "missing"
                          ? "text-slate-600"
                          : "text-amber-300"
                    }`}
                    title={p.hiddenValue || ""}
                  >
                    {p.hiddenValue ?? "—"}
                  </td>
                  <td className="py-1.5">
                    <div className="flex items-center gap-1.5">
                      <StatusIcon status={p.status} />
                      <StatusBadge status={p.status} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {corsBlocked && params.length > 0 && (
          <p className="mt-2 text-[11px] text-amber-300/90 leading-snug">
            DOM is cross-origin and can&rsquo;t be read directly. Toggle{" "}
            <span className="font-semibold">Proxy</span> on to scrape hidden
            inputs.
          </p>
        )}

        {showAllHidden && (
          <div className="mt-3 pt-3 border-t border-slate-800">
            <div className="text-[11px] text-slate-500 mb-1.5 uppercase tracking-wide font-semibold">
              All hidden inputs on page
            </div>
            {hiddenInputs.length === 0 ? (
              <p className="text-xs text-slate-500">
                No <code>&lt;input type=&quot;hidden&quot;&gt;</code> elements
                detected.
              </p>
            ) : (
              <table className="w-full text-xs">
                <thead className="text-slate-500 text-left">
                  <tr>
                    <th className="font-medium pb-1 pr-3">name</th>
                    <th className="font-medium pb-1 pr-3">value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {hiddenInputs.map((h, i) => (
                    <tr
                      key={`${h.name}-${i}`}
                      className="text-slate-300 font-mono text-[11px]"
                    >
                      <td className="py-1 pr-3 truncate max-w-[220px]">
                        {h.name}
                      </td>
                      <td
                        className="py-1 pr-3 truncate max-w-[420px] text-slate-400"
                        title={h.value}
                      >
                        {h.value || (
                          <span className="text-slate-600">(empty)</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
