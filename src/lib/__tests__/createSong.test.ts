import { describe, expect, it } from 'vitest';
import { hasHowToPlay, ownChords, reachableStep, stepDone, stepFilled } from '../createSong';
import { emptySpec } from '../../hooks/useChordSpec';
import { findLibraryChord, libraryChordToSpec } from '../../data/chordLibrary';
import { pickerTapChord } from '../chordPicker';

const song = (title: string, lyric: string) => ({ title, lyric });

describe('the steps of creating a song', () => {
  it('needs a name, then the words; the chords step is always done', () => {
    expect(stepDone(song('  ', ''), 'name')).toBe(false);
    expect(stepDone(song('Harbour', ''), 'name')).toBe(true);
    expect(stepDone(song('Harbour', ' \n '), 'words')).toBe(false);
    expect(stepDone(song('Harbour', 'the lights'), 'words')).toBe(true);
    expect(stepDone(song('', ''), 'chords')).toBe(true);
  });

  it('sends a step back to the first one not done before it', () => {
    expect(reachableStep(song('', ''), 'chords')).toBe('name');
    expect(reachableStep(song('', 'words'), 'words')).toBe('name');
    expect(reachableStep(song('Harbour', ''), 'chords')).toBe('words');
    expect(reachableStep(song('Harbour', 'the lights'), 'chords')).toBe('chords');
  });

  it('never moves a step forward', () => {
    expect(reachableStep(song('Harbour', 'the lights'), 'name')).toBe('name');
    expect(reachableStep(song('Harbour', 'the lights'), 'words')).toBe('words');
  });
});

describe('a chip in the picker row', () => {
  it('acts on its own chord, even when the song holds a twin of it', () => {
    // Two of the same G, from before a song held each chord once; the first is on a word.
    const placements = { w1: 'g1' };
    expect(pickerTapChord({ placements }, 'g1')).toEqual({ kind: 'placed', chordId: 'g1' });
    expect(pickerTapChord({ placements }, 'g2')).toEqual({ kind: 'remove', chordId: 'g2' });
  });
});

describe('the optional steps', () => {
  const base = {
    title: 'Harbour',
    lyric: 'the lights',
    chords: [] as import('../../types/song').SavedChord[],
    notes: undefined as import('../../types/song').SongNote[] | undefined,
    videos: undefined as import('../../types/song').SongVideo[] | undefined,
    capo: undefined as number | null | undefined,
  };
  const drawn = {
    id: 'x',
    spec: { ...emptySpec(), name: 'Weird', dots: [{ string: 1 as const, fret: 4 }] },
  };
  const g = { id: 'g', spec: libraryChordToSpec(findLibraryChord('G')!) };

  it('can all be reached once the name and words are in, and skipped', () => {
    expect(reachableStep(base, 'review')).toBe('review');
    expect(reachableStep(base, 'own')).toBe('own');
    expect(reachableStep({ ...base, lyric: '' }, 'review')).toBe('words');
  });

  it('counts only chords not among the built-in shapes as your own', () => {
    expect(ownChords({ chords: [g, drawn] }).map((c) => c.id)).toEqual(['x']);
    expect(stepFilled({ ...base, chords: [g] }, 'chords')).toBe(true);
    expect(stepFilled({ ...base, chords: [g] }, 'own')).toBe(false);
    expect(stepFilled({ ...base, chords: [g, drawn] }, 'own')).toBe(true);
  });

  it('takes a note, a video, or a capo answer — even "no capo" — as how to play it', () => {
    expect(stepFilled(base, 'play')).toBe(false);
    expect(stepFilled({ ...base, capo: null }, 'play')).toBe(true);
    expect(stepFilled({ ...base, capo: 2 }, 'play')).toBe(true);
    expect(stepFilled({ ...base, notes: [{ id: 'n', kind: 'strum', text: 'D DU UDU' }] }, 'play')).toBe(true);
    expect(hasHowToPlay({ ...base, videos: [] })).toBe(false);
  });

  it('never ticks the review', () => {
    expect(stepFilled({ ...base, chords: [g, drawn], capo: 1 }, 'review')).toBe(false);
  });
});
