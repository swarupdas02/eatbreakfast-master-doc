import type { GigInfo, ResolvedSong, SetlistItem } from '@/lib/gig-data';

interface SetListSheetProps {
  gig: GigInfo;
  items: SetlistItem[];
  songsById: Record<string, ResolvedSong>;
  totalPages: number;
  pageNumberBySongId: Record<string, number>;
}

export default function SetListSheet({
  gig,
  items,
  songsById,
  totalPages,
  pageNumberBySongId,
}: SetListSheetProps) {
  const band = gig.band || 'EATBREAKFAST';

  return (
    <section className="sheet" id="set-list">
      <div className="sheet-body">
        <header className="masthead">
          <h1 className="band-name">{band}</h1>
        </header>

        <div className="setlist-grid">
          {items.map((item, itemIndex) => {
            if (item.type === 'page-break') {
              return null;
            }

            if (item.type === 'break') {
              return (
                <div className="break-banner" key={`break-${itemIndex}`}>
                  <span>— {item.label || 'Break'} —</span>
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
                    <span className="act-count">{countLabel}</span>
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
        <span>Page 1 of {totalPages}</span>
      </footer>
    </section>
  );
}
