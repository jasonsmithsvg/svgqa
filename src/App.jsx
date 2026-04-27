import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import TopBar from "./components/TopBar.jsx";
import IframePreview from "./components/IframePreview.jsx";
import TrackingSidebar from "./components/TrackingSidebar.jsx";
import ParamPanel from "./components/ParamPanel.jsx";
import {
  collectHiddenInputs,
  detectGTM,
  detectOptimizely,
  detectTrustedForm,
  mapParamsToHiddenInputs,
  parseUrlParams,
} from "./lib/detect.js";

const DEFAULT_URL = "https://example.com/?utm_source=demo&utm_medium=test";

function buildIframeSrc(targetUrl, useProxy) {
  if (!targetUrl) return "";
  if (!useProxy) return targetUrl;
  return `/proxy?url=${encodeURIComponent(targetUrl)}`;
}

export default function App() {
  const [url, setUrl] = useState(DEFAULT_URL);
  const [committedUrl, setCommittedUrl] = useState("");
  const [useProxy, setUseProxy] = useState(true);
  const [viewport, setViewport] = useState("desktop");
  const [isLoading, setIsLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [optimizely, setOptimizely] = useState({ present: false });
  const [gtm, setGtm] = useState({ present: false, containerIds: [] });
  const [trustedForm, setTrustedForm] = useState({ present: false });
  const [corsBlocked, setCorsBlocked] = useState(false);
  const [mappedParams, setMappedParams] = useState([]);
  const [hiddenInputs, setHiddenInputs] = useState([]);

  const iframeRef = useRef(null);

  const params = useMemo(() => parseUrlParams(committedUrl), [committedUrl]);
  const iframeSrc = useMemo(
    () => buildIframeSrc(committedUrl, useProxy),
    [committedUrl, useProxy, reloadKey],
  );

  const handleLoad = useCallback(() => {
    if (!url.trim()) return;
    let normalized = url.trim();
    if (!/^https?:\/\//i.test(normalized)) {
      normalized = `https://${normalized}`;
      setUrl(normalized);
    }
    setCommittedUrl(normalized);
    setIsLoading(true);
    setReloadKey((k) => k + 1);

    setOptimizely({ present: false });
    setGtm({ present: false, containerIds: [] });
    setTrustedForm({ present: false });
    setMappedParams([]);
    setHiddenInputs([]);
    setCorsBlocked(false);
  }, [url]);

  const handleIframeLoad = useCallback(() => {
    setIsLoading(false);
  }, []);

  // Poll the iframe for marketing-tech state.
  useEffect(() => {
    if (!committedUrl) return;

    let stopped = false;

    const tick = () => {
      if (stopped) return;
      const iframe = iframeRef.current;
      if (!iframe) return;

      let win = null;
      let doc = null;
      let blocked = false;
      try {
        win = iframe.contentWindow;
        doc = iframe.contentDocument || (win && win.document);
        if (!doc) blocked = true;
      } catch {
        blocked = true;
      }

      setCorsBlocked(blocked);

      if (!blocked && win && doc) {
        try {
          setOptimizely(detectOptimizely(win));
        } catch {
          /* ignore transient errors */
        }
        try {
          setGtm(detectGTM(win));
        } catch {
          /* ignore */
        }
        try {
          setTrustedForm(detectTrustedForm(win));
        } catch {
          /* ignore */
        }
        try {
          setMappedParams(mapParamsToHiddenInputs(doc, params));
        } catch {
          /* ignore */
        }
        try {
          setHiddenInputs(collectHiddenInputs(doc));
        } catch {
          /* ignore */
        }
      } else {
        // Still surface params with a "missing" status so the user sees them.
        setMappedParams(
          params.map((p) => ({
            key: p.key,
            urlValue: p.value,
            hiddenName: null,
            hiddenValue: null,
            status: "missing",
          })),
        );
        setHiddenInputs([]);
      }
    };

    tick();
    const interval = setInterval(tick, 1500);
    return () => {
      stopped = true;
      clearInterval(interval);
    };
  }, [committedUrl, params, reloadKey]);

  // Auto-load on first mount so the user has something to see.
  useEffect(() => {
    handleLoad();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasIframe = !!committedUrl;

  return (
    <div className="h-full flex flex-col bg-slate-950 text-slate-100 font-sans">
      <TopBar
        url={url}
        setUrl={setUrl}
        onLoad={handleLoad}
        viewport={viewport}
        setViewport={setViewport}
        useProxy={useProxy}
        setUseProxy={setUseProxy}
        isLoading={isLoading}
      />

      <div className="flex-1 flex min-h-0">
        <div className="flex-1 flex flex-col min-w-0">
          <IframePreview
            ref={iframeRef}
            src={iframeSrc}
            viewport={viewport}
            onLoad={handleIframeLoad}
          />
          <ParamPanel
            params={params}
            mappedParams={mappedParams}
            hiddenInputs={hiddenInputs}
            corsBlocked={corsBlocked}
          />
        </div>

        <TrackingSidebar
          optimizely={optimizely}
          gtm={gtm}
          trustedForm={trustedForm}
          corsBlocked={corsBlocked}
          hasIframe={hasIframe}
        />
      </div>
    </div>
  );
}
