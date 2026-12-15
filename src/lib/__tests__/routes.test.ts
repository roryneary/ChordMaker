import { describe, expect, it } from 'vitest';
import {
  LANDING,
  afterCreate,
  chordEditorReturn,
  fromHash,
  openSongId,
  replaceTop,
  toCreateStep,
  toHash,
  type Route,
} from '../../app/routes';

const song: Route = { name: 'song', songId: 's1' };
const other: Route = { name: 'song', songId: 's2' };
const words: Route = { name: 'words', songId: 's1' };
const editor: Route = { name: 'chordEditor', songId: 's1', chordId: null };
const library: Route = { name: 'library' };
const myChord: Route = { name: 'myChord', chordId: null };

describe('hashes', () => {
  it('survives the round trip for every screen', () => {
    const routes: Route[] = [
      LANDING,
      { name: 'library' },
      { name: 'songs' },
      { name: 'playlists' },
      { name: 'playlist', playlistId: 'p1' },
      { name: 'playlistAdd', playlistId: 'p1' },
      { name: 'shared' },
      { name: 'sharedSong', shareId: 'sh1' },
      { name: 'signIn' },
      { name: 'settings' },
      { name: 'feedback' },
      { name: 'feedbackThread', threadId: 't1' },
      song,
      words,
      editor,
      { name: 'chordEditor', songId: 's1', chordId: 'c1' },
      myChord,
      { name: 'myChord', chordId: 'm1' },
      { name: 'fullScreen', songId: 's1' },
      { name: 'ready', songId: 's1' },
      { name: 'create', songId: 's1', step: 'name' },
      { name: 'create', songId: 's1', step: 'words' },
      { name: 'create', songId: 's1', step: 'chords' },
      { name: 'addChords', songId: 's1' },
    ];
    for (const route of routes) expect(fromHash(toHash(route))).toEqual(route);
  });

  it('reads a chord route as belonging to its song', () => {
    expect(fromHash('#/chord/s1/new')).toEqual(editor);
    expect(fromHash('#/chord/s1/c1')).toEqual({
      name: 'chordEditor',
      songId: 's1',
      chordId: 'c1',
    });
  });

  /* "Just one chord" used to open the editor with no song, at #/chord/new/new,
     and save to a store nothing read. Every chord belongs to a song now, so a
     bookmark or a stale tab pointing there goes home instead of to an editor
     with nowhere to save. */
  it('sends the retired song-less editor home', () => {
    expect(fromHash('#/chord/new/new')).toEqual(LANDING);
    expect(fromHash('#/chord/new')).toEqual(LANDING);
    expect(fromHash('#/chord')).toEqual(LANDING);
  });

  it('tells the song list from a song, one letter apart', () => {
    expect(fromHash('#/songs')).toEqual({ name: 'songs' });
    expect(fromHash('#/song/s1')).toEqual(song);
    // A song whose id happens to be "songs" is still a song.
    expect(fromHash('#/song/songs')).toEqual({ name: 'song', songId: 'songs' });
  });

  it('tells the playlists from one playlist, the same way', () => {
    expect(fromHash('#/playlists')).toEqual({ name: 'playlists' });
    expect(fromHash('#/playlist/p1')).toEqual({ name: 'playlist', playlistId: 'p1' });
    expect(fromHash('#/playlist/playlists')).toEqual({
      name: 'playlist',
      playlistId: 'playlists',
    });
    // No id is no playlist: home, like any other hash that names nothing.
    expect(fromHash('#/playlist')).toEqual(LANDING);
  });

  /* `#/library` was taken — it is the chord library — so songs other people
     have shared live under `#/shared`, and a share link is
     `#/shared/{id}`. Those links are out in the world: this shape cannot change. */
  it('reads a share link as the shared song it names', () => {
    expect(fromHash('#/shared/7f3e-uuid')).toEqual({ name: 'sharedSong', shareId: '7f3e-uuid' });
    expect(fromHash('#/shared')).toEqual({ name: 'shared' });
    expect(fromHash('#/library')).toEqual({ name: 'library' });
  });

  it('goes home for anything it does not recognise', () => {
    expect(fromHash('')).toEqual(LANDING);
    expect(fromHash('#/nonsense')).toEqual(LANDING);
  });
});

describe('a chord of your own', () => {
  it('lives under the library, new and existing', () => {
    expect(toHash(myChord)).toBe('#/library/chord/new');
    expect(toHash({ name: 'myChord', chordId: 'm1' })).toBe('#/library/chord/m1');
    // And the library itself is still the library.
    expect(fromHash('#/library')).toEqual(library);
    expect(fromHash('#/library/chord')).toEqual(library);
  });

  it('still sends the retired song-less editor home', () => {
    // `#/chord/new/new` saved to a store nothing read. It is not the same
    // thing come back, and a bookmark to it must not start making chords.
    expect(fromHash('#/chord/new/new')).toEqual(LANDING);
  });

  /* Save and Cancel both go back to the library. Made from the Chords tab the
     library is underneath, and pushing another would leave Back doing nothing. */
  it('pops back onto the library beneath it', () => {
    expect(replaceTop([LANDING, library, myChord], library)).toEqual([LANDING, library]);
    // A deep link has nothing underneath but home, and gets the library.
    expect(replaceTop([LANDING, myChord], library)).toEqual([LANDING, library]);
  });
});

