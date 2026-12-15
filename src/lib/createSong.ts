import { CREATE_STEPS, type CreateStep } from '../app/routes';
import type { SavedChord, Song } from '../types/song';
import { isBuiltIn } from './myChords';

/** What each step is called on the bar, and in "Next: …" (lower-cased there). */
export const STEP_LABELS: Record<CreateStep, string> = {
  name: 'Name',
  words: 'Words',
  chords: 'Chords',
  own: 'Your own chords',
  play: 'How to play',
  review: 'Review',
};

/**
 * What each step of creating a song needs before the next one can be reached:
 * a name, then the words (Rory, 2026-12-15). Everything after is optional —
 * the chords, any of your own, how to play it — and Review is a look, not an
 * ask.
 */
export const stepDone = (song: Pick<Song, 'title' | 'lyric'>, step: CreateStep): boolean =>
  step === 'name' ? song.title.trim().length > 0 : step === 'words' ? song.lyric.trim().length > 0 : true;

/**
 * The step a song can actually be on: the one asked for, or the first one
 * before it that is not done. A reload or a link into a later step of a song
 * with no name goes back to the name, rather than skipping a step that is
 * required.
 */
export function reachableStep(song: Pick<Song, 'title' | 'lyric'>, asked: CreateStep): CreateStep {
  for (const step of CREATE_STEPS) {
    if (step === asked || !stepDone(song, step)) return step;
  }
  return asked;
}

/**
 * The song's chords that are not among the built-in shapes: drawn by hand, or
 * taken from My chords. What the "your own chords" step lists.
 */
export const ownChords = (song: Pick<Song, 'chords'>): SavedChord[] =>
  song.chords.filter((c) => !isBuiltIn(c.spec));

/** Anything said about how to play it: a note of any kind, a video, or the capo answered. */
export const hasHowToPlay = (song: Pick<Song, 'notes' | 'videos' | 'capo'>): boolean =>
  (song.notes?.length ?? 0) > 0 || (song.videos?.length ?? 0) > 0 || song.capo !== undefined;

/**
 * Whether a step has something in it — what ticks it on the progress bar,
 * wherever you are, and what turns an optional step's "Skip" into "Next".
 * Review is never ticked: it has nothing of its own.
 */
export function stepFilled(
  song: Pick<Song, 'title' | 'lyric' | 'chords' | 'notes' | 'videos' | 'capo'>,
  step: CreateStep,
): boolean {
  switch (step) {
    case 'name':
    case 'words':
      return stepDone(song, step);
    case 'chords':
      return song.chords.length > 0;
    case 'own':
      return ownChords(song).length > 0;
    case 'play':
      return hasHowToPlay(song);
    case 'review':
      return false;
  }
}
