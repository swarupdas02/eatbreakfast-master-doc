import type {
  GigInfo,
  ResolvedSong,
  SetlistActItem,
  SetlistBreakItem,
} from '@/lib/gig-data';

export interface IndexedSetlistItem {
  itemIndex: number;
  item: SetlistActItem | SetlistBreakItem;
}

interface SetListSheetProps {
  gig: GigInfo;
  items: IndexedSetlistItem[];
  totalSongs: number;
  actCount: number;
  breakCount: number;
  readyCount: number;
  songsById: Record<string, ResolvedSong>;
  pageIndex: number;
  totalSetlistPages: number;
  globalPageNum: number;
  totalPages: number;
  pageNumberBySongId: Record<string, number>;
  busyKey: string | null;
  onTogglePageBreak: (itemIndex: number, nextValue: boolean) => void;
}

export default function SetListSheet({
  gig,
  items,
  totalSongs,
  actCount,
  breakCount,
  readyCount,
  songsById,
  pageIndex,
  totalSetlistPages,
  globalPageNum,
  totalPages,
  pageNumberBySongId,
  busyKey,
  onTogglePageBreak,
}: SetListSheetProps) {
  const band = gig.band || 'EATBREAKFAST';
  const title = gig.title || 'Gig Master Document';
  const subtitle = gig.subtitle ? `${title} — ${gig.subtitle}` : title;
  const isFirst = pageIndex === 0;

  const statsParts = [
    `${actCount} ${actCount === 1 ? 'Section' : 'Sections'}`,
    `${totalSongs} ${totalSongs === 1 ? 'Song' : 'Songs'}`,
    breakCount ? `${breakCount} ${breakCount === 1 ? 'Break' : 'Breaks'}` : '',
    `${readyCount}/${totalSongs} Ready`,
  ].filter(Boolean);

  return (
    <section className="sheet" id={isFirst ? 'set-list' : undefined}>
      <div className="sheet-body">
        {isFirst ? (
          <>
            <header className="masthead">
              <h1 className="band-name">{band}</h1>
              <div className="dateline-bar">
                <div className="dateline-left">{subtitle}</div>
                <div className="dateline-center">
                  {gig.date || 'Special Edition'}
                  {gig.venue ? (
                    <span className="dateline-venue">· {gig.venue}</span>
                  ) : null}
                </div>
                <div className="dateline-right">{statsParts.join(' · ')}</div>
              </div>
            </header>
            {gig.notes ? <div className="gig-notes">{gig.notes}</div> : null}
          </>
        ) : (
          <>
            <div className="sheet-folio">
              <span>
                {band} &middot; Set List (Cont&apos;d &middot; {pageIndex + 1}/
                {totalSetlistPages})
              </span>
              <a className="back-link" href="#set-list">
                &uarr; Top
              </a>
            </div>
            <h2 className="cont-heading">
              Set List
              <span className="cont-heading-note">(Continued)</span>
            </h2>
          </>
        )}

        <div className="setlist-grid">
          {items.map(({ itemIndex, item }) => {
            const isManualBreak = Boolean(item.pageBreakBefore);
            const isBusy = busyKey === `setlist:${itemIndex}`;
            const canToggle = itemIndex > 0;

            if (item.type === 'break') {
              return (
                <div className="break-banner" key={`break-${itemIndex}`}>
                  <span>— {item.label || 'Break'} —</span>
                  {canToggle ? (
                    <button
                      type="button"
                      className={`page-break-btn${isManualBreak ? ' active' : ''}`}
                      disabled={isBusy}
                      title={
                        isManualBreak
                          ? 'Pull back onto previous page'
                          : 'Send to next page'
                      }
                      onClick={() => onTogglePageBreak(itemIndex, !isManualBreak)}
                    >
                      {isManualBreak ? '↑ Pull Back' : '↳ Next Page'}
                    </button>
                  ) : null}
                </div>
              );
            }

            if (item.type === 'act') {
              const actSongs = Array.isArray(item.songs) ? item.songs : [];
              const countLabel =
                actSongs.length === 1 ? '1 song' : `${actSongs.length} songs`;

              return (
                <div className="act-block" key={`act-${itemIndex}-${item.name}`}>
                  <div className="act-header">
                    <h2 className="act-title">{item.name || 'Act'}</h2>
                    <div className="act-header-right">
                      <span className="act-count">{countLabel}</span>
                      {canToggle ? (
                        <button
                          type="button"
                          className={`page-break-btn${isManualBreak ? ' active' : ''}`}
                          disabled={isBusy}
                          title={
                            isManualBreak
                              ? 'Pull back onto previous page'
                              : 'Send to next page'
                          }
                          onClick={() =>
                            onTogglePageBreak(itemIndex, !isManualBreak)
                          }
                        >
                          {isManualBreak ? '↑ Pull Back' : '↳ Next Page'}
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <ol className="song-list">
                    {actSongs.map((songRef) => {
                      const resolved = songsById[songRef.id];
                      if (!resolved) return null;

                      const tagParts = [
                        resolved.key ? `Key: ${resolved.key}` : '',
                        resolved.bpm ? `${resolved.bpm} BPM` : '',
                        resolved.tuning ? resolved.tuning : '',
                      ].filter(Boolean);

                      const pageNum = pageNumberBySongId[resolved.id];

                      return (
                        <li key={resolved.id}>
                          <a className="song-row" href={`#song-${resolved.id}`}>
                            <span className="song-num">{resolved.num}</span>
                            <span className="song-info">
                              <span className="song-name">{resolved.title}</span>
                              {tagParts.length ? (
                                <span className="song-tags">
                                  {tagParts.join(' · ')}
                                </span>
                              ) : null}
                            </span>
                            <span className="song-right">
                              {pageNum ? (
                                <span className="song-page-num">
                                  p. {pageNum}
                                </span>
                              ) : null}
                              <span
                                className={`song-status${
                                  resolved.ready ? ' ready' : ''
                                }`}
                              >
                                {resolved.ready ? 'Ready' : 'Pending'}
                              </span>
                            </span>
                          </a>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              );
            }

            return null;
          })}
        </div>
      </div>

      <footer className="sheet-footer">
        <span>
          {band}
          {gig.date ? ` · ${gig.date}` : ''}
        </span>
        <span>
          Page {globalPageNum} of {totalPages}
        </span>
      </footer>
    </section>
  );
}
