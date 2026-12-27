'use client';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type {
  ChordItem,
  DocumentMode,
  MasterDocument,
  ResolvedSong,
  SetlistActItem,
  SetlistBreakItem,
  SetlistItem,
} from '@/lib/gig-data';
import LyricSheet, { type IndexedLyricSection } from './LyricSheet';
import SetListSheet, { type IndexedSetlistItem } from './SetListSheet';
import Toolbar from './Toolbar';

interface MasterDocumentViewerProps {
  initialDoc: MasterDocument;
}

interface PaginationState {
  setlistSlices: IndexedSetlistItem[][];
  lyricSlicesBySongId: Record<string, IndexedLyricSection[][]>;
}

function isRenderableSetlistItem(
  item: SetlistItem
): item is SetlistActItem | SetlistBreakItem {
  return item.type === 'act' || item.type === 'break';
}

function buildManualPagination(doc: MasterDocument): PaginationState {
  const setlistSlices: IndexedSetlistItem[][] = [];
  let current: IndexedSetlistItem[] = [];

  doc.setlist.items.forEach((item, itemIndex) => {
    if (item.type === 'page-break') {
      if (current.length > 0) {
        setlistSlices.push(current);
        current = [];
      }
      return;
    }

    if (item.pageBreakBefore && current.length > 0) {
      setlistSlices.push(current);
      current = [];
    }

    current.push({ itemIndex, item });
  });

  if (current.length > 0 || setlistSlices.length === 0) {
    setlistSlices.push(current);
  }

  const lyricSlicesBySongId: Record<string, IndexedLyricSection[][]> = {};
  for (const song of doc.songs) {
    if (!song.ready) {
      lyricSlicesBySongId[song.id] = [[]];
      continue;
    }

    const slices: IndexedLyricSection[][] = [];
    let currentSections: IndexedLyricSection[] = [];

    song.sections.forEach((section, sectionIndex) => {
      if (section.pageBreakBefore && currentSections.length > 0) {
        slices.push(currentSections);
        currentSections = [];
      }
      currentSections.push({ sectionIndex, section });
    });

    if (currentSections.length > 0 || slices.length === 0) {
      slices.push(currentSections);
    }

    lyricSlicesBySongId[song.id] = slices;
  }

  return { setlistSlices, lyricSlicesBySongId };
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function buildProbeSetlistHeader(
  doc: MasterDocument,
  isFirst: boolean
): HTMLElement[] {
  const band = doc.gig.band || 'EATBREAKFAST';
  const title = doc.gig.title || 'Gig Master Document';
  const subtitle = doc.gig.subtitle ? `${title} — ${doc.gig.subtitle}` : title;

  if (!isFirst) {
    const folio = el('div', 'sheet-folio');
    folio.appendChild(el('span', undefined, `${band} · Set List (Cont'd · 2/2)`));
    folio.appendChild(el('span', 'back-link', '↑ Top'));
    const heading = el('h2', 'cont-heading', 'Set List ');
    heading.appendChild(el('span', 'cont-heading-note', '(Continued)'));
    return [folio, heading];
  }

  const masthead = el('header', 'masthead');
  masthead.appendChild(el('h1', 'band-name', band));

  const dateline = el('div', 'dateline-bar');
  dateline.appendChild(el('div', 'dateline-left', subtitle));

  const center = el('div', 'dateline-center', doc.gig.date || 'Special Edition');
  if (doc.gig.venue) {
    center.appendChild(el('span', 'dateline-venue', `· ${doc.gig.venue}`));
  }
  dateline.appendChild(center);

  const statsParts = [
    `${doc.actCount} ${doc.actCount === 1 ? 'Section' : 'Sections'}`,
    `${doc.songs.length} ${doc.songs.length === 1 ? 'Song' : 'Songs'}`,
    doc.breakCount
      ? `${doc.breakCount} ${doc.breakCount === 1 ? 'Break' : 'Breaks'}`
      : '',
    `${doc.readyCount}/${doc.songs.length} Ready`,
  ].filter(Boolean);
  dateline.appendChild(el('div', 'dateline-right', statsParts.join(' · ')));

  masthead.appendChild(dateline);
  const nodes: HTMLElement[] = [masthead];
  if (doc.gig.notes) {
    nodes.push(el('div', 'gig-notes', doc.gig.notes));
  }
  return nodes;
}

function buildProbeSetlistItem(
  entry: IndexedSetlistItem,
  songsById: Record<string, ResolvedSong>
): HTMLElement {
  if (entry.item.type === 'break') {
    const banner = el('div', 'break-banner');
    banner.appendChild(el('span', undefined, `— ${entry.item.label || 'Break'} —`));
    return banner;
  }

  const block = el('div', 'act-block');
  const header = el('div', 'act-header');
  header.appendChild(el('h2', 'act-title', entry.item.name || 'Act'));

  const actSongs = Array.isArray(entry.item.songs) ? entry.item.songs : [];
  const headerRight = el('div', 'act-header-right');
  headerRight.appendChild(
    el('span', 'act-count', actSongs.length === 1 ? '1 song' : `${actSongs.length} songs`)
  );
  if (entry.itemIndex > 0) {
    headerRight.appendChild(el('button', 'page-break-btn', '↳ Next Page'));
  }
  header.appendChild(headerRight);
  block.appendChild(header);

  const list = el('ol', 'song-list');
  for (const songRef of actSongs) {
    const resolved = songsById[songRef.id];
    if (!resolved) continue;

    const li = el('li');
    const row = el('a', 'song-row');
    row.appendChild(el('span', 'song-num', resolved.num));

    const info = el('span', 'song-info');
    info.appendChild(el('span', 'song-name', resolved.title));
    const tagParts = [
      resolved.key ? `Key: ${resolved.key}` : '',
      resolved.bpm ? `${resolved.bpm} BPM` : '',
      resolved.tuning ? resolved.tuning : '',
    ].filter(Boolean);
    if (tagParts.length) {
      info.appendChild(el('span', 'song-tags', tagParts.join(' · ')));
    }
    row.appendChild(info);

    const right = el('span', 'song-right');
    right.appendChild(el('span', 'song-page-num', 'p. 99'));
    right.appendChild(
      el(
        'span',
        `song-status${resolved.ready ? ' ready' : ''}`,
        resolved.ready ? 'Ready' : 'Pending'
      )
    );
    row.appendChild(right);
    li.appendChild(row);
    list.appendChild(li);
  }

  block.appendChild(list);
  return block;
}

function buildProbeLyricHeader(
  band: string,
  song: ResolvedSong,
  isFirst: boolean,
  mode: DocumentMode
): HTMLElement[] {
  const folio = el('div', 'sheet-folio');
  folio.appendChild(
    el(
      'span',
      undefined,
      `${band} · ${song.actName} · Song ${song.num}${mode === 'chords' ? ' · Chords' : ''}${!isFirst ? " · Cont'd (2/2)" : ''}`
    )
  );
  folio.appendChild(el('span', 'back-link', '↑ Set List'));

  if (!isFirst) {
    const heading = el('h2', 'cont-heading', `${song.title} `);
    heading.appendChild(el('span', 'cont-heading-note', '(Continued)'));
    return [folio, heading];
  }

  const header = el('header', 'lyric-header');
  header.appendChild(el('h2', 'lyric-title', song.title));
  const metaPills = [
    song.key ? `Key: ${song.key}` : '',
    song.bpm ? `${song.bpm} BPM` : '',
    song.tuning ? `Tuning: ${song.tuning}` : '',
  ].filter(Boolean);
  if (metaPills.length) {
    const meta = el('div', 'lyric-meta');
    for (const pill of metaPills) {
      meta.appendChild(el('span', 'meta-pill', pill));
    }
    header.appendChild(meta);
  }

  const nodes: HTMLElement[] = [folio, header];
  if (song.notes) {
    nodes.push(el('div', 'stage-note', song.notes));
  }
  return nodes;
}

function buildProbeStanza(
  entry: IndexedLyricSection,
  mode: DocumentMode
): HTMLElement {
  const stanza = el('div', 'stanza');
  const header = el(
    'div',
    `stanza-header${entry.section.label ? '' : ' no-label'}`
  );
  if (entry.section.label) {
    header.appendChild(el('div', 'section-label', entry.section.label));
  }
  if (entry.sectionIndex > 0) {
    header.appendChild(el('button', 'page-break-btn', '↳ Next Page'));
  }
  stanza.appendChild(header);

  const linesList = el('div', 'lyric-lines-list');
  const lines = Array.isArray(entry.section.lines) ? entry.section.lines : [];
  for (const line of lines) {
    const isBlank = line.trim() === '';
    const row = el('div', `lyric-line-row${isBlank ? ' is-blank' : ''}`);
    if (mode === 'chords') {
      row.appendChild(el('div', 'chord-lane'));
    }
    row.appendChild(
      el(
        'div',
        `lyric-line-text${isBlank ? ' lyric-line-blank' : ''}`,
        isBlank ? '\u00A0' : line
      )
    );
    linesList.appendChild(row);
  }
  stanza.appendChild(linesList);

  if (entry.section.note) {
    stanza.appendChild(el('div', 'section-note', entry.section.note));
  }
  return stanza;
}

function measurePagination(
  host: HTMLDivElement,
  doc: MasterDocument,
  mode: DocumentMode
): PaginationState {
  host.innerHTML = '';
  const band = doc.gig.band || 'EATBREAKFAST';

  const makeProbeSheet = (extraClass?: string) => {
    const sheet = el('div', extraClass ? `sheet ${extraClass}` : 'sheet');
    const body = el('div', 'sheet-body');
    const footer = el('footer', 'sheet-footer');
    footer.appendChild(
      el('span', undefined, `${band}${doc.gig.date ? ` · ${doc.gig.date}` : ''}`)
    );
    footer.appendChild(el('span', undefined, 'Page 99 of 99'));
    sheet.appendChild(body);
    sheet.appendChild(footer);
    host.innerHTML = '';
    host.appendChild(sheet);
    return { sheet, body };
  };

  // --- 1. Paginate Set List ---
  const setlistSlices: IndexedSetlistItem[][] = [];
  let pendingManualBreak = false;
  let currentSetlistSlice: IndexedSetlistItem[] = [];

  const fitsSetlistSlice = (
    slice: IndexedSetlistItem[],
    isFirst: boolean
  ): boolean => {
    const { body } = makeProbeSheet();
    for (const node of buildProbeSetlistHeader(doc, isFirst)) {
      body.appendChild(node);
    }
    const grid = el('div', 'setlist-grid');
    for (const entry of slice) {
      grid.appendChild(buildProbeSetlistItem(entry, doc.songsById));
    }
    body.appendChild(grid);
    return body.scrollHeight <= body.clientHeight + 2;
  };

  doc.setlist.items.forEach((rawItem, itemIndex) => {
    if (rawItem.type === 'page-break') {
      pendingManualBreak = true;
      return;
    }

    if (!isRenderableSetlistItem(rawItem)) return;

    const entry: IndexedSetlistItem = { itemIndex, item: rawItem };
    const forceBreak = pendingManualBreak || Boolean(rawItem.pageBreakBefore);
    pendingManualBreak = false;

    if (forceBreak && currentSetlistSlice.length > 0) {
      setlistSlices.push(currentSetlistSlice);
      currentSetlistSlice = [entry];
      return;
    }

    const candidate = [...currentSetlistSlice, entry];
    const isFirstPage = setlistSlices.length === 0;
    if (currentSetlistSlice.length > 0 && !fitsSetlistSlice(candidate, isFirstPage)) {
      setlistSlices.push(currentSetlistSlice);
      currentSetlistSlice = [entry];
      return;
    }

    currentSetlistSlice = candidate;
  });

  if (currentSetlistSlice.length > 0 || setlistSlices.length === 0) {
    setlistSlices.push(currentSetlistSlice);
  }

  // --- 2. Paginate Each Song's Lyric / Chord Sheet ---
  const lyricSlicesBySongId: Record<string, IndexedLyricSection[][]> = {};

  for (const song of doc.songs) {
    if (!song.ready) {
      lyricSlicesBySongId[song.id] = [[]];
      continue;
    }

    const fitsLyricSlice = (
      slice: IndexedLyricSection[],
      isFirst: boolean
    ): boolean => {
      const { body } = makeProbeSheet('lyric-sheet');
      const headerNodes = buildProbeLyricHeader(band, song, isFirst, mode);
      for (const node of headerNodes) {
        body.appendChild(node);
      }
      const lyricBody = el(
        'div',
        [
          'lyric-body',
          song.columns === 2 ? 'two-col' : '',
          mode === 'chords' ? 'chords-mode' : '',
        ]
          .filter(Boolean)
          .join(' ')
      );
      body.appendChild(lyricBody);

      if (song.columns === 2) {
        const availableHeight = lyricBody.clientHeight;
        lyricBody.style.height = `${availableHeight}px`;
      }

      for (const entry of slice) {
        lyricBody.appendChild(buildProbeStanza(entry, mode));
      }

      if (song.columns === 2) {
        return (
          lyricBody.scrollWidth <= lyricBody.clientWidth + 2 &&
          body.scrollHeight <= body.clientHeight + 2
        );
      }

      return body.scrollHeight <= body.clientHeight + 2;
    };

    const slices: IndexedLyricSection[][] = [];
    let currentSections: IndexedLyricSection[] = [];

    song.sections.forEach((section, sectionIndex) => {
      const entry: IndexedLyricSection = { sectionIndex, section };

      if (section.pageBreakBefore && currentSections.length > 0) {
        slices.push(currentSections);
        currentSections = [entry];
        return;
      }

      const candidate = [...currentSections, entry];
      const isFirstPage = slices.length === 0;
      if (currentSections.length > 0 && !fitsLyricSlice(candidate, isFirstPage)) {
        slices.push(currentSections);
        currentSections = [entry];
        return;
      }

      currentSections = candidate;
    });

    if (currentSections.length > 0 || slices.length === 0) {
      slices.push(currentSections);
    }

    lyricSlicesBySongId[song.id] = slices;
  }

  host.innerHTML = '';
  return { setlistSlices, lyricSlicesBySongId };
}

export default function MasterDocumentViewer({
  initialDoc,
}: MasterDocumentViewerProps) {
  const [doc, setDoc] = useState<MasterDocument>(initialDoc);
  const [mode, setMode] = useState<DocumentMode>('lyrics');
  const [lyricRem, setLyricRem] = useState(1.12);
  const [isDark, setIsDark] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [pagination, setPagination] = useState<PaginationState>(() =>
    buildManualPagination(initialDoc)
  );
  const measureHostRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const host = measureHostRef.current;
    if (!host) return;
    setPagination(measurePagination(host, doc, mode));
  }, [doc, lyricRem, mode]);

  function handleAdjustFont(delta: number) {
    const next = Math.max(0.8, Math.min(1.8, +(lyricRem + delta).toFixed(2)));
    setLyricRem(next);
    document.documentElement.style.setProperty('--lyric-size', `${next}rem`);
  }

  function handleToggleTheme() {
    const dark = document.body.classList.toggle('stage-dark');
    setIsDark(dark);
  }

  async function handleToggleSetlistPageBreak(
    itemIndex: number,
    nextValue: boolean
  ) {
    const key = `setlist:${itemIndex}`;
    setBusyKey(key);
    const prevDoc = doc;

    const updatedItems = doc.setlist.items.map((item, idx) => {
      if (idx !== itemIndex || item.type === 'page-break') return item;
      if (nextValue) {
        return { ...item, pageBreakBefore: true };
      }
      const { pageBreakBefore: _removed, ...rest } = item;
      return rest;
    });

    setDoc({ ...doc, setlist: { items: updatedItems } });

    try {
      const res = await fetch('/api/page-break', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target: 'setlist',
          itemIndex,
          pageBreakBefore: nextValue,
        }),
      });
      if (!res.ok) {
        if (res.status === 404 || res.status === 405) {
          return;
        }
        throw new Error(`HTTP ${res.status}`);
      }
    } catch (err) {
      console.error('Failed to persist set list page break:', err);
      setDoc(prevDoc);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleLyricPageBreak(
    songId: string,
    sectionIndex: number,
    nextValue: boolean
  ) {
    const key = `lyric:${songId}:${sectionIndex}`;
    setBusyKey(key);
    const prevDoc = doc;

    const updatedSongs = doc.songs.map((song) => {
      if (song.id !== songId) return song;
      const updatedSections = song.sections.map((section, idx) => {
        if (idx !== sectionIndex) return section;
        if (nextValue) {
          return { ...section, pageBreakBefore: true };
        }
        const { pageBreakBefore: _removed, ...rest } = section;
        return rest;
      });
      return { ...song, sections: updatedSections };
    });

    const updatedSongsById: Record<string, ResolvedSong> = {};
    for (const s of updatedSongs) {
      updatedSongsById[s.id] = s;
    }

    setDoc({ ...doc, songs: updatedSongs, songsById: updatedSongsById });

    try {
      const res = await fetch('/api/page-break', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target: 'lyric',
          songId,
          sectionIndex,
          pageBreakBefore: nextValue,
        }),
      });
      if (!res.ok) {
        if (res.status === 404 || res.status === 405) {
          return;
        }
        throw new Error(`HTTP ${res.status}`);
      }
    } catch (err) {
      console.error('Failed to persist lyric page break:', err);
      setDoc(prevDoc);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleUpdateSection(
    songId: string,
    sectionIndex: number,
    lines: string[],
    chords: Record<string, ChordItem[]>
  ) {
    const prevDoc = doc;

    const updatedSongs = doc.songs.map((song) => {
      if (song.id !== songId) return song;
      const updatedSections = song.sections.map((section, idx) => {
        if (idx !== sectionIndex) return section;
        if (Object.keys(chords).length > 0) {
          return { ...section, lines, chords };
        }
        const { chords: _removed, ...rest } = section;
        return { ...rest, lines };
      });
      return { ...song, sections: updatedSections };
    });

    const updatedSongsById: Record<string, ResolvedSong> = {};
    for (const s of updatedSongs) {
      updatedSongsById[s.id] = s;
    }

    setDoc({ ...doc, songs: updatedSongs, songsById: updatedSongsById });

    try {
      const res = await fetch('/api/lyrics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          songId,
          sectionIndex,
          lines,
          chords,
        }),
      });
      if (!res.ok) {
        if (res.status === 404 || res.status === 405) {
          return;
        }
        throw new Error(`HTTP ${res.status}`);
      }
    } catch (err) {
      console.error('Failed to persist section chords/lines:', err);
      setDoc(prevDoc);
    }
  }

  const { totalPages, pageNumberBySongId, songStartPage } = useMemo(() => {
    let cursor = pagination.setlistSlices.length;
    const byId: Record<string, number> = {};
    const startMap: Record<string, number> = {};

    for (const song of doc.songs) {
      const slices = pagination.lyricSlicesBySongId[song.id] ?? [[]];
      startMap[song.id] = cursor + 1;
      byId[song.id] = cursor + 1;
      cursor += slices.length;
    }

    return {
      totalPages: cursor,
      pageNumberBySongId: byId,
      songStartPage: startMap,
    };
  }, [doc.songs, pagination]);

  const band = doc.gig.band || 'EATBREAKFAST';

  return (
    <>
      <Toolbar
        band={band}
        date={doc.gig.date}
        pageCount={totalPages}
        mode={mode}
        isDark={isDark}
        onModeChange={setMode}
        onAdjustFont={handleAdjustFont}
        onToggleTheme={handleToggleTheme}
      />

      <div className="pages-viewport">
        <main>
          {pagination.setlistSlices.map((slice, idx) => (
            <SetListSheet
              key={`setlist-page-${idx}`}
              gig={doc.gig}
              items={slice}
              totalSongs={doc.songs.length}
              actCount={doc.actCount}
              breakCount={doc.breakCount}
              readyCount={doc.readyCount}
              songsById={doc.songsById}
              pageIndex={idx}
              totalSetlistPages={pagination.setlistSlices.length}
              globalPageNum={idx + 1}
              totalPages={totalPages}
              pageNumberBySongId={pageNumberBySongId}
              busyKey={busyKey}
              onTogglePageBreak={handleToggleSetlistPageBreak}
            />
          ))}

          {doc.songs.map((song) => {
            const slices = pagination.lyricSlicesBySongId[song.id] ?? [[]];
            const firstPageNum = songStartPage[song.id] ?? 1;

            return slices.map((sections, songPageIndex) => (
              <LyricSheet
                key={`song-${song.id}-page-${songPageIndex}`}
                band={band}
                date={doc.gig.date}
                song={song}
                sections={sections}
                songPageIndex={songPageIndex}
                totalSongPages={slices.length}
                globalPageNum={firstPageNum + songPageIndex}
                totalPages={totalPages}
                mode={mode}
                busyKey={busyKey}
                onTogglePageBreak={handleToggleLyricPageBreak}
                onUpdateSection={handleUpdateSection}
              />
            ));
          })}
        </main>
      </div>

      {/* Offscreen A4 container for exact pixel overflow measurement */}
      <div
        className="a4-measure-host"
        ref={measureHostRef}
        aria-hidden="true"
      />
    </>
  );
}
