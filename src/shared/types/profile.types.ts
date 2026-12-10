import type { CatalogBook } from './catalog.types';

export interface AvatarImage {
  uri: string;
  fileName: string;
  size: number;
  body: Blob;
  dispose: () => void;
}
export interface AvatarUpload {
  uploadUrl: string;
  filePath: string;
  headers: Record<string, string>;
}
export interface ProfileSession { userId: string; token: string; version: number }
export interface ProfileSnapshot {
  sessionId: number;
  userId: string | null;
  busy: 'name' | 'password' | 'avatar' | null;
  books: CatalogBook[] | null;
  isLoadingBooks: boolean;
  booksError: string | null;
}
