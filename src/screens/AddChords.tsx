import { CaretLeft } from '@phosphor-icons/react';
import ChordPicker from '../components/ChordPicker';
import type { ChordSpec } from '../types/chord';
import type { MyChord } from '../types/myChord';
import type { Song } from '../types/song';

interface Props {
  song: Song;
  mine: MyChord[];
  onAdd: (spec: ChordSpec) => void;
  onRemove: (chordId: string) => void;
  onDraw: () => void;
  onDone: () => void;
}

/**
 * The song screen's Add: the same picker as the last step of creating a song.
 * Every tap is already in the song, so Back and Done both simply go back —
 * Done is there because a screen you have been adding to wants a word that
 * says "that's all", and a bare arrow does not say it.
 */
export default function AddChords({ song, mine, onAdd, onRemove, onDraw, onDone }: Props) {
  const title = song.title.trim();
  return (
    <div className="editor create">
      <div className="editor-bar">
        <button type="button" className="icon-btn accent" onClick={onDone} aria-label="Back">
          <CaretLeft size={20} />
        </button>
        <span className="editor-context">{title ? `Chords for ${title}` : 'Chords'}</span>
        <button type="button" className="btn-primary" onClick={onDone}>
          Done
        </button>
      </div>
      <div className="editor-body create-body create-chords">
        <h1 className="display-sm">Which chords?</h1>
        <p className="editor-hint">Tap the ones the song uses. Tap again to take one out.</p>
        <ChordPicker song={song} mine={mine} onAdd={onAdd} onRemove={onRemove} onDraw={onDraw} />
      </div>
    </div>
  );
}
