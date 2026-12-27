'use client';

import type { DocumentMode } from '@/lib/gig-data';

interface ToolbarProps {
  band: string;
  date?: string;
  pageCount: number;
  mode: DocumentMode;
  isDark: boolean;
  onModeChange: (mode: DocumentMode) => void;
  onAdjustFont: (delta: number) => void;
  onToggleTheme: () => void;
}

export default function Toolbar({
  band,
  date,
  pageCount,
  mode,
  isDark,
  onModeChange,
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
          {isDark ? 'Light Mode' : 'Stage Dark'}
        </button>
        <button
          className="btn btn-primary"
          type="button"
          onClick={() => window.print()}
        >
          Print / PDF
        </button>
      </div>
    </nav>
  );
}
