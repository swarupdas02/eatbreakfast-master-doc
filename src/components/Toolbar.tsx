'use client';

import type { DocumentMode } from '@/lib/gig-data';

interface ToolbarProps {
  band: string;
  date?: string;
  pageCount: number;
  mode: DocumentMode;
  isDark: boolean;
  hasUnsavedChanges: boolean;
  hasPendingSubmit: boolean;
  isSaving: boolean;
  isSubmitting: boolean;
  draftRestored: boolean;
  statusMessage: string | null;
  statusTone: 'neutral' | 'ok' | 'error';
  onModeChange: (mode: DocumentMode) => void;
  onSave: () => void;
  onSubmit: () => void;
  onDiscardDraft: () => void;
  onAdjustFont: (delta: number) => void;
  onToggleTheme: () => void;
}

export default function Toolbar({
  band,
  date,
  pageCount,
  mode,
  isDark,
  hasUnsavedChanges,
  hasPendingSubmit,
  isSaving,
  isSubmitting,
  draftRestored,
  statusMessage,
  statusTone,
  onModeChange,
  onSave,
  onSubmit,
  onDiscardDraft,
  onAdjustFont,
  onToggleTheme,
}: ToolbarProps) {
  const label = date ? `${band} // ${date.toUpperCase()}` : band;

  return (
    <nav className="toolbar" aria-label="Document controls">
      <div className="toolbar-brand">
        <span className="dot" />
        <span>{label}</span>
        <span className="toolbar-page-count">
          {pageCount} {pageCount === 1 ? 'A4 Page' : 'A4 Pages'}
        </span>
      </div>

      <div className="toolbar-actions">
        <div className="mode-switch" role="group" aria-label="Document mode">
          <button
            type="button"
            className={`mode-switch-btn${mode === 'lyrics' ? ' active' : ''}`}
            aria-pressed={mode === 'lyrics'}
            onClick={() => onModeChange('lyrics')}
          >
            Lyrics
          </button>
          <button
            type="button"
            className={`mode-switch-btn${mode === 'chords' ? ' active' : ''}`}
            aria-pressed={mode === 'chords'}
            onClick={() => onModeChange('chords')}
          >
            Chords
          </button>
        </div>

        <button
          className={`btn btn-save${hasUnsavedChanges ? ' dirty' : ''}`}
          type="button"
          disabled={!hasUnsavedChanges || isSaving || isSubmitting}
          onClick={onSave}
          title="Save changes locally as a draft"
        >
          {isSaving ? 'Saving…' : 'Save'}
        </button>

        <button
          className={`btn btn-submit${hasPendingSubmit ? ' pending' : ''}`}
          type="button"
          disabled={!hasPendingSubmit || isSubmitting}
          onClick={onSubmit}
          title="Submit changes to save permanently"
        >
          {isSubmitting ? 'Submitting…' : 'Submit'}
        </button>

        <a className="btn" href="#set-list">
          Set List
        </a>
        <button
          className="btn"
          type="button"
          onClick={() => onAdjustFont(-0.08)}
          title="Decrease lyric font size"
        >
          A-
        </button>
        <button
          className="btn"
          type="button"
          onClick={() => onAdjustFont(0.08)}
          title="Increase lyric font size"
        >
          A+
        </button>
        <button className="btn" type="button" onClick={onToggleTheme}>
          {isDark ? 'Light' : 'Dark'}
        </button>
        <button
          className="btn btn-primary"
          type="button"
          onClick={() => window.print()}
        >
          Print / PDF
        </button>
      </div>

      {statusMessage || draftRestored ? (
        <div className="toolbar-status-row">
          {statusMessage ? (
            <span className={`toolbar-status status-${statusTone}`}>
              {statusMessage}
            </span>
          ) : (
            <span />
          )}
          {draftRestored ? (
            <button
              type="button"
              className="btn-discard"
              onClick={onDiscardDraft}
            >
              Discard Draft
            </button>
          ) : null}
        </div>
      ) : null}
    </nav>
  );
}
