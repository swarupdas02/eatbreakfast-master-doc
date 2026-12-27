import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import type { ChordItem } from '@/lib/gig-data';

const DATA_DIR = path.join(process.cwd(), 'data');
const LYRICS_DIR = path.join(DATA_DIR, 'lyrics');
const SONG_ID_RE = /^[a-z0-9-]+$/;

interface UpdateLyricsPayload {
  songId: string;
  sectionIndex: number;
  lines: string[];
  chords?: Record<string, ChordItem[]>;
}

function writeJson(filePath: string, data: unknown): void {
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf-8');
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

export async function POST(request: Request) {
  let body: Partial<UpdateLyricsPayload>;
  try {
    body = (await request.json()) as Partial<UpdateLyricsPayload>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const { songId, sectionIndex, lines, chords } = body;

  if (typeof songId !== 'string' || !SONG_ID_RE.test(songId)) {
    return NextResponse.json({ error: 'Invalid songId.' }, { status: 400 });
  }

  if (
    typeof sectionIndex !== 'number' ||
    !Number.isInteger(sectionIndex) ||
    sectionIndex < 0
  ) {
    return NextResponse.json(
      { error: 'sectionIndex must be a non-negative integer.' },
      { status: 400 }
    );
  }

  if (!Array.isArray(lines) || lines.some((l) => typeof l !== 'string')) {
    return NextResponse.json(
      { error: 'lines must be an array of strings.' },
      { status: 400 }
    );
  }

  const lyricPath = path.join(LYRICS_DIR, `${songId}.json`);
  if (!fs.existsSync(lyricPath)) {
    return NextResponse.json(
      { error: `Lyric file for "${songId}" not found.` },
      { status: 404 }
    );
  }

  const lyrics = JSON.parse(fs.readFileSync(lyricPath, 'utf-8')) as {
    sections?: Array<Record<string, unknown>>;
  };

  if (!Array.isArray(lyrics.sections) || sectionIndex >= lyrics.sections.length) {
    return NextResponse.json(
      { error: 'sectionIndex out of range.' },
      { status: 400 }
    );
  }

  const section = lyrics.sections[sectionIndex];
  if (!section) {
    return NextResponse.json({ error: 'Section not found.' }, { status: 400 });
  }

  section.lines = lines;
  const cleanChords = sanitizeChords(chords, lines.length);
  if (Object.keys(cleanChords).length > 0) {
    section.chords = cleanChords;
  } else {
    delete section.chords;
  }

  writeJson(lyricPath, lyrics);
  return NextResponse.json({ ok: true });
}
