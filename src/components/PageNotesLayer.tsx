'use client';

import { useEffect, useRef, useState } from 'react';
import type { StickyNoteItem } from '@/lib/gig-data';

interface PageNotesLayerProps {
  memberName: string;
  notes: StickyNoteItem[];
  autoFocusNoteId: string | null;
  onFocusHandled: () => void;
  onUpdateNote: (
    noteId: string,
    patch: Partial<Pick<StickyNoteItem, 'x' | 'y' | 'text'>>
  ) => void;
  onDeleteNote: (noteId: string) => void;
}

interface StickyNoteBoxProps {
  memberName: string;
  note: StickyNoteItem;
  autoFocus: boolean;
  onFocusHandled: () => void;
  onUpdateNote: (
    noteId: string,
    patch: Partial<Pick<StickyNoteItem, 'x' | 'y' | 'text'>>
  ) => void;
  onDeleteNote: (noteId: string) => void;
}

function StickyNoteBox({
  memberName,
  note,
  autoFocus,
  onFocusHandled,
  onUpdateNote,
  onDeleteNote,
}: StickyNoteBoxProps) {
  const [draft, setDraft] = useState(note.text);
  const [isEditing, setIsEditing] = useState(autoFocus || note.text === '');
  const [dragCoords, setDragCoords] = useState<{ x: number; y: number } | null>(
    null
  );
  const boxRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startLeftPx: number;
    startTopPx: number;
    layerWidth: number;
    layerHeight: number;
    maxLeftPx: number;
    maxTopPx: number;
    moved: boolean;
    lastX: number;
    lastY: number;
  } | null>(null);

  useEffect(() => {
    setDraft(note.text);
  }, [note.text]);

  useEffect(() => {
    if (autoFocus) {
      setIsEditing(true);
      onFocusHandled();
    }
  }, [autoFocus, onFocusHandled]);

  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [isEditing]);

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (isEditing) return;
    if ((e.target as HTMLElement).closest('.sticky-note-delete')) {
      return;
    }

    const boxEl = boxRef.current;
    const layerEl = boxEl?.parentElement;
    if (!boxEl || !layerEl) return;

    const layerWidth = layerEl.clientWidth;
    const layerHeight = layerEl.clientHeight;
    const boxWidth = boxEl.offsetWidth;
    const boxHeight = boxEl.offsetHeight;

    const startLeftPx = (note.x / 100) * layerWidth;
    const startTopPx = (note.y / 100) * layerHeight;

    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startLeftPx,
      startTopPx,
      layerWidth,
      layerHeight,
      maxLeftPx: Math.max(0, layerWidth - boxWidth),
      maxTopPx: Math.max(0, layerHeight - boxHeight),
      moved: false,
      lastX: note.x,
      lastY: note.y,
    };

    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const state = dragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;

    const dx = e.clientX - state.startClientX;
    const dy = e.clientY - state.startClientY;

    if (!state.moved && (Math.abs(dx) > 3 || Math.abs(dy) > 3)) {
      state.moved = true;
    }

    if (state.moved) {
      const nextLeftPx = Math.max(
        0,
        Math.min(state.maxLeftPx, state.startLeftPx + dx)
      );
      const nextTopPx = Math.max(
        0,
        Math.min(state.maxTopPx, state.startTopPx + dy)
      );

      const nextX =
        state.layerWidth > 0
          ? Math.round((nextLeftPx / state.layerWidth) * 10000) / 100
          : 0;
      const nextY =
        state.layerHeight > 0
          ? Math.round((nextTopPx / state.layerHeight) * 10000) / 100
          : 0;

      state.lastX = nextX;
      state.lastY = nextY;
      setDragCoords({ x: nextX, y: nextY });
    }
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const state = dragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if capture was already released
    }

    dragRef.current = null;

    if (state.moved) {
      setDragCoords(null);
      if (state.lastX !== note.x || state.lastY !== note.y) {
        onUpdateNote(note.id, { x: state.lastX, y: state.lastY });
      }
    } else {
      setIsEditing(true);
    }
  }

  function handleBlur() {
    setIsEditing(false);
    if (draft !== note.text) {
      onUpdateNote(note.id, { text: draft });
    }
  }

  const displayX = dragCoords?.x ?? note.x;
  const displayY = dragCoords?.y ?? note.y;
  const isEmpty = draft.trim() === '';

  return (
    <div
      ref={boxRef}
      className={`sticky-note${dragCoords ? ' dragging' : ''}${
        isEditing ? ' editing' : ''
      }${isEmpty ? ' is-empty' : ''}`}
      style={{ left: `${displayX}%`, top: `${displayY}%` }}
      title={isEditing ? undefined : 'Drag to move · Click to edit'}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <button
        type="button"
        className="sticky-note-delete"
        title="Delete note"
        aria-label="Delete note"
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.stopPropagation();
          onDeleteNote(note.id);
        }}
      >
        ×
      </button>
      {isEditing ? (
        <div className="sticky-note-sizer">
          <div className="sticky-note-mirror" aria-hidden="true">
            {(draft || 'Write a note…') + '\u200B'}
          </div>
          <textarea
            ref={textareaRef}
            rows={1}
            className="sticky-note-textarea"
            value={draft}
            placeholder="Write a note…"
            aria-label={`${memberName}'s note`}
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={handleBlur}
          />
        </div>
      ) : (
        <div className="sticky-note-text">{draft || 'Write a note…'}</div>
      )}
      <div className="sticky-note-print-text">{draft}</div>
    </div>
  );
}

export default function PageNotesLayer({
  memberName,
  notes,
  autoFocusNoteId,
  onFocusHandled,
  onUpdateNote,
  onDeleteNote,
}: PageNotesLayerProps) {
  if (notes.length === 0) {
    return null;
  }

  return (
    <div className="page-notes-layer">
      {notes.map((note) => (
        <StickyNoteBox
          key={note.id}
          memberName={memberName}
          note={note}
          autoFocus={autoFocusNoteId === note.id}
          onFocusHandled={onFocusHandled}
          onUpdateNote={onUpdateNote}
          onDeleteNote={onDeleteNote}
        />
      ))}
    </div>
  );
}
