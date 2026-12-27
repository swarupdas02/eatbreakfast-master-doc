'use client';

import { useEffect, useRef, useState } from 'react';
import type {
  BandMember,
  ChordItem,
  DocumentMode,
  LyricSection,
  ResolvedSong,
  StickyNoteItem,
} from '@/lib/gig-data';
import PageNotesLayer from './PageNotesLayer';

export interface IndexedLyricSection {
  sectionIndex: number;
  section: LyricSection;
}

interface LyricSheetProps {
  band: string;
  date?: string;
  song: ResolvedSong;
  sections: IndexedLyricSection[];
  songPageIndex: number;
  totalSongPages: number;
  globalPageNum: number;
  totalPages: number;
  mode: DocumentMode;
  member: BandMember | null;
  pageNotes: StickyNoteItem[];
  autoFocusNoteId: string | null;
  onFocusHandled: () => void;
  onUpdateSection: (
    songId: string,
    sectionIndex: number,
    lines: string[],
    chords: Record<string, ChordItem[]>
  ) => void;
  onUpdateSongMeta: (songId: string, patch: { key?: string; bpm?: string }) => void;
  onAddNote: (memberId: string, songId: string, pageIndex: number) => void;
  onUpdateNote: (
    memberId: string,
    songId: string,
    noteId: string,
    patch: Partial<Pick<StickyNoteItem, 'x' | 'y' | 'text'>>
  ) => void;
  onDeleteNote: (memberId: string, songId: string, noteId: string) => void;
}

interface ChordBoxProps {
  chord: ChordItem;
  autoFocus: boolean;
  onFocusHandled: () => void;
  onCommitText: (text: string) => void;
  onCommitPos: (pos: number) => void;
  onDelete: () => void;
}

function ChordBox({
  chord,
  autoFocus,
  onFocusHandled,
  onCommitText,
  onCommitPos,
  onDelete,
}: ChordBoxProps) {
  const [draft, setDraft] = useState(chord.text);
  const [isEditing, setIsEditing] = useState(autoFocus || chord.text === '');
  const [dragPos, setDragPos] = useState<number | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startPos: number;
    emPx: number;
    maxEm: number;
    moved: boolean;
    lastPos: number;
  } | null>(null);

  useEffect(() => {
    setDraft(chord.text);
  }, [chord.text]);

  useEffect(() => {
    if (autoFocus) {
      setIsEditing(true);
      onFocusHandled();
    }
  }, [autoFocus, onFocusHandled]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (isEditing) return;

    const boxEl = boxRef.current;
    const laneEl = boxEl?.parentElement;
    if (!boxEl || !laneEl) return;

    const fontSize = parseFloat(getComputedStyle(laneEl).fontSize) || 16;
    const laneWidth = laneEl.clientWidth;
    const boxWidth = boxEl.offsetWidth || 32;
    const maxEm = Math.max(0, (laneWidth - boxWidth) / fontSize);

    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startPos: chord.pos,
      emPx: fontSize,
      maxEm,
      moved: false,
      lastPos: chord.pos,
    };

    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== e.pointerId) return;

    const dx = e.clientX - state.startX;
    if (!state.moved && Math.abs(dx) > 3) {
      state.moved = true;
    }

    if (state.moved) {
      const rawPos = state.startPos + dx / state.emPx;
      const clamped = Math.max(0, Math.min(state.maxEm, rawPos));
      const rounded = Math.round(clamped * 100) / 100;
      state.lastPos = rounded;
      setDragPos(rounded);
    }
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== e.pointerId) return;

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if capture was already released
    }

    dragStateRef.current = null;

    if (state.moved) {
      setDragPos(null);
      if (state.lastPos !== chord.pos) {
        onCommitPos(state.lastPos);
      }
    } else {
      setIsEditing(true);
    }
  }

  function commitValue() {
    setIsEditing(false);
    const trimmed = draft.trim();
    if (!trimmed) {
      onDelete();
      return;
    }
    if (trimmed !== chord.text) {
      onCommitText(trimmed);
    }
  }

  const displayPos = dragPos ?? chord.pos;
  const inputWidthCh = Math.max(2.6, draft.length + 1.2);

  return (
    <div
      ref={boxRef}
      className={`chord-box${dragPos !== null ? ' dragging' : ''}${
        isEditing ? ' editing' : ''
      }`}
      style={{ left: `${displayPos}em` }}
      title={
        isEditing
          ? 'Enter to save · Clear text to delete'
          : 'Drag to move · Click to edit'
      }
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {isEditing ? (
        <input
          ref={inputRef}
          type="text"
          className="chord-input"
          style={{ width: `${inputWidthCh}ch` }}
          value={draft}
          placeholder="C"
          aria-label="Chord"
          onPointerDown={(e) => e.stopPropagation()}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitValue}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'Escape') {
              e.preventDefault();
              e.currentTarget.blur();
            } else if (
              (e.key === 'Backspace' || e.key === 'Delete') &&
              draft === ''
            ) {
              e.preventDefault();
              onDelete();
            }
          }}
        />
      ) : (
        <span className="chord-label">{chord.text}</span>
      )}
    </div>
  );
}

