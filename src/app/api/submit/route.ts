import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import type { ChordItem, MemberNotesFile, StickyNoteItem } from '@/lib/gig-data';
import {
  commitFilesToGitHub,
  isGitHubConfigured,
  readGitHubJson,
  type GitHubFileCommit,
} from '@/lib/github-store';

const DATA_DIR = path.join(process.cwd(), 'data');
const LYRICS_DIR = path.join(DATA_DIR, 'lyrics');
const NOTES_DIR = path.join(DATA_DIR, 'notes');
const SAFE_ID_RE = /^[a-z0-9-]+$/;

interface SongSectionPatch {
  lines: string[];
  chords?: Record<string, ChordItem[]>;
  pageBreakBefore?: boolean;
}

interface SongPatch {
  key?: string;
  bpm?: string | number | null;
  sections: SongSectionPatch[];
}

interface MemberNotesPatch {
  setlistNotes?: StickyNoteItem[];
  songs?: Record<string, StickyNoteItem[]>;
}

interface SubmitPayload {
  localOnly?: boolean;
  pin?: string;
  setlistPageBreaks?: Record<string, boolean>;
  songs?: Record<string, SongPatch>;
  memberNotes?: Record<string, MemberNotesPatch>;
}

function sanitizeBpm(raw: unknown): number | string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (/^\d+(\.\d+)?$/.test(trimmed)) {
      const parsed = Number(trimmed);
      return Number.isFinite(parsed) ? parsed : trimmed;
    }
    return trimmed;
  }
  return null;
}

function sanitizeChords(
  rawChords: unknown,
  lineCount: number
): Record<string, ChordItem[]> {
  if (!rawChords || typeof rawChords !== 'object') {
    return {};
  }

  const sanitized: Record<string, ChordItem[]> = {};
  for (const [key, value] of Object.entries(rawChords as Record<string, unknown>)) {
    if (!/^\d+$/.test(key)) continue;
    const lineIdx = Number.parseInt(key, 10);
    if (!Number.isInteger(lineIdx) || lineIdx < 0 || lineIdx >= lineCount) continue;
    if (!Array.isArray(value)) continue;

    const cleanItems: ChordItem[] = [];
    for (const entry of value) {
      if (!entry || typeof entry !== 'object') continue;
      const { text, pos } = entry as { text?: unknown; pos?: unknown };
      if (typeof text !== 'string') continue;
      const trimmed = text.trim();
      if (!trimmed) continue;
      if (typeof pos !== 'number' || !Number.isFinite(pos)) continue;

      cleanItems.push({
        text: trimmed,
        pos: Math.max(0, Math.round(pos * 100) / 100),
      });
    }

    if (cleanItems.length > 0) {
      sanitized[String(lineIdx)] = cleanItems;
    }
  }

  return sanitized;
}

function sanitizeStickyNotes(raw: unknown): StickyNoteItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const clean: StickyNoteItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const { id, pageIndex, x, y, text } = entry as {
      id?: unknown;
      pageIndex?: unknown;
      x?: unknown;
      y?: unknown;
      text?: unknown;
    };

    if (typeof id !== 'string' || !id.trim()) continue;
    if (typeof text !== 'string') continue;
    const trimmedText = text.trim();
    if (!trimmedText) continue;

    const cleanPage =
      typeof pageIndex === 'number' && Number.isInteger(pageIndex) && pageIndex >= 0
        ? pageIndex
        : 0;
    const cleanX =
      typeof x === 'number' && Number.isFinite(x)
        ? Math.max(0, Math.min(98, Math.round(x * 100) / 100))
        : 64;
    const cleanY =
      typeof y === 'number' && Number.isFinite(y)
        ? Math.max(0, Math.min(98, Math.round(y * 100) / 100))
        : 12;

    clean.push({
      id: id.trim(),
      pageIndex: cleanPage,
      x: cleanX,
      y: cleanY,
      text: trimmedText,
    });
  }

  return clean;
}

function formatJson(data: unknown): string {
  return `${JSON.stringify(data, null, 2)}\n`;
}

async function readBaseJson<T>(
  repoRelPath: string,
  localPath: string,
  useGitHub: boolean
): Promise<T | null> {
  if (useGitHub) {
    return readGitHubJson<T>(repoRelPath);
  }
  if (!fs.existsSync(localPath)) {
    return null;
  }
  return JSON.parse(fs.readFileSync(localPath, 'utf-8')) as T;
}

function writeLocalFile(localPath: string, content: string): void {
  fs.mkdirSync(path.dirname(localPath), { recursive: true });
  fs.writeFileSync(localPath, content, 'utf-8');
}

