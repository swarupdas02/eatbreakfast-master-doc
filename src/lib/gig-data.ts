import fs from 'node:fs';
import path from 'node:path';
import { isGitHubConfigured, readGitHubJson } from './github-store';

export interface BandMember {
  id: string;
  name: string;
}

export interface StickyNoteItem {
  id: string;
  pageIndex: number;
  x: number;
  y: number;
  text: string;
}

export interface MemberNotesFile {
  memberId: string;
  name: string;
  setlistNotes?: StickyNoteItem[];
  songs: Record<string, StickyNoteItem[]>;
}

export interface GigInfo {
  band: string;
  title?: string;
  subtitle?: string;
  date?: string;
  venue?: string;
  notes?: string;
  members?: BandMember[];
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
  members: BandMember[];
  memberNotesById: Record<string, MemberNotesFile>;
  actCount: number;
  breakCount: number;
  readyCount: number;
}

const DATA_DIR = path.join(process.cwd(), 'data');
const LYRICS_DIR = path.join(DATA_DIR, 'lyrics');
const NOTES_DIR = path.join(DATA_DIR, 'notes');

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function readLocalJson<T>(filePath: string): T {
  const raw = fs.readFileSync(filePath, 'utf-8');
  return JSON.parse(raw) as T;
}

function readLocalLyrics(songId: string): SongLyrics | null {
  try {
    return readLocalJson<SongLyrics>(path.join(LYRICS_DIR, `${songId}.json`));
  } catch {
    return null;
  }
}

function normalizeNotesList(raw: unknown): StickyNoteItem[] {
  if (!Array.isArray(raw)) return [];
  const items: StickyNoteItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const { id, pageIndex, x, y, text } = entry as Partial<StickyNoteItem>;
    if (typeof id !== 'string' || !id) continue;
    items.push({
      id,
      pageIndex: typeof pageIndex === 'number' && Number.isInteger(pageIndex) && pageIndex >= 0 ? pageIndex : 0,
      x: typeof x === 'number' && Number.isFinite(x) ? x : 64,
      y: typeof y === 'number' && Number.isFinite(y) ? y : 12,
      text: typeof text === 'string' ? text : '',
    });
  }
  return items;
}

function normalizeMemberNotesFile(
  parsed: Partial<MemberNotesFile> | null,
  member: BandMember
): MemberNotesFile {
  const songs: Record<string, StickyNoteItem[]> = {};
  if (parsed?.songs && typeof parsed.songs === 'object') {
    for (const [songId, list] of Object.entries(parsed.songs)) {
      const normalized = normalizeNotesList(list);
      if (normalized.length > 0) {
        songs[songId] = normalized;
      }
    }
  }
  const setlistNotes = normalizeNotesList(parsed?.setlistNotes);
  return {
    memberId: parsed?.memberId || member.id,
    name: parsed?.name || member.name,
    ...(setlistNotes.length > 0 ? { setlistNotes } : {}),
    songs,
  };
}

function readLocalMemberNotes(member: BandMember): MemberNotesFile {
  try {
    const parsed = readLocalJson<Partial<MemberNotesFile>>(
      path.join(NOTES_DIR, `${member.id}.json`)
    );
    return normalizeMemberNotesFile(parsed, member);
  } catch {
    return {
      memberId: member.id,
      name: member.name,
      songs: {},
    };
  }
}

async function readDataJson<T>(repoRelPath: string, localPath: string): Promise<T> {
  if (isGitHubConfigured()) {
    try {
      const remote = await readGitHubJson<T>(repoRelPath);
      if (remote !== null) {
        return remote;
      }
    } catch (err) {
      console.error(`Falling back to local ${repoRelPath}:`, err);
    }
  }
  return readLocalJson<T>(localPath);
}

async function readLyricsFile(songId: string): Promise<SongLyrics | null> {
  if (isGitHubConfigured()) {
    try {
      const remote = await readGitHubJson<SongLyrics>(`data/lyrics/${songId}.json`);
      if (remote !== null) {
        return remote;
      }
    } catch (err) {
      console.error(`Falling back to local lyrics for ${songId}:`, err);
    }
  }
  return readLocalLyrics(songId);
}

async function readMemberNotesFile(member: BandMember): Promise<MemberNotesFile> {
  if (isGitHubConfigured()) {
    try {
      const remote = await readGitHubJson<Partial<MemberNotesFile>>(
        `data/notes/${member.id}.json`
      );
      if (remote !== null) {
        return normalizeMemberNotesFile(remote, member);
      }
    } catch (err) {
      console.error(`Falling back to local notes for ${member.id}:`, err);
    }
  }
  return readLocalMemberNotes(member);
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

export async function loadGigInfo(): Promise<GigInfo> {
  return readDataJson<GigInfo>('data/gig.json', path.join(DATA_DIR, 'gig.json'));
}

export async function loadMasterDocument(): Promise<MasterDocument> {
  const [gig, setlist] = await Promise.all([
    loadGigInfo(),
    readDataJson<SetlistData>('data/setlist.json', path.join(DATA_DIR, 'setlist.json')),
  ]);

  const members: BandMember[] = Array.isArray(gig.members) ? gig.members : [];
  const items = Array.isArray(setlist.items) ? setlist.items : [];
  const songRefs: Array<{ actName: string; songRef: SetlistSongRef }> = [];
  let actCount = 0;
  let breakCount = 0;

  for (const item of items) {
    if (item.type === 'page-break') continue;
    if (item.type === 'break') {
      breakCount += 1;
      continue;
    }
    if (item.type === 'act') {
      actCount += 1;
      const actSongs = Array.isArray(item.songs) ? item.songs : [];
      for (const songRef of actSongs) {
        songRefs.push({ actName: item.name || 'Set', songRef });
      }
    }
  }

  const [loadedLyrics, loadedNotes] = await Promise.all([
    Promise.all(songRefs.map(({ songRef }) => readLyricsFile(songRef.id))),
    Promise.all(members.map((member) => readMemberNotesFile(member))),
  ]);

  const songs: ResolvedSong[] = [];
  const songsById: Record<string, ResolvedSong> = {};

  songRefs.forEach(({ actName, songRef }, idx) => {
    const lyricData = loadedLyrics[idx];
    const ready = hasLyrics(lyricData);

    const bpmSource = songRef.bpm ?? lyricData?.bpm ?? '';
    const bpm = bpmSource === null || bpmSource === undefined ? '' : String(bpmSource);

    const notes = [songRef.notes, lyricData?.notes]
      .map((n) => (n ?? '').trim())
      .filter(Boolean)
      .join(' — ');

    const resolved: ResolvedSong = {
      num: pad2(idx + 1),
      id: songRef.id,
      actName,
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
  });

  const memberNotesById: Record<string, MemberNotesFile> = {};
  for (const notesFile of loadedNotes) {
    memberNotesById[notesFile.memberId] = notesFile;
  }

  const readyCount = songs.filter((song) => song.ready).length;

  return {
    gig,
    setlist: { items },
    songs,
    songsById,
    members,
    memberNotesById,
    actCount,
    breakCount,
    readyCount,
  };
}
