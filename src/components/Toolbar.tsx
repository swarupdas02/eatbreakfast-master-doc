'use client';

import type { BandMember, DocumentMode } from '@/lib/gig-data';

interface ToolbarProps {
  band: string;
  date?: string;
  pageCount: number;
  mode: DocumentMode;
  members: BandMember[];
  selectedMemberId: string;
  hasUnsavedChanges: boolean;
  hasPendingSubmit: boolean;
  isSaving: boolean;
  isSubmitting: boolean;
  draftRestored: boolean;
  statusMessage: string | null;
  statusTone: 'neutral' | 'ok' | 'error';
  onModeChange: (mode: DocumentMode) => void;
  onMemberChange: (memberId: string) => void;
  onSave: () => void;
  onSubmit: () => void;
  onDiscardDraft: () => void;
}

export default function Toolbar({
  band,
  date,
  pageCount,
  mode,
  members,
  selectedMemberId,
  hasUnsavedChanges,
  hasPendingSubmit,
  isSaving,
  isSubmitting,
  draftRestored,
  statusMessage,
  statusTone,
  onModeChange,
  onMemberChange,
  onSave,
  onSubmit,
  onDiscardDraft,
}: ToolbarProps) {
  const label = date ? `${band} // ${date.toUpperCase()}` : band;

  return (
    <nav className="toolbar" aria-label="Document controls">
      <div className="toolbar-top">
        <div className="toolbar-brand">
          <span className="dot" />
          <span>{label}</span>
        </div>
        <div className="toolbar-top-right">
          {members.length > 0 ? (
            <label className="member-picker">
              <span className="member-picker-label">View:</span>
              <select
                className="member-select"
                value={selectedMemberId}
                onChange={(e) => onMemberChange(e.target.value)}
                aria-label="Select band member copy"
              >
                <option value="">Band (Master)</option>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <span className="toolbar-page-count">
            {pageCount} {pageCount === 1 ? 'A4 Page' : 'A4 Pages'}
          </span>
        </div>
      </div>

      <div className="toolbar-actions">
        <div className="toolbar-group">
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
        </div>

        <div className="toolbar-group">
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
        </div>

        <div className="toolbar-group">
          <a className="btn" href="#set-list">
            Set List
          </a>
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => window.print()}
          >
            Print / PDF
          </button>
        </div>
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