export async function POST(request: Request) {
  let body: SubmitPayload;
  try {
    body = (await request.json()) as SubmitPayload;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const localOnly = Boolean(body.localOnly);
  const useGitHub = isGitHubConfigured();
  const isVercel = process.env.VERCEL === '1';

  // Save button on hosted Vercel: acknowledge browser-only draft save without committing to GitHub.
  if (localOnly && (isVercel || useGitHub)) {
    return NextResponse.json({ ok: true, persisted: 'browser' });
  }

  // Submit button: enforce optional band passcode when configured.
  if (!localOnly) {
    const requiredPin = process.env.EDITOR_PIN?.trim();
    if (requiredPin && body.pin !== requiredPin) {
      return NextResponse.json(
        { error: 'Band passcode required.', requiresPin: true },
        { status: 401 }
      );
    }

    if (isVercel && !useGitHub) {
      return NextResponse.json(
        { error: 'GITHUB_TOKEN is not configured on the server.' },
        { status: 503 }
      );
    }
  }

  const setlistBreaks =
    body.setlistPageBreaks && typeof body.setlistPageBreaks === 'object'
      ? body.setlistPageBreaks
      : {};
  const songPatches =
    body.songs && typeof body.songs === 'object' ? body.songs : {};
  const memberNotesPatches =
    body.memberNotes && typeof body.memberNotes === 'object'
      ? body.memberNotes
      : {};

  const hasSetlistPatch = Object.keys(setlistBreaks).length > 0;
  const songIds = Object.keys(songPatches);
  const memberIds = Object.keys(memberNotesPatches);

  if (!hasSetlistPatch && songIds.length === 0 && memberIds.length === 0) {
    return NextResponse.json({
      ok: true,
      persisted: useGitHub && !localOnly ? 'github' : 'disk',
      updatedFiles: [],
    });
  }

  for (const songId of songIds) {
    if (!SAFE_ID_RE.test(songId)) {
      return NextResponse.json({ error: `Invalid songId: ${songId}` }, { status: 400 });
    }
  }

  for (const memberId of memberIds) {
    if (!SAFE_ID_RE.test(memberId)) {
      return NextResponse.json({ error: `Invalid memberId: ${memberId}` }, { status: 400 });
    }
  }

  const filesToWrite: GitHubFileCommit[] = [];
  const changedSongTitles: string[] = [];
  const changedMemberNames: string[] = [];

  try {
    // 1. Apply set list page breaks (kept for backwards compatibility)
    if (hasSetlistPatch) {
      const setlistPath = path.join(DATA_DIR, 'setlist.json');
      const setlist = await readBaseJson<{ items?: Array<Record<string, unknown>> }>(
        'data/setlist.json',
        setlistPath,
        useGitHub && !localOnly
      );

      if (!setlist || !Array.isArray(setlist.items)) {
        return NextResponse.json({ error: 'setlist.json not found.' }, { status: 404 });
      }

      let changed = false;
      for (const [idxStr, val] of Object.entries(setlistBreaks)) {
        if (!/^\d+$/.test(idxStr) || typeof val !== 'boolean') continue;
        const idx = Number.parseInt(idxStr, 10);
        const item = setlist.items[idx];
        if (!item || item.type === 'page-break') continue;

        if (val) {
          item.pageBreakBefore = true;
        } else {
          delete item.pageBreakBefore;
        }
        changed = true;
      }

      if (changed) {
        filesToWrite.push({
          path: 'data/setlist.json',
          content: formatJson(setlist),
        });
      }
    }

    // 2. Apply song lyric/chord/pageBreakBefore patches
    for (const songId of songIds) {
      const patch = songPatches[songId];
      if (!patch || !Array.isArray(patch.sections)) continue;

      const repoRelPath = `data/lyrics/${songId}.json`;
      const localPath = path.join(LYRICS_DIR, `${songId}.json`);
      const lyrics = await readBaseJson<{
        title?: string;
        key?: string;
        bpm?: number | string | null;
        sections?: Array<Record<string, unknown>>;
      }>(repoRelPath, localPath, useGitHub && !localOnly);

      if (!lyrics || !Array.isArray(lyrics.sections)) {
        return NextResponse.json(
          { error: `Lyric file for "${songId}" not found.` },
          { status: 404 }
        );
      }

      if (typeof patch.key === 'string') {
        lyrics.key = patch.key.trim();
      }
      if (patch.bpm !== undefined) {
        lyrics.bpm = sanitizeBpm(patch.bpm);
      }

      patch.sections.forEach((secPatch, secIdx) => {
        const targetSection = lyrics.sections?.[secIdx];
        if (!targetSection || !secPatch) return;

        if (
          Array.isArray(secPatch.lines) &&
          secPatch.lines.every((l) => typeof l === 'string')
        ) {
          targetSection.lines = secPatch.lines;
          const cleanChords = sanitizeChords(secPatch.chords, secPatch.lines.length);
          if (Object.keys(cleanChords).length > 0) {
            targetSection.chords = cleanChords;
          } else {
            delete targetSection.chords;
          }
        }

        if (typeof secPatch.pageBreakBefore === 'boolean') {
          if (secPatch.pageBreakBefore) {
            targetSection.pageBreakBefore = true;
          } else {
            delete targetSection.pageBreakBefore;
          }
        }
      });

      filesToWrite.push({
        path: repoRelPath,
        content: formatJson(lyrics),
      });
      changedSongTitles.push(
        typeof lyrics.title === 'string' && lyrics.title.trim()
          ? lyrics.title.trim()
          : songId
      );
    }

    // 3. Apply per-member draggable note patches
    for (const memberId of memberIds) {
      const memberPatch = memberNotesPatches[memberId];
      if (!memberPatch || typeof memberPatch !== 'object') continue;

      const repoRelPath = `data/notes/${memberId}.json`;
      const localPath = path.join(NOTES_DIR, `${memberId}.json`);
      const existing = await readBaseJson<Partial<MemberNotesFile>>(
        repoRelPath,
        localPath,
        useGitHub && !localOnly
      );

      const fallbackName = memberId.charAt(0).toUpperCase() + memberId.slice(1);
      const notesFile: MemberNotesFile = {
        memberId: existing?.memberId || memberId,
        name: existing?.name || fallbackName,
        ...(Array.isArray(existing?.setlistNotes) && existing.setlistNotes.length > 0
          ? { setlistNotes: existing.setlistNotes }
          : {}),
        songs:
          existing?.songs && typeof existing.songs === 'object'
            ? { ...existing.songs }
            : {},
      };

      let memberChanged = false;

      if (Array.isArray(memberPatch.setlistNotes)) {
        const cleanedSetlist = sanitizeStickyNotes(memberPatch.setlistNotes);
        if (cleanedSetlist.length > 0) {
          notesFile.setlistNotes = cleanedSetlist;
        } else {
          delete notesFile.setlistNotes;
        }
        memberChanged = true;
      }

      if (memberPatch.songs && typeof memberPatch.songs === 'object') {
        for (const [songId, rawList] of Object.entries(memberPatch.songs)) {
          if (!SAFE_ID_RE.test(songId)) continue;
          const cleaned = sanitizeStickyNotes(rawList);
          if (cleaned.length > 0) {
            notesFile.songs[songId] = cleaned;
          } else {
            delete notesFile.songs[songId];
          }
          memberChanged = true;
        }
      }

      if (memberChanged) {
        filesToWrite.push({
          path: repoRelPath,
          content: formatJson(notesFile),
        });
        changedMemberNames.push(notesFile.name);
      }
    }

    if (filesToWrite.length === 0) {
      return NextResponse.json({
        ok: true,
        persisted: useGitHub && !localOnly ? 'github' : 'disk',
        updatedFiles: [],
      });
    }

    // Commit atomically to GitHub on hosted Submit
    if (!localOnly && useGitHub) {
      const summaryParts: string[] = [];
      if (changedSongTitles.length > 0) {
        summaryParts.push(changedSongTitles.join(', '));
      }
      if (changedMemberNames.length > 0) {
        summaryParts.push(`${changedMemberNames.join(', ')} notes`);
      }
      if (hasSetlistPatch) {
        summaryParts.push('set list layout');
      }
      const message = `Update ${summaryParts.join(' · ')} (web editor)`;
      const commit = await commitFilesToGitHub(filesToWrite, message);

      return NextResponse.json({
        ok: true,
        persisted: 'github',
        commitSha: commit.sha,
        updatedFiles: filesToWrite.map((f) => f.path),
      });
    }

    // Local disk persistence for `npm run dev`
    for (const file of filesToWrite) {
      writeLocalFile(path.join(process.cwd(), file.path), file.content);
    }

    return NextResponse.json({
      ok: true,
      persisted: 'disk',
      updatedFiles: filesToWrite.map((f) => f.path),
    });
  } catch (err) {
    console.error('Submit error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save changes.' },
      { status: 500 }
    );
  }
}
