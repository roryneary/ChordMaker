import { describe, expect, it } from 'vitest';
import { reachableStep, stepDone } from '../createSong';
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
