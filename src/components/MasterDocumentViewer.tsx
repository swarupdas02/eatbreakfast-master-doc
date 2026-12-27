'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type {
  ChordItem,
  DocumentMode,
  MasterDocument,
  ResolvedSong,
} from '@/lib/gig-data';
import LyricSheet, { type IndexedLyricSection } from './LyricSheet';
import SetListSheet from './SetListSheet';
import Toolbar from './Toolbar';

interface MasterDocumentViewerProps {
  initialDoc: MasterDocument;
}

interface StoredDraftSection {
  lines: string[];
  chords?: Record<string, ChordItem[]>;
  pageBreakBefore?: boolean;
}

interface StoredDraft {
  savedAt: string;
  dirtySongIds: string[];
  songPatches: Record<string, { sections: StoredDraftSection[] }>;
}

const DRAFT_STORAGE_KEY = 'eatbreakfast:master-doc:draft:v1';
const PIN_STORAGE_KEY = 'eatbreakfast:master-doc:pin:v1';

function formatTimeNow(): string {
  try {
    return new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function buildSubmitPayload(doc: MasterDocument, dirtySongIds: string[]) {
  const songs: Record<string, { sections: StoredDraftSection[] }> = {};
  for (const songId of dirtySongIds) {
    const song = doc.songsById[songId];
    if (!song) continue;
    songs[songId] = {
      sections: song.sections.map((section) => {
        const entry: StoredDraftSection = {
          lines: section.lines,
          pageBreakBefore: Boolean(section.pageBreakBefore),
        };
        if (section.chords && Object.keys(section.chords).length > 0) {
          entry.chords = section.chords;
        }
        return entry;
      }),
    };
  }

  return { songs };
}

function applyDraftToDoc(baseDoc: MasterDocument, draft: StoredDraft): MasterDocument {
  const nextSongs = baseDoc.songs.map((song) => {
    const patch = draft.songPatches?.[song.id];
    if (!patch || !Array.isArray(patch.sections)) return song;

    const nextSections = song.sections.map((section, idx) => {
      const secPatch = patch.sections[idx];
      if (!secPatch) return section;

      const updated = { ...section };
      if (Array.isArray(secPatch.lines)) {
        updated.lines = secPatch.lines;
      }
      if (secPatch.chords && Object.keys(secPatch.chords).length > 0) {
        updated.chords = secPatch.chords;
      } else {
        delete updated.chords;
      }
      if (typeof secPatch.pageBreakBefore === 'boolean') {
        if (secPatch.pageBreakBefore) {
          updated.pageBreakBefore = true;
        } else {
          delete updated.pageBreakBefore;
        }
      }
      return updated;
    });

    return { ...song, sections: nextSections };
  });

  const nextSongsById: Record<string, ResolvedSong> = {};
  for (const s of nextSongs) {
    nextSongsById[s.id] = s;
  }

  return {
    ...baseDoc,
    songs: nextSongs,
    songsById: nextSongsById,
  };
}

function buildManualLyricPagination(
  doc: MasterDocument
): Record<string, IndexedLyricSection[][]> {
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

  return lyricSlicesBySongId;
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

function measureLyricPagination(
  host: HTMLDivElement,
  doc: MasterDocument,
  mode: DocumentMode
): Record<string, IndexedLyricSection[][]> {
  host.innerHTML = '';
  const band = doc.gig.band || 'EATBREAKFAST';

  const makeProbeSheet = () => {
    const sheet = el('div', 'sheet lyric-sheet');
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
    return { body };
  };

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
      const { body } = makeProbeSheet();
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
  return lyricSlicesBySongId;
}

export default function MasterDocumentViewer({
  initialDoc,
}: MasterDocumentViewerProps) {
  const [doc, setDoc] = useState<MasterDocument>(initialDoc);
  const [mode, setMode] = useState<DocumentMode>('lyrics');

  const [dirtySongIds, setDirtySongIds] = useState<string[]>([]);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [hasPendingSubmit, setHasPendingSubmit] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusTone, setStatusTone] = useState<'neutral' | 'ok' | 'error'>('neutral');

  const [showPinModal, setShowPinModal] = useState(false);
  const [pinDraft, setPinDraft] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const [lyricSlicesBySongId, setLyricSlicesBySongId] = useState<
    Record<string, IndexedLyricSection[][]>
  >(() => buildManualLyricPagination(initialDoc));
  const measureHostRef = useRef<HTMLDivElement | null>(null);
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showStatus(
    message: string,
    tone: 'neutral' | 'ok' | 'error' = 'neutral',
    autoClearMs?: number
  ) {
    if (statusTimerRef.current) {
      clearTimeout(statusTimerRef.current);
      statusTimerRef.current = null;
    }
    setStatusMessage(message);
    setStatusTone(tone);
    if (autoClearMs) {
      statusTimerRef.current = setTimeout(() => {
        setStatusMessage(null);
      }, autoClearMs);
    }
  }

  // Restore saved browser draft (if any) on mount
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw) as StoredDraft;
      const hasContent =
        Array.isArray(draft.dirtySongIds) && draft.dirtySongIds.length > 0;
      if (!hasContent) return;

      setDoc(applyDraftToDoc(initialDoc, draft));
      setDirtySongIds(draft.dirtySongIds);
      setHasPendingSubmit(true);
      setHasUnsavedChanges(false);
      setDraftRestored(true);
      showStatus(
        draft.savedAt ? `Draft restored · ${draft.savedAt}` : 'Draft restored',
        'neutral'
      );
    } catch {
      // Ignore corrupt draft data
    }

    return () => {
      if (statusTimerRef.current) {
        clearTimeout(statusTimerRef.current);
      }
    };
  }, [initialDoc]);

  // Warn before closing tab only if there are edits since last Save / Submit
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  useLayoutEffect(() => {
    const host = measureHostRef.current;
    if (!host) return;
    setLyricSlicesBySongId(measureLyricPagination(host, doc, mode));
  }, [doc, mode]);

  function markEdited(nextSongId: string) {
    setDirtySongIds((prev) =>
      prev.includes(nextSongId) ? prev : [...prev, nextSongId]
    );
    setHasUnsavedChanges(true);
    setHasPendingSubmit(true);
    showStatus('Unsaved changes', 'neutral');
  }

  function handleToggleLyricPageBreak(
    songId: string,
    sectionIndex: number,
    nextValue: boolean
  ) {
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
    markEdited(songId);
  }

  function handleUpdateSection(
    songId: string,
    sectionIndex: number,
    lines: string[],
    chords: Record<string, ChordItem[]>
  ) {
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
    markEdited(songId);
  }

  function persistDraftToBrowser() {
    const { songs } = buildSubmitPayload(doc, dirtySongIds);
    const savedAt = formatTimeNow();
    const draft: StoredDraft = {
      savedAt,
      dirtySongIds,
      songPatches: songs,
    };
    window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    return savedAt;
  }

  async function handleSave() {
    setIsSaving(true);
    try {
      const savedAt = persistDraftToBrowser();
      let statusText = savedAt ? `Draft saved · ${savedAt}` : 'Draft saved';

      try {
        const { songs } = buildSubmitPayload(doc, dirtySongIds);
        const res = await fetch('/api/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            localOnly: true,
            songs,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { persisted?: string };
          if (data.persisted === 'disk') {
            window.localStorage.removeItem(DRAFT_STORAGE_KEY);
            setDraftRestored(false);
            statusText = savedAt ? `Saved to disk · ${savedAt}` : 'Saved to disk';
          }
        }
      } catch {
        // Browser draft is already safely saved
      }

      setHasUnsavedChanges(false);
      showStatus(statusText, 'ok');
    } catch {
      showStatus('Could not save draft in browser', 'error');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSubmit(overridePin?: string) {
    if (!hasPendingSubmit && !overridePin) return;

    const storedPin =
      overridePin ??
      (() => {
        try {
          return window.localStorage.getItem(PIN_STORAGE_KEY) || undefined;
        } catch {
          return undefined;
        }
      })();

    setIsSubmitting(true);
    setPinError(null);
    showStatus('Submitting…', 'neutral');

    try {
      try {
        persistDraftToBrowser();
      } catch {
        // ignore storage errors
      }

      const { songs } = buildSubmitPayload(doc, dirtySongIds);

      const res = await fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pin: storedPin,
          songs,
        }),
      });

      if (res.status === 404 || res.status === 405) {
        setHasUnsavedChanges(false);
        showStatus('Saved locally — open Vercel site to submit', 'neutral');
        return;
      }

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        requiresPin?: boolean;
      };

      if (res.status === 401 && data.requiresPin) {
        if (overridePin) {
          setPinError('Incorrect passcode. Please try again.');
        } else {
          setPinError(null);
        }
        setShowPinModal(true);
        setStatusMessage(null);
        return;
      }

      if (!res.ok || !data.ok) {
        throw new Error(data.error || `Submit failed (${res.status})`);
      }

      if (overridePin) {
        try {
          window.localStorage.setItem(PIN_STORAGE_KEY, overridePin);
        } catch {
          // ignore storage errors
        }
      }

      try {
        window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }

      setShowPinModal(false);
      setPinDraft('');
      setPinError(null);
      setDirtySongIds([]);
      setHasUnsavedChanges(false);
      setHasPendingSubmit(false);
      setDraftRestored(false);
      showStatus('Submitted ✓', 'ok', 4500);
    } catch (err) {
      showStatus(
        err instanceof Error ? err.message : 'Submit failed — draft kept safe',
        'error'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleDiscardDraft() {
    try {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    setDoc(initialDoc);
    setDirtySongIds([]);
    setHasUnsavedChanges(false);
    setHasPendingSubmit(false);
    setDraftRestored(false);
    showStatus('Draft discarded', 'neutral', 2500);
  }

  const { totalPages, pageNumberBySongId, songStartPage } = useMemo(() => {
    let cursor = 1; // Set List is always Page 1
    const byId: Record<string, number> = {};
    const startMap: Record<string, number> = {};

    for (const song of doc.songs) {
      const slices = lyricSlicesBySongId[song.id] ?? [[]];
      startMap[song.id] = cursor + 1;
      byId[song.id] = cursor + 1;
      cursor += slices.length;
    }

    return {
      totalPages: cursor,
      pageNumberBySongId: byId,
      songStartPage: startMap,
    };
  }, [doc.songs, lyricSlicesBySongId]);

  const band = doc.gig.band || 'EATBREAKFAST';

  return (
    <>
      <Toolbar
        band={band}
        date={doc.gig.date}
        pageCount={totalPages}
        mode={mode}
        hasUnsavedChanges={hasUnsavedChanges}
        hasPendingSubmit={hasPendingSubmit}
        isSaving={isSaving}
        isSubmitting={isSubmitting}
        draftRestored={draftRestored}
        statusMessage={statusMessage}
        statusTone={statusTone}
        onModeChange={setMode}
        onSave={handleSave}
        onSubmit={() => handleSubmit()}
        onDiscardDraft={handleDiscardDraft}
      />

      <div className="pages-viewport">
        <main>
          <SetListSheet
            gig={doc.gig}
            items={doc.setlist.items}
            songsById={doc.songsById}
            totalPages={totalPages}
            pageNumberBySongId={pageNumberBySongId}
          />

          {doc.songs.map((song) => {
            const slices = lyricSlicesBySongId[song.id] ?? [[]];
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
                busyKey={null}
                onTogglePageBreak={handleToggleLyricPageBreak}
                onUpdateSection={handleUpdateSection}
              />
            ));
          })}
        </main>
      </div>

      {showPinModal ? (
        <div
          className="pin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pin-modal-title"
        >
          <form
            className="pin-modal"
            onSubmit={(e) => {
              e.preventDefault();
              handleSubmit(pinDraft.trim());
            }}
          >
            <h3 id="pin-modal-title" className="pin-modal-title">
              Band Passcode
            </h3>
            <p className="pin-modal-desc">
              Enter the passcode once to submit your changes.
            </p>
            <input
              type="password"
              className="pin-modal-input"
              value={pinDraft}
              onChange={(e) => setPinDraft(e.target.value)}
              placeholder="Passcode"
              autoFocus
            />
            {pinError ? <p className="pin-modal-error">{pinError}</p> : null}
            <div className="pin-modal-actions">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setShowPinModal(false);
                  setPinError(null);
                  showStatus('Draft saved — submit cancelled', 'neutral');
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!pinDraft.trim() || isSubmitting}
              >
                {isSubmitting ? 'Submitting…' : 'Submit'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Offscreen A4 container for exact pixel overflow measurement */}
      <div
        className="a4-measure-host"
        ref={measureHostRef}
        aria-hidden="true"
      />
    </>
  );
}
