import { describe, expect, it } from 'vitest';
import { chordInSong, isPlaced, pickerTap, sameChord } from '../chordPicker';
import { songsReducer } from '../../hooks/useSongs';
import { emptyStore } from '../storage';
import { emptySpec } from '../../hooks/useChordSpec';
import { findLibraryChord, libraryChordToSpec } from '../../data/chordLibrary';
import type { ChordSpec } from '../../types/chord';
import type { SongStore } from '../storage';

const lib = (name: string): ChordSpec => libraryChordToSpec(findLibraryChord(name)!);
/** G at the third fret, root on the sixth string: a second voicing, also "G". */
const barreG = (): ChordSpec => ({
  ...emptySpec(),
  name: 'G',
  rootFret: 3,
  barres: [{ fret: 1, fromString: 6, toString: 1 }],
  dots: [
    { string: 5, fret: 3 },
    { string: 4, fret: 3 },
    { string: 3, fret: 2 },
  ],
});

const withSong = (): { store: SongStore; id: string } => {
  const store = songsReducer(emptyStore(), { type: 'CREATE_SONG', title: 'Picker' });
  return { store, id: store.currentId! };
};
const songOf = (store: SongStore, id: string) => store.songs.find((s) => s.id === id)!;

describe('the same chord', () => {
  it('is the same shape with the same name, whatever the case or spacing', () => {
    expect(sameChord(lib('G'), lib('G'))).toBe(true);
    expect(sameChord(lib('Am'), { ...lib('Am'), name: '  am ' })).toBe(true);
  });

  it('is not two voicings that share a name', () => {
    expect(sameChord(lib('G'), barreG())).toBe(false);
  });

  it('is not one shape under two names', () => {
    expect(sameChord({ ...emptySpec(), name: 'G' }, { ...emptySpec(), name: 'C' })).toBe(false);
  });
});

describe('a song holds each chord once', () => {
  it('refuses a second G, and leaves the store untouched', () => {
    let { store, id } = withSong();
    store = songsReducer(store, { type: 'ADD_CHORD', id, spec: lib('G') });
    const before = store;
    store = songsReducer(store, { type: 'ADD_CHORD', id, spec: { ...lib('G'), name: ' g ' } });
    expect(store).toBe(before);
    expect(songOf(store, id).chords).toHaveLength(1);
  });

  it('takes a second voicing of G', () => {
    let { store, id } = withSong();
    store = songsReducer(store, { type: 'ADD_CHORD', id, spec: lib('G') });
    store = songsReducer(store, { type: 'ADD_CHORD', id, spec: barreG() });
    expect(songOf(store, id).chords).toHaveLength(2);
  });

  it('refuses an edit that would make one chord a copy of another', () => {
    let { store, id } = withSong();
    store = songsReducer(store, { type: 'ADD_CHORD', id, spec: lib('G'), chordId: 'g' });
    store = songsReducer(store, { type: 'ADD_CHORD', id, spec: lib('C'), chordId: 'c' });
    const before = store;
    store = songsReducer(store, { type: 'UPDATE_CHORD', id, chordId: 'c', spec: lib('G') });
    expect(store).toBe(before);
    expect(songOf(store, id).chords.map((c) => c.spec.name)).toEqual(['G', 'C']);
  });

  it('still lets a chord be saved over itself with a change', () => {
    let { store, id } = withSong();
    store = songsReducer(store, { type: 'ADD_CHORD', id, spec: lib('G'), chordId: 'g' });
    store = songsReducer(store, { type: 'UPDATE_CHORD', id, chordId: 'g', spec: barreG() });
    expect(songOf(store, id).chords[0].spec.rootFret).toBe(3);
  });
});

describe('a tap in the picker', () => {
  it('adds a chord the song does not have', () => {
    const { store, id } = withSong();
    expect(pickerTap(songOf(store, id), lib('D'))).toEqual({ kind: 'add' });
  });

  it('takes off a chord the song has, when it is on no word', () => {
    let { store, id } = withSong();
    store = songsReducer(store, { type: 'ADD_CHORD', id, spec: lib('D'), chordId: 'd' });
    expect(pickerTap(songOf(store, id), lib('D'))).toEqual({ kind: 'remove', chordId: 'd' });
  });

  it('leaves a chord that is on a word, and says which', () => {
    let { store, id } = withSong();
    store = songsReducer(store, { type: 'SET_LYRIC', id, lyric: 'one two' });
    store = songsReducer(store, { type: 'ADD_CHORD', id, spec: lib('D'), chordId: 'd' });
    const word = songOf(store, id).words[0].id;
    store = songsReducer(store, { type: 'PLACE_CHORD', id, wordId: word, chordId: 'd' });
    const song = songOf(store, id);
    expect(isPlaced(song, 'd')).toBe(true);
    expect(pickerTap(song, lib('D'))).toEqual({ kind: 'placed', chordId: 'd' });
  });

  it('looks past the chord being edited', () => {
    let { store, id } = withSong();
    store = songsReducer(store, { type: 'ADD_CHORD', id, spec: lib('G'), chordId: 'g' });
    const song = songOf(store, id);
    expect(chordInSong(song, lib('G'))?.id).toBe('g');
    expect(chordInSong(song, lib('G'), 'g')).toBeUndefined();
  });
});
