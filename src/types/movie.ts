export type SceneType = "exterior" | "interior";

export type ShelfSection =
  | "Diary / Recently Logged"
  | "Watched — All Films"
  | "Watchlist"
  | "Top Rated & Likes"
  | "Lists";

export type ShelfTab =
  | "ALL"
  | "RECENT"
  | "HIGHEST RATED"
  | "LIKED"
  | "UNRATED"
  | "A-Z";

export interface WatchEvent {
  date: string;
  rating: number | null;
  isRewatch?: boolean;
  review?: string | null;
}

export interface MovieItem {
  id: string;
  title: string;
  year: number | null;
  memberRating: number | null;
  watchedDate: string | null;
  earliestWatchedDate?: string | null;
  watchHistory?: WatchEvent[];
  tmdbId: string | null;
  posterUrl: string | null;
  reviewSnippet: string | null;
  letterboxdUrl: string;
  synopsis?: string | null;
  runtime?: number | null;
  director?: string | null;
  genres?: string[];
  section?: ShelfSection;
  inWatchlist?: boolean;
  isWatched?: boolean;
  isLiked?: boolean;
  isRewatch?: boolean;
  tags?: string[];
}

export interface ImportAuditCounts {
  watchedCsvRows: number;
  diaryCsvRows: number;
  ratingsCsvRows: number;
  reviewsCsvRows: number;
  likesCsvRows: number;
  watchlistCsvRows: number;
  uniqueTotal: number;
  watchedTotal: number;
  ratedTotal: number;
  unratedTotal: number;
}

export interface LetterboxdList {
  id: string;
  title: string;
  description?: string | null;
  url: string;
  films: MovieItem[];
  filmCount?: number;
}

export interface CollectionStats {
  watchedCount: number;
  diaryCount: number;
  watchlistCount: number;
  likesCount: number;
  listsCount: number;
}

export interface LetterboxdResponse {
  username: string;
  films: MovieItem[];
  lists: LetterboxdList[];
  source: "letterboxd" | "export";
  enrichedWithTmdb: boolean;
  tmdbConfigured?: boolean;
  stats?: CollectionStats;
}
