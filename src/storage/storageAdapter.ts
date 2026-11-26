import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { BookMeta } from '../types';

interface CoverRecord {
  active: Blob;
  original: Blob;
}

interface ExpoReaderDB extends DBSchema {
  books_meta: {
    key: string;
    value: BookMeta;
  };
  books_files: {
    key: string;
    value: Blob;
  };
  books_covers: {
    key: string;
    value: CoverRecord;
  };
}

/**
 * StorageAdapter decouples UI & reader logic from underlying persistence.
 * Web uses IndexedDB by default; desktop packagers (e.g. Tauri v2 / Electron)
 * can implement this interface against native filesystem directories.
 */
export interface StorageAdapter {
  listBooks(): Promise<BookMeta[]>;
  saveBook(meta: BookMeta, fileBlob: Blob, coverBlob: Blob): Promise<void>;
  saveBookFile(id: string, fileBlob: Blob): Promise<void>;
  saveBookCover(id: string, coverBlob: Blob, preserveCustom?: boolean): Promise<void>;
  updateBookMeta(id: string, patch: Partial<BookMeta>): Promise<BookMeta | null>;
  updateCustomCover(id: string, customCoverBlob: Blob, accentColor: string): Promise<BookMeta | null>;
  restoreOriginalCover(id: string, accentColor: string): Promise<BookMeta | null>;
  getBookFile(id: string): Promise<Blob | null>;
  getCoverBlob(id: string): Promise<Blob | null>;
  getOriginalCoverBlob(id: string): Promise<Blob | null>;
  deleteBook(id: string): Promise<void>;
}

const DB_NAME = 'expo-3d-reader-db';
const DB_VERSION = 1;

export class IndexedDBStorageAdapter implements StorageAdapter {
  private dbPromise: Promise<IDBPDatabase<ExpoReaderDB>> | null = null;

  private getDB(): Promise<IDBPDatabase<ExpoReaderDB>> {
    if (!this.dbPromise) {
      this.dbPromise = openDB<ExpoReaderDB>(DB_NAME, DB_VERSION, {
        upgrade(db) {
          if (!db.objectStoreNames.contains('books_meta')) {
            db.createObjectStore('books_meta', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('books_files')) {
            db.createObjectStore('books_files');
          }
          if (!db.objectStoreNames.contains('books_covers')) {
            db.createObjectStore('books_covers');
          }
        },
      });
    }
    return this.dbPromise;
  }

  async listBooks(): Promise<BookMeta[]> {
    const db = await this.getDB();
    const all = await db.getAll('books_meta');
    return all.sort((a, b) => {
      const timeA = a.lastReadAt ?? a.addedAt;
      const timeB = b.lastReadAt ?? b.addedAt;
      return timeB - timeA;
    });
  }

  async saveBook(meta: BookMeta, fileBlob: Blob, coverBlob: Blob): Promise<void> {
    const db = await this.getDB();
    const tx = db.transaction(['books_meta', 'books_files', 'books_covers'], 'readwrite');
    await Promise.all([
      tx.objectStore('books_meta').put(meta),
      tx.objectStore('books_files').put(fileBlob, meta.id),
      tx.objectStore('books_covers').put({ active: coverBlob, original: coverBlob }, meta.id),
      tx.done,
    ]);
  }

  async saveBookFile(id: string, fileBlob: Blob): Promise<void> {
    const db = await this.getDB();
    await db.put('books_files', fileBlob, id);
  }

  async saveBookCover(id: string, coverBlob: Blob, preserveCustom = true): Promise<void> {
    const db = await this.getDB();
    const existing = await db.get('books_covers', id);
    const active = preserveCustom && existing ? existing.active : coverBlob;
    await db.put('books_covers', { active, original: coverBlob }, id);
  }

  async updateBookMeta(id: string, patch: Partial<BookMeta>): Promise<BookMeta | null> {
    const db = await this.getDB();
    const existing = await db.get('books_meta', id);
    if (!existing) return null;
    const updated: BookMeta = {
      ...existing,
      ...patch,
      progress: patch.progress ? { ...existing.progress, ...patch.progress } : existing.progress,
    };
    await db.put('books_meta', updated);
    return updated;
  }

  async updateCustomCover(id: string, customCoverBlob: Blob, accentColor: string): Promise<BookMeta | null> {
    const db = await this.getDB();
    const existingMeta = await db.get('books_meta', id);
    if (!existingMeta) return null;
    const existingCover = await db.get('books_covers', id);
    const original = existingCover?.original ?? customCoverBlob;

    const updatedMeta: BookMeta = {
      ...existingMeta,
      hasCustomCover: true,
      accentColor,
    };

    const tx = db.transaction(['books_meta', 'books_covers'], 'readwrite');
    await Promise.all([
      tx.objectStore('books_meta').put(updatedMeta),
      tx.objectStore('books_covers').put({ active: customCoverBlob, original }, id),
      tx.done,
    ]);
    return updatedMeta;
  }

  async restoreOriginalCover(id: string, accentColor: string): Promise<BookMeta | null> {
    const db = await this.getDB();
    const existingMeta = await db.get('books_meta', id);
    const existingCover = await db.get('books_covers', id);
    if (!existingMeta || !existingCover) return null;

    const updatedMeta: BookMeta = {
      ...existingMeta,
      hasCustomCover: false,
      accentColor,
    };

    const tx = db.transaction(['books_meta', 'books_covers'], 'readwrite');
    await Promise.all([
      tx.objectStore('books_meta').put(updatedMeta),
      tx.objectStore('books_covers').put(
        { active: existingCover.original, original: existingCover.original },
        id
      ),
      tx.done,
    ]);
    return updatedMeta;
  }

  async getBookFile(id: string): Promise<Blob | null> {
    const db = await this.getDB();
    return (await db.get('books_files', id)) ?? null;
  }

  async getCoverBlob(id: string): Promise<Blob | null> {
    const db = await this.getDB();
    const record = await db.get('books_covers', id);
    return record?.active ?? null;
  }

  async getOriginalCoverBlob(id: string): Promise<Blob | null> {
    const db = await this.getDB();
    const record = await db.get('books_covers', id);
    return record?.original ?? null;
  }

  async deleteBook(id: string): Promise<void> {
    const db = await this.getDB();
    const tx = db.transaction(['books_meta', 'books_files', 'books_covers'], 'readwrite');
    await Promise.all([
      tx.objectStore('books_meta').delete(id),
      tx.objectStore('books_files').delete(id),
      tx.objectStore('books_covers').delete(id),
      tx.done,
    ]);
  }
}

export const storage: StorageAdapter = new IndexedDBStorageAdapter();
