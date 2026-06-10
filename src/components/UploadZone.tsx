"use client";

import { useCallback, useRef, useState } from "react";
import { ImageUp, Loader2, ScanLine } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/cn";

type Props = {
  onFile: (file: File) => Promise<void>;
  busy: boolean;
  /** 0..1 */
  progress: number;
  progressLabel: string;
};

export function UploadZone({ onFile, busy, progress, progressLabel }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleFile = useCallback(
    (file: File | undefined | null) => {
      if (!file || busy) return;
      if (!file.type.startsWith("image/")) {
        toast.error("Please upload an image file (PNG, JPG or WEBP).");
        return;
      }
      const url = URL.createObjectURL(file);
      setPreview(url);
      // Scan, then clear the component regardless of success/failure.
      void Promise.resolve(onFile(file)).finally(() => {
        setPreview(null);
        URL.revokeObjectURL(url);
        if (inputRef.current) inputRef.current.value = "";
      });
    },
    [busy, onFile],
  );

  const pct = Math.round(progress * 100);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => !busy && inputRef.current?.click()}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && !busy) {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        if (!busy) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleFile(e.dataTransfer.files?.[0]);
      }}
      className={cn(
        "group relative flex min-h-56 flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors",
        busy ? "cursor-progress" : "cursor-pointer",
        dragging
          ? "border-emerald-500 bg-emerald-50"
          : "border-slate-300 bg-white hover:border-emerald-400 hover:bg-emerald-50/40",
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/bmp"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      {busy ? (
        <div className="flex w-full max-w-xs flex-col items-center gap-4">
          {preview && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={preview}
              alt="Ticket preview"
              className="max-h-28 rounded-lg border border-slate-200 object-contain opacity-80"
            />
          )}
          <div className="flex items-center gap-2 text-sm font-medium text-emerald-700">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>
              {progressLabel}
              {pct > 0 ? ` · ${pct}%` : "…"}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-emerald-100">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-200"
              style={{ width: `${Math.max(6, pct)}%` }}
            />
          </div>
        </div>
      ) : (
        <>
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 transition-transform group-hover:scale-105">
            <ImageUp className="h-7 w-7" />
          </div>
          <p className="text-base font-semibold text-slate-800">
            Drop a ticket or validation photo here
          </p>
          <p className="mt-1 text-sm text-slate-500">
            or <span className="font-medium text-emerald-600">browse</span> to
            upload · PNG, JPG, WEBP
          </p>
          <p className="mt-4 flex items-center gap-1.5 text-xs text-slate-400">
            <ScanLine className="h-3.5 w-3.5" />
            Detects tickets &amp; validation slips automatically
          </p>
        </>
      )}
    </div>
  );
}
