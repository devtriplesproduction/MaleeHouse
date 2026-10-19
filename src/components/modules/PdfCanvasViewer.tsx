"use client";

import React, { useState, useEffect, useRef } from "react";
import { Loader2, ExternalLink } from "lucide-react";

interface PdfCanvasViewerProps {
  dataUrl: string;
  docTitle?: string;
}

export function PdfCanvasViewer({ dataUrl, docTitle }: PdfCanvasViewerProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagesCount, setPagesCount] = useState(0);
  const [scale, setScale] = useState(1.2);
  const containerRef = useRef<HTMLDivElement>(null);
  const pdfDocRef = useRef<any>(null);

  useEffect(() => {
    let isCancelled = false;

    async function loadPdf() {
      setLoading(true);
      setError(null);

      try {
        let pdfjs = (window as any).pdfjsLib;
        if (!pdfjs) {
          await new Promise<void>((resolve, reject) => {
            const existing = document.querySelector('script[src="/pdfjs/pdf.min.js"]');
            if (existing) {
              if ((window as any).pdfjsLib) {
                resolve();
                return;
              }
              existing.addEventListener("load", () => resolve());
              existing.addEventListener("error", () => reject(new Error("Failed to load PDF engine")));
              return;
            }
            const script = document.createElement("script");
            script.src = "/pdfjs/pdf.min.js";
            script.onload = () => {
              const lib = (window as any).pdfjsLib;
              if (lib) {
                lib.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.js";
              }
              resolve();
            };
            script.onerror = () => reject(new Error("Failed to load PDF engine"));
            document.head.appendChild(script);
          });
          pdfjs = (window as any).pdfjsLib;
        } else {
          pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.js";
        }

        if (isCancelled) return;

        let pdfSource: any = dataUrl;
        if (dataUrl.startsWith("data:")) {
          const parts = dataUrl.split(",");
          if (parts.length >= 2) {
            const bstr = atob(parts[1]);
            const u8arr = new Uint8Array(bstr.length);
            for (let i = 0; i < bstr.length; i++) {
              u8arr[i] = bstr.charCodeAt(i);
            }
            pdfSource = { data: u8arr };
          }
        }

        const loadingTask = pdfjs.getDocument(pdfSource);
        const pdf = await loadingTask.promise;
        if (isCancelled) return;

        pdfDocRef.current = pdf;
        setPagesCount(pdf.numPages);
        setLoading(false);
      } catch (err: any) {
        console.error("PDF.js render error:", err);
        if (!isCancelled) {
          setError(err?.message || "Failed to render PDF inline.");
          setLoading(false);
        }
      }
    }

    loadPdf();

    return () => {
      isCancelled = true;
    };
  }, [dataUrl]);

  useEffect(() => {
    const pdf = pdfDocRef.current;
    const el = containerRef.current;
    if (!pdf || !el) return;

    let isCancelled = false;

    async function renderAllPages() {
      if (!el) return;
      el.innerHTML = "";

      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        if (isCancelled) break;
        try {
          const page = await pdf.getPage(pageNum);
          if (isCancelled) break;

          const viewport = page.getViewport({ scale });
          const canvas = document.createElement("canvas");
          canvas.className = "shadow-lg rounded-xl max-w-full bg-white mb-4 border border-slate-200 dark:border-white/10";
          canvas.height = viewport.height;
          canvas.width = viewport.width;

          const context = canvas.getContext("2d");
          if (context) {
            const renderContext = {
              canvasContext: context,
              viewport: viewport,
            };
            await page.render(renderContext).promise;
            if (!isCancelled && el) {
              el.appendChild(canvas);
            }
          }
        } catch (e) {
          console.error(`Error rendering page ${pageNum}:`, e);
        }
      }
    }

    renderAllPages();

    return () => {
      isCancelled = true;
    };
  }, [pagesCount, scale]);

  return (
    <div className="flex flex-col h-[70vh] bg-slate-100/80 dark:bg-black/50">
      {/* Viewer toolbar */}
      <div className="flex items-center justify-between px-4 py-2 bg-white dark:bg-[#0d111c] border-b border-slate-200 dark:border-white/10 text-xs shrink-0">
        <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-semibold">
          {pagesCount > 0 && (
            <span className="px-2 py-0.5 bg-slate-100 dark:bg-white/10 rounded-full text-[11px]">
              {pagesCount} {pagesCount === 1 ? "page" : "pages"}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.2).toFixed(1))))}
            disabled={scale <= 0.6}
            className="w-7 h-7 flex items-center justify-center bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 rounded-lg font-bold disabled:opacity-40 transition-colors"
            title="Zoom out"
          >
            -
          </button>
          <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200 w-12 text-center">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.4, Number((s + 0.2).toFixed(1))))}
            disabled={scale >= 2.4}
            className="w-7 h-7 flex items-center justify-center bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 rounded-lg font-bold disabled:opacity-40 transition-colors"
            title="Zoom in"
          >
            +
          </button>
        </div>
      </div>

      {/* Pages Container */}
      <div className="flex-1 overflow-auto p-4 flex flex-col items-center">
        {loading && (
          <div className="flex flex-col items-center justify-center h-full text-slate-400 gap-2 py-20">
            <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
            <p className="text-sm font-medium">Rendering document preview...</p>
          </div>
        )}

        {error && (
          <div className="flex flex-col items-center justify-center h-full text-slate-400 py-16 gap-3">
            <p className="text-sm font-semibold text-rose-500">{error}</p>
            <a
              href={dataUrl}
              target="_blank"
              rel="noopener noreferrer"
              download={docTitle || "document.pdf"}
              className="px-4 py-2 bg-indigo-50 text-indigo-600 rounded-lg font-medium text-sm hover:bg-indigo-100 transition-colors"
            >
              Open in new tab / Download
            </a>
          </div>
        )}

        <div ref={containerRef} className="flex flex-col items-center w-full" />
      </div>

      {/* Footer bar */}
      <div className="px-5 py-2.5 bg-white dark:bg-[#0d111c] border-t border-slate-200 dark:border-white/10 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 shrink-0">
        <span>Need full screen or print view?</span>
        <a
          href={dataUrl}
          target="_blank"
          rel="noopener noreferrer"
          download={docTitle || "document.pdf"}
          className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline flex items-center gap-1.5"
        >
          <ExternalLink className="w-3.5 h-3.5" /> Open in new tab / Download
        </a>
      </div>
    </div>
  );
}