interface SongSpecsEditorProps {
  songKey: string;
  bpm: string;
  editable: boolean;
  onCommit: (patch: { key?: string; bpm?: string }) => void;
}

function SongSpecsEditor({
  songKey,
  bpm,
  editable,
  onCommit,
}: SongSpecsEditorProps) {
  const [keyDraft, setKeyDraft] = useState(songKey);
  const [bpmDraft, setBpmDraft] = useState(bpm);

  useEffect(() => {
    setKeyDraft(songKey);
  }, [songKey]);

  useEffect(() => {
    setBpmDraft(bpm);
  }, [bpm]);

  if (!editable) {
    if (!songKey && !bpm) return null;
    return (
      <div className="song-specs">
        {songKey ? (
          <div className="song-spec-row">
            <span className="song-spec-label">Key</span>
            <span className="song-spec-value">{songKey}</span>
          </div>
        ) : null}
        {bpm ? (
          <div className="song-spec-row">
            <span className="song-spec-label">BPM</span>
            <span className="song-spec-value">{bpm}</span>
          </div>
        ) : null}
      </div>
    );
  }

  function commitKey() {
    const trimmed = keyDraft.trim();
    if (trimmed !== songKey) {
      onCommit({ key: trimmed });
    }
  }

  function commitBpm() {
    const trimmed = bpmDraft.trim();
    if (trimmed !== bpm) {
      onCommit({ bpm: trimmed });
    }
  }

  return (
    <div className="song-specs">
      <div className={`song-spec-row${keyDraft.trim() ? '' : ' is-empty'}`}>
        <label className="song-spec-label">
          Key
          <input
            type="text"
            className="song-spec-input"
            value={keyDraft}
            placeholder="—"
            aria-label="Song key"
            onChange={(e) => setKeyDraft(e.target.value)}
            onBlur={commitKey}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
          />
        </label>
      </div>
      <div className={`song-spec-row${bpmDraft.trim() ? '' : ' is-empty'}`}>
        <label className="song-spec-label">
          BPM
          <input
            type="text"
            className="song-spec-input"
            value={bpmDraft}
            placeholder="—"
            aria-label="Song BPM"
            onChange={(e) => setBpmDraft(e.target.value)}
            onBlur={commitBpm}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
          />
        </label>
      </div>
    </div>
  );
}

function shiftChordsForInsert(
  chords: Record<string, ChordItem[]> | undefined,
  insertAt: number
): Record<string, ChordItem[]> {
  const next: Record<string, ChordItem[]> = {};
  if (!chords) return next;

  for (const [key, list] of Object.entries(chords)) {
    const idx = Number.parseInt(key, 10);
    if (!Number.isInteger(idx) || !Array.isArray(list) || list.length === 0) {
      continue;
    }
    const targetIdx = idx >= insertAt ? idx + 1 : idx;
    next[String(targetIdx)] = list;
  }

  return next;
}

