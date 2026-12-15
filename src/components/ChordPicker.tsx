import { useMemo, useState } from 'react';
import { Check, MagnifyingGlass, PencilSimple, X } from '@phosphor-icons/react';
import ChordDiagram from './ChordDiagram';
import {
  COMMON_NAMES,
  GROUP_LABELS,
  LIBRARY,
  type ChordGroup,
  findLibraryChord,
  libraryChordToSpec,
} from '../data/chordLibrary';
import {
  type PickerTap,
  chordInSong,
  isPlaced,
  pickerTap,
  pickerTapChord,
} from '../lib/chordPicker';
import { matchesChordQuery } from '../lib/myChords';
import type { ChordSpec } from '../types/chord';
import type { MyChord } from '../types/myChord';
import type { Song } from '../types/song';

interface Props {
  song: Song;
  /** My chords, between the usual six and the built-in groups. */
  mine: MyChord[];
  onAdd: (spec: ChordSpec) => void;
  onRemove: (chordId: string) => void;
  /** "Draw your own": the fretboard, for a shape the library does not have. */
  onDraw: () => void;
}

const GROUPS = Object.keys(GROUP_LABELS) as ChordGroup[];
const USUAL = COMMON_NAMES.map((n) => findLibraryChord(n)).filter((c) => c != null);

/**
 * Adding chords to a song, library first. One tap puts a chord in and you stay
 * for the next; a second tap takes it out again. Drawing a shape by hand is
 * the way for the ones the library does not have, not the way in.
 *
 * What the song already holds is shown twice on purpose: as the row along the
 * top, which is the song's order, and as a tick on its cell below, which is
 * what stops a second G (`chordInSong`; the reducer refuses one anyway).
 */
export default function ChordPicker({ song, mine, onAdd, onRemove, onDraw }: Props) {
  const [query, setQuery] = useState('');
  /* Said once, under the row, when a tap is refused: a chord that is on the
     words stays, and quietly doing nothing would read as a broken button. */
  const [notice, setNotice] = useState<string | null>(null);

  const q = query.trim();
  const matches = useMemo(() => LIBRARY.filter((c) => matchesChordQuery(c.name, q)), [q]);
  const myMatches = useMemo(() => mine.filter((c) => matchesChordQuery(c.spec.name, q)), [mine, q]);

  const act = (what: PickerTap, spec: ChordSpec) => {
    const name = spec.name.trim() || 'That chord';
    if (what.kind === 'add') {
      onAdd(spec);
      setNotice(null);
    } else if (what.kind === 'remove') {
      onRemove(what.chordId);
      setNotice(null);
    } else {
      setNotice(`${name} is on the words, so it stays. Take it off the words on the song to remove it.`);
    }
  };
  const tap = (spec: ChordSpec) => act(pickerTap(song, spec), spec);

  const cell = (key: string, spec: ChordSpec) => {
    const held = chordInSong(song, spec);
    const name = spec.name.trim() || '—';
    return (
      <li key={key}>
        <button
          type="button"
          className={`card chord-cell${held ? ' is-picked' : ''}`}
          onClick={() => tap(spec)}
          /* The name stays the name; whether it is in the song is the pressed
             state, which is what a screen reader expects of a toggle. */
          aria-pressed={!!held}
        >
          {held && (
            <span className="chord-cell-tick" aria-hidden>
              <Check size={12} weight="bold" />
            </span>
          )}
          <strong>{name}</strong>
          <ChordDiagram spec={spec} />
        </button>
      </li>
    );
  };

  const draw = (
    <button type="button" className="btn-ghost picker-draw" onClick={onDraw}>
      <PencilSimple size={15} />
      Not here? Draw your own
    </button>
  );

  return (
    <div className="picker">
      <div className="picker-tray">
        <p className="section-label">In this song</p>
        {song.chords.length === 0 ? (
          <p className="picker-tray-empty">Nothing yet. Tap a chord below to add it.</p>
        ) : (
          <ul className="chips picker-tray-chips">
            {song.chords.map((c) => {
              const name = c.spec.name.trim() || '—';
              const placed = isPlaced(song, c.id);
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    className="chip is-selected"
                    /* By its own id: a song from before chords were held once
                       can have two of the same, and each chip is its own. */
                    onClick={() => act(pickerTapChord(song, c.id), c.spec)}
                    aria-label={placed ? `${name}, on the words` : `Take ${name} out`}
                  >
                    {name}
                    {!placed && <X size={12} weight="bold" />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {notice && (
          <p className="picker-notice" role="status">
            {notice}
          </p>
        )}
      </div>

      <div className="search">
        <MagnifyingGlass size={16} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a chord"
          aria-label="Find a chord"
        />
      </div>

      {/* The six most songs are built from, before anything else. A search
          is looking for something else, so it hides them. */}
      {!q && (
        <section>
          <p className="section-label">The usual six</p>
          <ul className="chord-grid">
            {USUAL.map((c) => cell(`usual:${c.name}`, libraryChordToSpec(c)))}
          </ul>
        </section>
      )}

      {myMatches.length > 0 && (
        <section>
          <p className="section-label">My chords</p>
          <ul className="chord-grid">{myMatches.map((c) => cell(`mine:${c.id}`, c.spec))}</ul>
        </section>
      )}

      {GROUPS.map((group) => {
        const inGroup = matches.filter((c) => c.group === group);
        if (!inGroup.length) return null;
        return (
          <section key={group}>
            <p className="section-label">{GROUP_LABELS[group]}</p>
            <ul className="chord-grid">
              {inGroup.map((c) => cell(c.name, libraryChordToSpec(c)))}
            </ul>
          </section>
        );
      })}

      {matches.length === 0 && myMatches.length === 0 && (
        <p className="library-empty">Nothing matches “{q}”.</p>
      )}

      <div className="picker-foot">{draw}</div>
    </div>
  );
}
