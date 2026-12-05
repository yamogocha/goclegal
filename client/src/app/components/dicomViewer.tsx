"use client";
import { useEffect, useRef, useState } from "react";
type DicomFile = { url: string; name: string };
let cornerstoneInit: Promise<{ core: any; loader: any; parser: any }> | null = null;
export default function DicomViewer({ files }: { files: DicomFile[] }) {
  const elementRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [total, setTotal] = useState(0);
  useEffect(() => {
    let cancelled = false;
    let engine: any = null;
    let loader: any = null;
    let fileIndices: number[] = [];
    async function loadStudy() {
      try {
        setLoading(true);
        setError("");
        const libraries = await (cornerstoneInit ??= (async () => {
          const core = await import("@cornerstonejs/core");
          const loaderModule = await import("@cornerstonejs/dicom-image-loader");
          const parserModule = await import("dicom-parser");
          const parser = (parserModule as any).default || parserModule;
          await core.init();
          await loaderModule.init({ maxWebWorkers: Math.max(1, Math.min(2, navigator.hardwareConcurrency || 1)) });
          return { core, loader: loaderModule, parser };
        })());
        loader = libraries.loader;
        const dicomFiles = await Promise.all(
          files.map(async (file, index) => {
            const response = await fetch(file.url);
            if (!response.ok) throw new Error(`Unable to load ${file.name}`);
            const blob = await response.blob();
            let instanceNumber = index;
            try {
              const dataset = libraries.parser.parseDicom(new Uint8Array(await blob.arrayBuffer()));
              const parsed = Number(dataset.string("x00200013"));
              if (Number.isFinite(parsed)) instanceNumber = parsed;
            } catch {}
            return { blob, instanceNumber, index };
          }),
        );
        dicomFiles.sort((a, b) => a.index - b.index);
        const imageIds = dicomFiles.map((item) => {
          const imageId = loader.wadouri.fileManager.add(item.blob);
          const match = imageId.match(/:(\d+)$/);
          if (match) fileIndices.push(Number(match[1]));
          return imageId;
        });
        if (cancelled || !elementRef.current) return;
        engine = new libraries.core.RenderingEngine(`MRI_ENGINE_${Date.now()}`);
        engine.enableElement({ viewportId: "MRI_STACK", element: elementRef.current, type: libraries.core.Enums.ViewportType.STACK });
        const viewport = engine.getViewport("MRI_STACK");
        viewportRef.current = viewport;
        await viewport.setStack(imageIds);
        if (cancelled) return;
        viewport.render();
        setCurrentIndex(0);
        setTotal(imageIds.length);
        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          console.error("DICOM VIEWER ERROR", err);
          setError(err instanceof Error ? err.message : "Unable to display this DICOM study");
          setLoading(false);
        }
      }
    }
    void loadStudy();
    return () => {
      cancelled = true;
      viewportRef.current = null;
      if (engine) engine.destroy();
      if (loader) fileIndices.forEach((index) => loader.wadouri.fileManager.remove(index));
    };
  }, [files]);
  function changeSlice(index: number) {
    if (index < 0 || index >= total) return;
    viewportRef.current?.setImageIdIndex(index);
    setCurrentIndex(index);
  }
  const currentFileName = files[currentIndex]?.name || "";
  return (
    <div className="flex flex-col gap-3">
      <div
        className="relative h-[65vh] min-h-[350px] w-full overflow-hidden rounded-lg bg-black"
        onWheel={(event) => {
          if (total > 1) {
            event.preventDefault();
            changeSlice(currentIndex + (event.deltaY > 0 ? 1 : -1));
          }
        }}
      >
        {currentFileName && <div className="absolute left-0 right-0 top-0 z-10 truncate bg-black/70 px-4 py-3 text-center font-montserrat text-sm font-semibold text-white">{currentFileName}</div>}
        <div ref={elementRef} className="h-full w-full" />
        {loading && <div className="absolute inset-0 flex items-center justify-center bg-black text-white">Loading DICOM images...</div>}
        {error && <div className="absolute inset-0 flex items-center justify-center bg-black p-6 text-center text-red-300">{error}</div>}
      </div>
      {total > 0 && (
        <div className="flex items-center justify-center gap-4 font-montserrat text-sm text-slate-700">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => changeSlice(currentIndex - 1)}
            className="inline-flex items-center justify-center rounded-md bg-[#00305b] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#004c8f] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-sm font-medium">{`Image ${currentIndex + 1} of ${total}`}</span>
          <button
            type="button"
            disabled={currentIndex >= total - 1}
            onClick={() => changeSlice(currentIndex + 1)}
            className="inline-flex items-center justify-center rounded-md bg-[#00305b] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#004c8f] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