function shiftChordsForDelete(
  chords: Record<string, ChordItem[]> | undefined,
  deleteAt: number
): Record<string, ChordItem[]> {
  const next: Record<string, ChordItem[]> = {};
  if (!chords) return next;

  for (const [key, list] of Object.entries(chords)) {
    const idx = Number.parseInt(key, 10);
    if (!Number.isInteger(idx) || !Array.isArray(list) || list.length === 0) {
      continue;
    }
    if (idx === deleteAt) continue;
    const targetIdx = idx > deleteAt ? idx - 1 : idx;
    next[String(targetIdx)] = list;
  }

  return next;
}

export default function LyricSheet({
  band,
  date,
  song,
  sections,
  songPageIndex,
  totalSongPages,
  globalPageNum,
  totalPages,
  mode,
  member,
  pageNotes,
  autoFocusNoteId,
  onFocusHandled,
  onUpdateSection,
  onUpdateSongMeta,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
}: LyricSheetProps) {
  const [autoFocusKey, setAutoFocusKey] = useState<string | null>(null);
  const isFirst = songPageIndex === 0;
  const isChordsMode = mode === 'chords';
  const isMaster = !member;
  const canEditChords = isChordsMode && isMaster;
  const showNotes = Boolean(member && isChordsMode);

  const bodyClass = [
    'lyric-body',
    song.columns === 2 ? 'two-col' : '',
    isChordsMode ? 'chords-mode' : '',
    isChordsMode && !isMaster ? 'chords-readonly' : '',
  ]
    .filter(Boolean)
    .join(' ');

  function addChord(
    sectionIndex: number,
    section: LyricSection,
    lineIndex: number,
    explicitPos?: number
  ) {
    const currentLines = Array.isArray(section.lines) ? section.lines : [];
    const currentChords = section.chords ?? {};
    const key = String(lineIndex);
    const existing = currentChords[key] ?? [];

    let nextPos = explicitPos;
    if (nextPos === undefined) {
      if (existing.length === 0) {
        nextPos = 0;
      } else {
        const furthest = existing.reduce((max, c) => Math.max(max, c.pos), 0);
        nextPos = Math.min(24, Math.round((furthest + 3.8) * 100) / 100);
      }
    }

    const newIndex = existing.length;
    const nextList: ChordItem[] = [...existing, { text: '', pos: nextPos }];
    const nextChords: Record<string, ChordItem[]> = {
      ...currentChords,
      [key]: nextList,
    };

    setAutoFocusKey(`${sectionIndex}:${lineIndex}:${newIndex}`);
    onUpdateSection(song.id, sectionIndex, currentLines, nextChords);
  }

  function updateChord(
    sectionIndex: number,
    section: LyricSection,
    lineIndex: number,
    chordIndex: number,
    patch: Partial<ChordItem>
  ) {
    const currentLines = Array.isArray(section.lines) ? section.lines : [];
    const currentChords = section.chords ?? {};
    const key = String(lineIndex);
    const existing = currentChords[key] ?? [];
    if (!existing[chordIndex]) return;

    const nextList = existing.map((item, idx) =>
      idx === chordIndex ? { ...item, ...patch } : item
    );
    const nextChords: Record<string, ChordItem[]> = {
      ...currentChords,
      [key]: nextList,
    };

    onUpdateSection(song.id, sectionIndex, currentLines, nextChords);
  }

  function deleteChord(
    sectionIndex: number,
    section: LyricSection,
    lineIndex: number,
    chordIndex: number
  ) {
    const currentLines = Array.isArray(section.lines) ? section.lines : [];
    const currentChords = section.chords ?? {};
    const key = String(lineIndex);
    const existing = currentChords[key] ?? [];
    const nextList = existing.filter((_, idx) => idx !== chordIndex);

    const nextChords: Record<string, ChordItem[]> = { ...currentChords };
    if (nextList.length > 0) {
      nextChords[key] = nextList;
    } else {
      delete nextChords[key];
    }

    onUpdateSection(song.id, sectionIndex, currentLines, nextChords);
  }

  function insertBlankLine(
    sectionIndex: number,
    section: LyricSection,
    insertAt: number
  ) {
    const currentLines = Array.isArray(section.lines) ? section.lines : [];
    const nextLines = [
      ...currentLines.slice(0, insertAt),
      '',
      ...currentLines.slice(insertAt),
    ];
    const nextChords = shiftChordsForInsert(section.chords, insertAt);
    onUpdateSection(song.id, sectionIndex, nextLines, nextChords);
  }

  function removeBlankLine(
    sectionIndex: number,
    section: LyricSection,
    deleteAt: number
  ) {
    const currentLines = Array.isArray(section.lines) ? section.lines : [];
    if (currentLines.length <= 1) return;
    const nextLines = currentLines.filter((_, idx) => idx !== deleteAt);
    const nextChords = shiftChordsForDelete(section.chords, deleteAt);
    onUpdateSection(song.id, sectionIndex, nextLines, nextChords);
  }

  function handleLaneDoubleClick(
    e: React.MouseEvent<HTMLDivElement>,
    sectionIndex: number,
    section: LyricSection,
    lineIndex: number
  ) {
    if (!canEditChords) return;
    if ((e.target as HTMLElement).closest('.chord-box')) return;

    const laneEl = e.currentTarget;
    const rect = laneEl.getBoundingClientRect();
    const fontSize = parseFloat(getComputedStyle(laneEl).fontSize) || 16;
    const rawPos = (e.clientX - rect.left) / fontSize;
    const clamped = Math.max(0, Math.round(rawPos * 100) / 100);
    addChord(sectionIndex, section, lineIndex, clamped);
  }

  return (
    <article
      className="sheet lyric-sheet"
      id={isFirst ? `song-${song.id}` : undefined}
    >
      <div className="sheet-body">
        <div className="sheet-folio">
          <span>
            {band} &middot; {song.actName} &middot; Song {song.num}
            {isChordsMode ? <> &middot; Chords</> : null}
            {member ? <> &middot; {member.name}</> : null}
            {!isFirst ? (
              <>
                {' '}
                &middot; Cont&apos;d ({songPageIndex + 1}/{totalSongPages})
              </>
            ) : totalSongPages > 1 ? (
              <>
                {' '}
                &middot; (1/{totalSongPages})
              </>
            ) : null}
          </span>
          <div className="folio-actions">
            {showNotes && member ? (
              <button
                type="button"
                className="add-note-btn"
                onClick={() => onAddNote(member.id, song.id, songPageIndex)}
                title={`Add a draggable note for ${member.name} on this page`}
              >
                + Note
              </button>
            ) : null}
            <a className="back-link" href="#set-list">
              &uarr; Set List
            </a>
          </div>
        </div>

        {isFirst ? (
          <>
            <header className="lyric-header">
              <div className="lyric-header-main">
                <h2 className="lyric-title">{song.title}</h2>
                {song.tuning ? (
                  <div className="lyric-meta">
                    <span className="meta-pill">Tuning: {song.tuning}</span>
                  </div>
                ) : null}
              </div>
              <SongSpecsEditor
                songKey={song.key}
                bpm={song.bpm}
                editable={isMaster}
                onCommit={(patch) => onUpdateSongMeta(song.id, patch)}
              />
            </header>
            {song.notes ? <div className="stage-note">{song.notes}</div> : null}
          </>
        ) : (
          <h2 className="cont-heading">
            {song.title}
            <span className="cont-heading-note">(Continued)</span>
          </h2>
        )}

        <div className={bodyClass}>
          {song.ready ? (
            sections.map(({ sectionIndex, section }) => {
              const lines = Array.isArray(section.lines) ? section.lines : [];

              return (
                <div className="stanza" key={`${song.id}-sec-${sectionIndex}`}>
                  {section.label ? (
                    <div className="stanza-header">
                      <div className="section-label">{section.label}</div>
                    </div>
                  ) : null}

                  <div className="lyric-lines-list">
                    {lines.map((line, lineIndex) => {
                      const isBlank = line.trim() === '';
                      const lineChords = section.chords?.[String(lineIndex)] ?? [];

                      return (
                        <div
                          className={`lyric-line-row${
                            isBlank ? ' is-blank' : ''
                          }`}
                          key={`${song.id}-sec-${sectionIndex}-line-${lineIndex}`}
                        >
                          {isChordsMode ? (
                            <div
                              className={`chord-lane${
                                lineChords.length === 0 ? ' is-empty' : ''
                              }`}
                              title={
                                canEditChords
                                  ? 'Double-click to drop a chord here'
                                  : undefined
                              }
                              onDoubleClick={
                                canEditChords
                                  ? (e) =>
                                      handleLaneDoubleClick(
                                        e,
                                        sectionIndex,
                                        section,
                                        lineIndex
                                      )
                                  : undefined
                              }
                            >
                              {lineChords.map((chord, chordIndex) => {
                                const focusId = `${sectionIndex}:${lineIndex}:${chordIndex}`;
                                if (!canEditChords) {
                                  return (
                                    <span
                                      key={focusId}
                                      className="chord-readonly"
                                      style={{ left: `${chord.pos}em` }}
                                    >
                                      {chord.text}
                                    </span>
                                  );
                                }
                                return (
                                  <ChordBox
                                    key={focusId}
                                    chord={chord}
                                    autoFocus={autoFocusKey === focusId}
                                    onFocusHandled={() => setAutoFocusKey(null)}
                                    onCommitText={(text) =>
                                      updateChord(
                                        sectionIndex,
                                        section,
                                        lineIndex,
                                        chordIndex,
                                        { text }
                                      )
                                    }
                                    onCommitPos={(pos) =>
                                      updateChord(
                                        sectionIndex,
                                        section,
                                        lineIndex,
                                        chordIndex,
                                        { pos }
                                      )
                                    }
                                    onDelete={() =>
                                      deleteChord(
                                        sectionIndex,
                                        section,
                                        lineIndex,
                                        chordIndex
                                      )
                                    }
                                  />
                                );
                              })}
                            </div>
                          ) : null}

                          <div
                            className={`lyric-line-text${
                              isBlank ? ' lyric-line-blank' : ''
                            }`}
                          >
                            {isBlank ? '\u00A0' : line}
                          </div>

                          {canEditChords ? (
                            <div className="line-controls">
                              <button
                                type="button"
                                className="line-ctrl-btn line-ctrl-add"
                                title="Add chord above this line"
                                onClick={() =>
                                  addChord(sectionIndex, section, lineIndex)
                                }
                              >
                                +
                              </button>
                              <button
                                type="button"
                                className="line-ctrl-btn"
                                title="Add blank line above"
                                onClick={() =>
                                  insertBlankLine(sectionIndex, section, lineIndex)
                                }
                              >
                                +↑
                              </button>
                              <button
                                type="button"
                                className="line-ctrl-btn"
                                title="Add blank line below"
                                onClick={() =>
                                  insertBlankLine(
                                    sectionIndex,
                                    section,
                                    lineIndex + 1
                                  )
                                }
                              >
                                +↓
                              </button>
                              {isBlank && lines.length > 1 ? (
                                <button
                                  type="button"
                                  className="line-ctrl-btn line-ctrl-remove"
                                  title="Remove blank line"
                                  onClick={() =>
                                    removeBlankLine(
                                      sectionIndex,
                                      section,
                                      lineIndex
                                    )
                                  }
                                >
                                  ×
                                </button>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>

                  {section.note ? (
                    <div className="section-note">{section.note}</div>
                  ) : null}
                </div>
              );
            })
          ) : (
            <div className="placeholder">Lyrics pending</div>
          )}
        </div>

        {showNotes && member ? (
          <PageNotesLayer
            memberName={member.name}
            notes={pageNotes}
            autoFocusNoteId={autoFocusNoteId}
            onFocusHandled={onFocusHandled}
            onUpdateNote={(noteId, patch) =>
              onUpdateNote(member.id, song.id, noteId, patch)
            }
            onDeleteNote={(noteId) => onDeleteNote(member.id, song.id, noteId)}
          />
        ) : null}
      </div>

      <footer className="sheet-footer">
        <span>
          {band}
          {date ? ` · ${date}` : ''}
          {member ? ` · ${member.name}'s Copy` : ''}
        </span>
        <span>
          Page {globalPageNum} of {totalPages}
        </span>
      </footer>
    </article>
  );
}
