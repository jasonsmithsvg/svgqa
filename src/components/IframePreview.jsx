import { forwardRef } from "react";
import { Globe } from "lucide-react";

const IframePreview = forwardRef(function IframePreview(
  { src, viewport, onLoad },
  ref,
) {
  const isMobile = viewport === "mobile";

  return (
    <div className="flex-1 min-w-0 bg-slate-950 overflow-auto">
      <div className="h-full w-full flex items-stretch justify-center p-4">
        <div
          className={`relative bg-white shadow-2xl rounded-lg overflow-hidden border border-slate-800 transition-all duration-300 ${
            isMobile ? "" : "w-full"
          }`}
          style={
            isMobile
              ? { width: 375, minWidth: 375, maxWidth: 375 }
              : undefined
          }
        >
          {!src ? (
            <div className="w-full h-full min-h-[60vh] flex flex-col items-center justify-center text-slate-400 bg-slate-900">
              <Globe className="w-10 h-10 mb-3 text-slate-600" />
              <p className="text-sm">Enter a URL above to load it.</p>
            </div>
          ) : (
            <iframe
              ref={ref}
              src={src}
              onLoad={onLoad}
              title="Preview"
              className="w-full h-full block"
              style={{ minHeight: "calc(100vh - 130px)" }}
              sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-modals allow-downloads"
            />
          )}
        </div>
      </div>
    </div>
  );
});

export default IframePreview;
