"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  ChevronDown,
  ChevronUp,
  FolderArchive,
  KeyRound,
  Loader2,
  UserCheck,
} from "lucide-react";
import { PasteJsonImportPanel } from "@/components/PasteJsonImportPanel";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { useVideoStore } from "@/store/useVideoStore";

export function LandingGate() {
  const {
    username: storedUsername,
    isLoading,
    error,
    tmdbServerConfigured,
    hasClientTmdbKey,
    tmdbKeySaving,
    tmdbKeyError,
    submitUsername,
    importExportFiles,
    saveClientTmdbKey,
    clearClientTmdbKey,
    clearError,
  } = useVideoStore();

  const [input, setInput] = useState(
    storedUsername && storedUsername !== "letterboxd-export"
      ? storedUsername
      : ""
  );
  const [showOtherOptions, setShowOtherOptions] = useState(false);
  const [tmdbInput, setTmdbInput] = useState("");
  const [tmdbSavedFlash, setTmdbSavedFlash] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await submitUsername(input);
  };

  const handleImportChange = async (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await importExportFiles(e.target.files);
      e.target.value = "";
    }
  };

  const handleSaveTmdbKey = async () => {
    const ok = await saveClientTmdbKey(tmdbInput);
    if (ok) {
      setTmdbInput("");
      setTmdbSavedFlash(true);
      setTimeout(() => setTmdbSavedFlash(false), 2500);
    }
  };

  return (
    <div
      style={{ zIndex: "var(--z-gate)" }}
      className="safe-area-viewport pointer-events-none fixed inset-0 flex min-h-dvh items-center justify-center overflow-y-auto bg-black/25"
    >
      <Panel
        elevated
        className="pointer-events-auto mx-3 w-full max-w-md p-6 sm:p-7"
      >
        <div className="mb-5">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-[26px]">
            Arya&apos;s Video Store
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
            Walk through your watched films inside a 3D video store.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="letterboxd-username"
              className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]"
            >
              Letterboxd username
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm text-[var(--accent)]">
                @
              </span>
              <input
                id="letterboxd-username"
                type="text"
                autoComplete="username"
                placeholder="e.g. davidehrlich"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  if (error) clearError();
                }}
                disabled={isLoading}
                className="min-h-[44px] w-full rounded-xl border border-[var(--surface-border)] bg-[#0f1116]/80 py-2.5 pl-8 pr-4 font-mono text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/25 disabled:opacity-60"
              />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-400/35 bg-rose-950/55 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200"
            >
              {error}
            </div>
          )}

          <div className="flex flex-col gap-2.5 pt-1">
            <Button
              type="submit"
              variant="primary"
              disabled={isLoading}
              className="w-full"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Stocking Shelves...
                </>
              ) : (
                <>
                  <UserCheck className="h-4 w-4" />
                  Enter Store
                </>
              )}
            </Button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".zip,.csv"
              multiple
              className="hidden"
              onChange={handleImportChange}
            />

            <Button
              variant="secondary"
              onClick={() => fileInputRef.current?.click()}
              disabled={isLoading}
              className="w-full"
            >
              <FolderArchive className="h-4 w-4 text-[var(--accent)]" />
              Import Full Library (.zip)
            </Button>

            <p className="text-center text-xs leading-relaxed text-[var(--text-muted)]">
              Shows every film you&apos;ve watched—not just your newest ~50
              diary logs.
            </p>
          </div>
        </form>

        <div className="mt-4 border-t border-[var(--surface-border)] pt-3">
          <button
            type="button"
            onClick={() => setShowOtherOptions((prev) => !prev)}
            className="flex min-h-[36px] w-full items-center justify-between text-xs font-medium text-[var(--text-muted)] transition hover:text-[var(--text-primary)] cursor-pointer"
          >
            <span>Other import options</span>
            {showOtherOptions ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>

          {showOtherOptions && (
            <div className="mt-3 space-y-3">
              <PasteJsonImportPanel compact />

              {!tmdbServerConfigured && (
                <div className="space-y-2 rounded-xl border border-[var(--surface-border)] bg-[#0f1116]/60 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                    <KeyRound className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>
                      {hasClientTmdbKey
                        ? "Poster key saved in browser"
                        : "Optional: Add TMDB key for HD posters"}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={tmdbInput}
                      onChange={(e) => setTmdbInput(e.target.value)}
                      placeholder="TMDB v3 key or v4 token"
                      className="min-h-[38px] min-w-0 flex-1 rounded-xl border border-[var(--surface-border)] bg-[#0f1116] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent)] focus:outline-none"
                    />
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={tmdbKeySaving || !tmdbInput.trim()}
                      onClick={() => void handleSaveTmdbKey()}
                    >
                      {tmdbKeySaving
                        ? "Saving..."
                        : tmdbSavedFlash
                          ? "Saved"
                          : "Save"}
                    </Button>
                    {hasClientTmdbKey && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={clearClientTmdbKey}
                      >
                        Clear
                      </Button>
                    )}
                  </div>
                  {tmdbKeyError && (
                    <p className="text-xs text-rose-300">{tmdbKeyError}</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}
