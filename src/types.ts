export type BookFormat = 'epub' | 'pdf' | 'txt' | 'md';
export type BookStatus = 'unread' | 'reading' | 'finished';
export type ReaderTheme = 'light' | 'sepia' | 'sage' | 'dark';
export type ReaderFontFamily = 'serif' | 'sans' | 'kai';
export type PageTurnMode = 'scroll' | 'slide' | 'flip';
export type ShelfMode = '3d' | '2d';
export type WorkspaceGrade = 'dark' | 'light';
export type ShelfFilter = 'all' | 'reading' | 'unread' | 'finished' | BookFormat | 'zotero';

export type PaperRarity =
  | 'gold-secret'
  | 'ultra-gold'
  | 'silver-rare'
  | 'sapphire-rare'
  | 'emerald-spell';

export interface ZoteroPaperMeta {
  itemKey: string;              // Zotero 父条目 8 位 Key
  attachmentKey?: string;       // PDF 附件 8 位 Key（用于 zotero://open-pdf 与按需拉取 PDF）
  libraryType?: 'user' | 'group';
  groupId?: number;
  collectionKeys?: string[];
  collectionNames?: string[];
  publicationTitle?: string;    // 期刊或会议简称（如 Nature, CVPR）
  issn?: string;                // 期刊 ISSN（用于精准拉取真实期刊封面）
  year?: string;
  doi?: string;
  abstractNote?: string;
  quartile?: string;            // 如 "1区 TOP" / "Q1" / "CCF-A"
  jcrQuartile?: string;         // 如 "Q1"
  casQuartile?: string;         // 如 "1区"
  ccfRank?: string;             // 如 "CCF-A"
  impactFactor?: number;        // 如 64.8
  isTop?: boolean;
  starLevel: number;            // 2 ~ 6 颗立体星
  rarity: PaperRarity;
  remotePdfPending?: boolean;
}

export interface BookProgress {
  percentage: number; // 0..100
  chapterIndex: number;
  scrollRatio: number; // 0..1 within current chapter
  pdfPage: number; // 1-based page index for PDF
  pdfScale?: number;
  updatedAt: number;
}

export interface BookMeta {
  id: string;
  title: string;
  author: string;
  description?: string;
  format: BookFormat;
  category?: 'book' | 'zotero';
  zotero?: ZoteroPaperMeta;
  fileSize: number;
  metricLabel: string;
  thicknessRatio: number; // 0.12 .. 1.0 normalized physical spine thickness
  accentColor: string;
  hasBuiltInCover: boolean;
  hasCustomCover: boolean;
  progress: BookProgress;
  status: BookStatus;
  isSample?: boolean;
  addedAt: number;
  lastReadAt?: number;
}

export interface ParsedChapter {
  id: string;
  title: string;
  level: number;
  html?: string;
  textParagraphs?: string[];
  pdfPage?: number;
}

export interface ParsedBook {
  format: BookFormat;
  title: string;
  author: string;
  chapters: ParsedChapter[];
  pdfPageCount?: number;
  cleanup?: () => void;
}

export interface ReaderPreferences {
  theme: ReaderTheme;
  fontFamily?: ReaderFontFamily;
  pageTurnMode: PageTurnMode;
  fontSize: number;
  lineHeight: number;
  maxWidth: number;
  pdfInvertDark: boolean;
}
