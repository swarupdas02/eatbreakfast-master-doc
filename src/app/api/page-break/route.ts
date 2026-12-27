import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';

const DATA_DIR = path.join(process.cwd(), 'data');
const LYRICS_DIR = path.join(DATA_DIR, 'lyrics');
const SONG_ID_RE = /^[a-z0-9-]+$/;

interface SetlistPageBreakPayload {
  target: 'setlist';
  itemIndex: number;
  pageBreakBefore: boolean;
}

interface LyricPageBreakPayload {
  target: 'lyric';
  songId: string;
  sectionIndex: number;
  pageBreakBefore: boolean;
}

type PageBreakPayload = SetlistPageBreakPayload | LyricPageBreakPayload;

function writeJson(filePath: string, data: unknown): void {
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf-8');
}

export async function POST(request: Request) {
  let body: Partial<PageBreakPayload>;
  try {
    body = (await request.json()) as Partial<PageBreakPayload>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  if (typeof body.pageBreakBefore !== 'boolean') {
    return NextResponse.json(
      { error: 'pageBreakBefore must be a boolean.' },
      { status: 400 }
    );
  }

  if (body.target === 'setlist') {
    const { itemIndex, pageBreakBefore } = body;
    if (typeof itemIndex !== 'number' || !Number.isInteger(itemIndex) || itemIndex < 0) {
      return NextResponse.json(
        { error: 'itemIndex must be a non-negative integer.' },
        { status: 400 }
      );
    }

    const setlistPath = path.join(DATA_DIR, 'setlist.json');
    if (!fs.existsSync(setlistPath)) {
      return NextResponse.json({ error: 'setlist.json not found.' }, { status: 404 });
    }

    const setlist = JSON.parse(fs.readFileSync(setlistPath, 'utf-8')) as {
      items?: Array<Record<string, unknown>>;
    };

    if (!Array.isArray(setlist.items) || itemIndex >= setlist.items.length) {
      return NextResponse.json({ error: 'itemIndex out of range.' }, { status: 400 });
    }

    const item = setlist.items[itemIndex];
    if (!item || item.type === 'page-break') {
      return NextResponse.json(
        { error: 'Cannot set pageBreakBefore on this item.' },
        { status: 400 }
      );
    }

    if (pageBreakBefore) {
      item.pageBreakBefore = true;
    } else {
      delete item.pageBreakBefore;
    }

    writeJson(setlistPath, setlist);
    return NextResponse.json({ ok: true });
  }

  if (body.target === 'lyric') {
    const { songId, sectionIndex, pageBreakBefore } = body;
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
      return NextResponse.json({ error: 'sectionIndex out of range.' }, { status: 400 });
    }

    const section = lyrics.sections[sectionIndex];
    if (!section) {
      return NextResponse.json({ error: 'Section not found.' }, { status: 400 });
    }

    if (pageBreakBefore) {
      section.pageBreakBefore = true;
    } else {
      delete section.pageBreakBefore;
    }

    writeJson(lyricPath, lyrics);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json(
    { error: 'target must be "setlist" or "lyric".' },
    { status: 400 }
  );
}