describe('replaceTop', () => {
  it('swaps the screen you are on for the next one', () => {
    expect(replaceTop([LANDING, words], song)).toEqual([LANDING, song]);
  });

  /* The chord editor saves back to the song it was opened from. Pushing that
     song on top of itself would leave Back apparently doing nothing. */
  it('pops onto the screen underneath rather than stacking it twice', () => {
    expect(replaceTop([LANDING, song, editor], song)).toEqual([LANDING, song]);
  });

  it('only counts the same song as the same screen', () => {
    expect(replaceTop([LANDING, other, editor], song)).toEqual([LANDING, other, song]);
  });

  it('leaves a one-screen stack with one screen', () => {
    expect(replaceTop([LANDING], song)).toEqual([song]);
  });
});

/* What decides when a song with nothing in it is thrown away: leaving it, which
   is not the same as being on a route without a songId. */
describe('openSongId', () => {
  it('names the song on any of its screens', () => {
    expect(openSongId([LANDING, song])).toBe('s1');
    expect(openSongId([LANDING, song, words])).toBe('s1');
    expect(openSongId([LANDING, song, editor])).toBe('s1');
  });

  it('is still inside the song in the chord library and at sign-in', () => {
    expect(openSongId([LANDING, song, editor, { name: 'library' }])).toBe('s1');
    expect(openSongId([LANDING, song, { name: 'ready', songId: 's1' }, { name: 'signIn' }])).toBe(
      's1',
    );
  });

  /* It is only offered from the Chords tab, which is not inside a song. But
     this answer decides whether a blank song is thrown away, so it is not left
     resting on that. */
  it('does not count a chord of your own opened over a song as leaving it', () => {
    expect(openSongId([LANDING, song, editor, library, myChord])).toBe('s1');
    expect(openSongId([LANDING, library, myChord])).toBeNull();
  });

  it('has left once a browsing screen is on top, whatever is underneath', () => {
    expect(openSongId([LANDING])).toBeNull();
    expect(openSongId([LANDING, song, { name: 'songs' }])).toBeNull();
    expect(openSongId([LANDING, { name: 'library' }])).toBeNull();
    expect(openSongId([LANDING, song, other])).toBe('s2');
  });
});

describe('creating a song', () => {
  const name: Route = { name: 'create', songId: 's1', step: 'name' };
  const wordsStep: Route = { name: 'create', songId: 's1', step: 'words' };
  const chordsStep: Route = { name: 'create', songId: 's1', step: 'chords' };
  const picker: Route = { name: 'addChords', songId: 's1' };
  const songs: Route = { name: 'songs' };

  it('reads an unknown step as the first', () => {
    expect(fromHash('#/song/s1/create/whatever')).toEqual(name);
    expect(fromHash('#/song/s1/create')).toEqual(name);
  });

  it('is inside the song at every step, so a half-made song is not thrown away', () => {
    expect(openSongId([LANDING, songs, name])).toBe('s1');
    expect(openSongId([LANDING, songs, name, wordsStep, chordsStep, editor])).toBe('s1');
    expect(openSongId([LANDING, song, picker, editor])).toBe('s1');
  });

  it('ends with the song playing over its own screen, the steps gone', () => {
    expect(afterCreate([LANDING, songs, name, wordsStep, chordsStep], 's1')).toEqual([
      LANDING,
      songs,
      song,
      { name: 'fullScreen', songId: 's1' },
    ]);
  });

  it("leaves another song's screens where they are", () => {
    expect(afterCreate([LANDING, other, name, wordsStep, chordsStep], 's1')).toEqual([
      LANDING,
      other,
      song,
      { name: 'fullScreen', songId: 's1' },
    ]);
  });
});

describe('where the chord editor goes when it is done', () => {
  const chordsStep: Route = { name: 'create', songId: 's1', step: 'chords' };
  const picker: Route = { name: 'addChords', songId: 's1' };

  it('back to the picker that opened it, by a pop', () => {
    const fromPicker = [LANDING, song, picker, editor];
    expect(chordEditorReturn(fromPicker, 's1')).toEqual(picker);
    expect(replaceTop(fromPicker, chordEditorReturn(fromPicker, 's1'))).toEqual([
      LANDING,
      song,
      picker,
    ]);
    const fromStep = [LANDING, chordsStep, editor];
    expect(chordEditorReturn(fromStep, 's1')).toEqual(chordsStep);
  });

  it('to the song when it was opened from the song', () => {
    expect(chordEditorReturn([LANDING, song, editor], 's1')).toEqual(song);
  });

  it('to the song, not a picker for some other song', () => {
    const elsewhere: Route = { name: 'addChords', songId: 's2' };
    expect(chordEditorReturn([LANDING, elsewhere, editor], 's1')).toEqual(song);
  });
});

describe('moving between the steps of creating a song', () => {
  const name: Route = { name: 'create', songId: 's1', step: 'name' };
  const wordsStep: Route = { name: 'create', songId: 's1', step: 'words' };
  const chordsStep: Route = { name: 'create', songId: 's1', step: 'chords' };
  const songs: Route = { name: 'songs' };

  it('goes back by popping to the step, as Back would', () => {
    expect(toCreateStep([LANDING, songs, name, wordsStep, chordsStep], 's1', 'name')).toEqual([
      LANDING,
      songs,
      name,
    ]);
    expect(toCreateStep([LANDING, songs, name, wordsStep, chordsStep], 's1', 'words')).toEqual([
      LANDING,
      songs,
      name,
      wordsStep,
    ]);
  });

  it('goes forward by pushing every step in between, so Back walks through them', () => {
    expect(toCreateStep([LANDING, songs, name], 's1', 'chords')).toEqual([
      LANDING,
      songs,
      name,
      wordsStep,
      chordsStep,
    ]);
  });

  it('stays put on the step it is on', () => {
    const stack = [LANDING, songs, name, wordsStep];
    expect(toCreateStep(stack, 's1', 'words')).toEqual(stack);
  });
});
