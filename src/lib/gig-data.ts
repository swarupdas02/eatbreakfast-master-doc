import fs from 'node:fs';
import path from 'node:path';

export interface GigInfo {
  band: string;
  title?: string;
  subtitle?: string;
  date?: string;
  venue?: string;
  notes?: string;
}

export interface SetlistSongRef {
  id: string;
  title?: string;
  key?: string;
  bpm?: number | string | null;
  tuning?: string;
  notes?: string;
}

export interface SetlistActItem {
  type: 'act';
  name: string;
  songs: SetlistSongRef[];
  pageBreakBefore?: boolean;
}

export interface SetlistBreakItem {
  type: 'break';
  label?: string;
  pageBreakBefore?: boolean;
}

export interface SetlistPageBreakItem {
  type: 'page-break';
}

export type SetlistItem = SetlistActItem | SetlistBreakItem | SetlistPageBreakItem;

export interface SetlistData {
  items: SetlistItem[];
}

export type DocumentMode = 'lyrics' | 'chords';

export interface ChordItem {
  text: string;
  pos: number;
}

export interface LyricSection {
  label?: string;
  note?: string;
  lines: string[];
  chords?: Record<string, ChordItem[]>;
  pageBreakBefore?: boolean;
}

export interface SongLyrics {
  id?: string;
  title?: string;
  key?: string;
  bpm?: number | string | null;
  tuning?: string;
  columns?: number;
  notes?: string;
  sections?: LyricSection[];
}

export interface ResolvedSong {
  num: string;
  id: string;
  actName: string;
  title: string;
  key: string;
  bpm: string;
  tuning: string;
  columns: number;
  notes: string;
  sections: LyricSection[];
  ready: boolean;
}

export interface MasterDocument {
  gig: GigInfo;
  setlist: SetlistData;
  songs: ResolvedSong[];
  songsById: Record<string, ResolvedSong>;
  actCount: number;
  breakCount: number;
  readyCount: number;
}

const DATA_DIR = path.join(process.cwd(), 'data');
const LYRICS_DIR = path.join(DATA_DIR, 'lyrics');

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function readJsonFile<T>(filePath: string): T {
  const raw = fs.readFileSync(filePath, 'utf-8');
  return JSON.parse(raw) as T;
}

function readLyricsFile(songId: string): SongLyrics | null {
  try {
    const filePath = path.join(LYRICS_DIR, `${songId}.json`);
    return readJsonFile<SongLyrics>(filePath);
  } catch {
    return null;
  }
}

function hasLyrics(lyrics: SongLyrics | null): boolean {
  if (!lyrics || !Array.isArray(lyrics.sections)) {
    return false;
  }
  return lyrics.sections.some(
    (section) =>
      Array.isArray(section.lines) &&
      section.lines.some((line) => String(line).trim() !== '')
  );
}

export function loadGigInfo(): GigInfo {
  return readJsonFile<GigInfo>(path.join(DATA_DIR, 'gig.json'));
}

export function loadMasterDocument(): MasterDocument {
  const gig = loadGigInfo();
  const setlist = readJsonFile<SetlistData>(path.join(DATA_DIR, 'setlist.json'));
  const items = Array.isArray(setlist.items) ? setlist.items : [];

  const songs: ResolvedSong[] = [];
  const songsById: Record<string, ResolvedSong> = {};
  let actCount = 0;
  let breakCount = 0;
  let songCounter = 0;

  for (const item of items) {
    if (item.type === 'page-break') {
      continue;
    }

    if (item.type === 'break') {
      breakCount += 1;
      continue;
    }

    if (item.type === 'act') {
      actCount += 1;
      const actSongs = Array.isArray(item.songs) ? item.songs : [];

      for (const songRef of actSongs) {
        songCounter += 1;
        const lyricData = readLyricsFile(songRef.id);
        const ready = hasLyrics(lyricData);

        const bpmSource = songRef.bpm ?? lyricData?.bpm ?? '';
        const bpm = bpmSource === null || bpmSource === undefined ? '' : String(bpmSource);

        const notes = [songRef.notes, lyricData?.notes]
          .map((n) => (n ?? '').trim())
          .filter(Boolean)
          .join(' — ');

        const resolved: ResolvedSong = {
          num: pad2(songCounter),
          id: songRef.id,
          actName: item.name || 'Set',
          title: songRef.title || lyricData?.title || songRef.id,
          key: (songRef.key || lyricData?.key || '').trim(),
          bpm: bpm.trim(),
          tuning: (songRef.tuning || lyricData?.tuning || '').trim(),
          columns: lyricData?.columns === 2 ? 2 : 1,
          notes,
          sections: Array.isArray(lyricData?.sections) ? lyricData.sections : [],
          ready,
        };

        songs.push(resolved);
        songsById[resolved.id] = resolved;
      }
    }
  }

  const readyCount = songs.filter((song) => song.ready).length;

  return {
    gig,
    setlist: { items },
    songs,
    songsById,
    actCount,
    breakCount,
    readyCount,
  };
}
