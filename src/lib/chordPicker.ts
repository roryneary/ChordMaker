import type { ChordSpec } from '../types/chord';
import type { SavedChord, Song } from '../types/song';
import { shapeKey } from './myChords';

/**
 * The chord picker's rules: what counts as a chord a song already has, and
 * what a tap on one does.
 *
 * "The same chord" is the same shape *and* the same name. Shape alone is not
 * enough — two shapeless chords called G and C are both shapeless — and name
 * alone is too much, since two voicings of G are both "G" and a song may want
 * both. Case and surrounding space in the name do not make a chord different.
 */
export const sameChord = (a: ChordSpec, b: ChordSpec): boolean =>
  shapeKey(a) === shapeKey(b) && a.name.trim().toLowerCase() === b.name.trim().toLowerCase();

/** The song's chord that is this one, if it has it. `exceptId` is the chord being edited. */
export const chordInSong = (
  song: Pick<Song, 'chords'>,
  spec: ChordSpec,
  exceptId?: string,
): SavedChord | undefined => song.chords.find((c) => c.id !== exceptId && sameChord(c.spec, spec));

/** Whether a chord is on any word: then the picker will not take it off. */
export const isPlaced = (song: Pick<Song, 'placements'>, chordId: string): boolean =>
  Object.values(song.placements).includes(chordId);

/**
 * What tapping a chord in the picker does. A chord the song lacks goes in. One
 * it has comes out again — a tap is all it took to add, so a tap undoes a
 * wrong one — unless it is on a word somewhere: the picker is no place to
 * quietly pull chords off the words, so that one stays, and says why.
 */
export type PickerTap =
  | { kind: 'add' }
  | { kind: 'remove'; chordId: string }
  | { kind: 'placed'; chordId: string };

export function pickerTap(song: Pick<Song, 'chords' | 'placements'>, spec: ChordSpec): PickerTap {
  const held = chordInSong(song, spec);
  if (!held) return { kind: 'add' };
  return isPlaced(song, held.id)
    ? { kind: 'placed', chordId: held.id }
    : { kind: 'remove', chordId: held.id };
}

/**
 * The same, for one chord the song holds — a chip in the picker's "In this
 * song" row. By id, not by shape: a song saved before chords were held once
 * can have two of the same G, and each chip has to act on its own.
 */
export function pickerTapChord(song: Pick<Song, 'placements'>, chordId: string): PickerTap {
  return isPlaced(song, chordId) ? { kind: 'placed', chordId } : { kind: 'remove', chordId };
}
