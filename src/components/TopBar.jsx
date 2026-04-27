import { Globe, Monitor, Smartphone, RefreshCw, Shield, Zap } from "lucide-react";

export default function TopBar({
  url,
  setUrl,
  onLoad,
  viewport,
  setViewport,
  useProxy,
  setUseProxy,
  isLoading,
}) {
  return (
    <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-20">
      <div className="px-4 py-3 flex items-center gap-3">
        <div className="flex items-center gap-2 text-blue-400 font-semibold tracking-tight">
          <Shield className="w-5 h-5" />
          <span className="text-sm uppercase">URL Debugger</span>
        </div>

        <form
          className="flex-1 flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            onLoad();
          }}
        >
          <div className="relative flex-1">
            <Globe className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/landing?utm_source=test"
              className="w-full pl-9 pr-3 py-2 rounded-md bg-slate-950 border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              spellCheck="false"
              autoComplete="off"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-blue-600 hover:bg-blue-500 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors"
          >
            <RefreshCw
              className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`}
            />
            Load
          </button>
        </form>

        <label className="flex items-center gap-2 text-xs text-slate-300 select-none cursor-pointer">
          <input
            type="checkbox"
            className="sr-toggle"
            checked={useProxy}
            onChange={(e) => setUseProxy(e.target.checked)}
          />
          <span
            className={`relative w-9 h-5 rounded-full transition-colors ${
              useProxy ? "bg-emerald-500" : "bg-slate-700"
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                useProxy ? "translate-x-4" : ""
              }`}
            />
          </span>
          <span className="inline-flex items-center gap-1">
            <Zap className="w-3.5 h-3.5" />
            Proxy
          </span>
        </label>

        <div className="flex items-center rounded-md border border-slate-700 overflow-hidden">
          <button
            onClick={() => setViewport("desktop")}
            className={`px-3 py-2 text-xs flex items-center gap-1.5 transition-colors ${
              viewport === "desktop"
                ? "bg-blue-600 text-white"
                : "bg-slate-900 text-slate-300 hover:bg-slate-800"
            }`}
            title="Desktop (full width)"
          >
            <Monitor className="w-4 h-4" />
            Desktop
          </button>
          <button
            onClick={() => setViewport("mobile")}
            className={`px-3 py-2 text-xs flex items-center gap-1.5 transition-colors ${
              viewport === "mobile"
                ? "bg-blue-600 text-white"
                : "bg-slate-900 text-slate-300 hover:bg-slate-800"
            }`}
            title="Mobile (375px)"
          >
            <Smartphone className="w-4 h-4" />
            Mobile
          </button>
        </div>
      </div>
    </header>
  );
}
