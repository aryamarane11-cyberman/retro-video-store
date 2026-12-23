"use client";

import { useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { LETTERBOXD_CONSOLE_SYNC_SCRIPT } from "@/lib/letterboxdSyncScript";
import { useVideoStore } from "@/store/useVideoStore";

interface PasteJsonImportPanelProps {
  onSuccess?: () => void;
  compact?: boolean;
}

export function PasteJsonImportPanel({
  onSuccess,
  compact = false,
}: PasteJsonImportPanelProps) {
  const importJsonMovies = useVideoStore((s) => s.importJsonMovies);

  const [copied, setCopied] = useState(false);
  const [rawJson, setRawJson] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleCopyScript = async () => {
    setErrorMsg(null);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(LETTERBOXD_CONSOLE_SYNC_SCRIPT);
      } else {
        const helper = document.createElement("textarea");
        helper.value = LETTERBOXD_CONSOLE_SYNC_SCRIPT;
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        document.execCommand("copy");
        document.body.removeChild(helper);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setErrorMsg(
        "Clipboard access was blocked. Allow clipboard permissions or copy manually."
      );
    }
  };

  const handleLoadMovies = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsImporting(true);
    try {
      const res = await importJsonMovies(rawJson);
      setRawJson("");
      setSuccessMsg(
        `Loaded ${res.total} watched films (+${res.added} added, ${res.updated} updated).`
      );
      onSuccess?.();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to parse pasted JSON."
      );
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div
      className={`rounded-xl border border-[var(--surface-border)] bg-[#0f1116]/70 ${
        compact ? "p-3.5" : "p-4"
      } space-y-2.5 text-left`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-[var(--text-primary)]">
            Import via Paste (No .zip needed)
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            Copy films directly from your{" "}
            <span className="font-mono text-[var(--text-primary)]">/films/</span>{" "}
            page in Chrome.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={handleCopyScript}>
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-300" />
              Copied Script
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-[var(--accent)]" />
              Copy Sync Script
            </>
          )}
        </Button>
      </div>

      <ol className="list-inside list-decimal space-y-0.5 text-xs text-[var(--text-muted)]">
        <li>
          Open{" "}
          <span className="font-mono text-[var(--text-primary)]">
            letterboxd.com/&lt;username&gt;/films/
          </span>{" "}
          on desktop.
        </li>
        <li>
          Paste the script into the browser Console and wait for it to copy.
        </li>
        <li>Paste the JSON list below:</li>
      </ol>

      <textarea
        value={rawJson}
        onChange={(e) => {
          setRawJson(e.target.value);
          setErrorMsg(null);
        }}
        rows={compact ? 3 : 4}
        placeholder='Paste JSON array here, e.g. [{"title":"Parasite","year":2019,"rating":5}]'
        className="w-full rounded-xl border border-[var(--surface-border)] bg-[#0f1116] px-3 py-2 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent)] focus:outline-none"
      />

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-400/35 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-400/35 bg-emerald-950/50 px-3 py-2 text-xs text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="flex items-center justify-end">
        <Button
          variant="primary"
          size="sm"
          onClick={handleLoadMovies}
          disabled={isImporting || !rawJson.trim()}
        >
          <ClipboardPaste className="h-3.5 w-3.5" />
          {isImporting ? "Loading Movies..." : "Load Movies"}
        </Button>
      </div>
    </div>
  );
}
