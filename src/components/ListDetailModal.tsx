"use client";

import { ExternalLink, Film } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useVideoStore } from "@/store/useVideoStore";

export function ListDetailModal() {
  const selectedList = useVideoStore((s) => s.selectedList);
  const setSelectedList = useVideoStore((s) => s.setSelectedList);
  const pickUpMovie = useVideoStore((s) => s.pickUpMovie);

  return (
    <Modal
      open={Boolean(selectedList)}
      onClose={() => setSelectedList(null)}
      title={selectedList?.title ?? "Curated List"}
      subtitle="Curated List"
      maxWidthClass="max-w-xl"
    >
      {selectedList && (
        <div className="flex flex-1 flex-col overflow-hidden p-5 sm:p-6">
          {selectedList.description && (
            <p className="mb-4 text-sm leading-relaxed text-[var(--text-muted)]">
              {selectedList.description}
            </p>
          )}

          <div className="flex-1 overflow-y-auto pr-1">
            {selectedList.films.length === 0 ? (
              <div className="rounded-xl border border-[var(--surface-border)] bg-[#0f1116]/60 p-6 text-center text-sm text-[var(--text-muted)]">
                Open on Letterboxd to browse all titles in this list, or import
                your full Letterboxd export (.zip).
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {selectedList.films.map((film) => (
                  <button
                    key={film.id}
                    type="button"
                    onClick={() => {
                      setSelectedList(null);
                      pickUpMovie(film);
                    }}
                    className="flex min-h-[44px] items-center gap-3 rounded-xl border border-[var(--surface-border)] bg-[#0f1116]/60 p-3 text-left transition hover:border-[var(--accent)]/60 hover:bg-white/5 cursor-pointer"
                  >
                    <div className="flex h-10 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--surface-border)] bg-[#14161b] text-[var(--accent)]">
                      <Film className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                        {film.title}
                      </div>
                      {film.year && (
                        <div className="font-mono text-xs text-[var(--text-muted)]">
                          {film.year}
                        </div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 border-t border-[var(--surface-border)] pt-4">
            <a
              href={selectedList.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[#14161b] transition hover:bg-[var(--accent-hover)]"
            >
              <ExternalLink className="h-4 w-4" />
              Open List on Letterboxd
            </a>
          </div>
        </div>
      )}
    </Modal>
  );
}
