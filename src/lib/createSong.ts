import { CREATE_STEPS, type CreateStep } from '../app/routes';
import type { Song } from '../types/song';

/**
 * What each step of creating a song needs before the next one can be reached:
 * a name, then the words (Rory, 2026-12-15). The artist is not asked for, and
 * the chords step can end with none.
 */
export const stepDone = (song: Pick<Song, 'title' | 'lyric'>, step: CreateStep): boolean =>
  step === 'name' ? song.title.trim().length > 0 : step === 'words' ? song.lyric.trim().length > 0 : true;

/**
 * The step a song can actually be on: the one asked for, or the first one
 * before it that is not done. A reload or a link into the words or chords of
 * a song with no name goes back to the name, rather than skipping a step that
 * is required.
 */
export function reachableStep(song: Pick<Song, 'title' | 'lyric'>, asked: CreateStep): CreateStep {
  for (const step of CREATE_STEPS) {
    if (step === asked || !stepDone(song, step)) return step;
  }
  return asked;
}
