import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AppShell, { libraryIsStep } from './components/shell/AppShell';
import AddChords from './screens/AddChords';
import ChordEditor from './screens/ChordEditor';
import CreateSong from './screens/CreateSong';
import FullScreen from './screens/FullScreen';
import Landing from './screens/Landing';
import Library from './screens/Library';
import PlaylistAdd from './screens/PlaylistAdd';
import PlaylistScreen from './screens/PlaylistScreen';
import Playlists from './screens/Playlists';
import Ready from './screens/Ready';
import SongScreen from './screens/SongScreen';
import SharedLibrary from './screens/SharedLibrary';
import SharedSongScreen from './screens/SharedSongScreen';
import SignIn from './screens/SignIn';
import Feedback from './screens/Feedback';
import FeedbackThreadScreen from './screens/FeedbackThread';
import Settings from './screens/Settings';
import Songs from './screens/Songs';
import Splash from './screens/Splash';
import WordsEditor from './screens/WordsEditor';
import {
  type Route,
  afterCreate,
  chordEditorReturn,
  openSongId,
  toCreateStep,
  useRoute,
} from './app/routes';
import { useSplash } from './app/splash';
import { useSongs } from './hooks/useSongs';
import { useRecent } from './hooks/useRecent';
import { useAuth } from './hooks/useAuth';
import { useSharing } from './hooks/useSharing';
import { useSharedUpdates } from './hooks/useSharedUpdates';
import { useMentions } from './hooks/useMentions';
import type { FeedbackAuthor } from './types/feedback';
import { membershipBySong } from './lib/playlists';
import { playOrEdit } from './lib/songSummary';
import { chordInSong } from './lib/chordPicker';
import { chordChanged } from './lib/chordEdits';
import { reachableStep } from './lib/createSong';
import { recentSongs } from './lib/recent';
import { firebaseEnabled } from './lib/firebase';
import { songFromShare } from './lib/sharedSong';
import type { SharedSong } from './types/sharedSong';
import { newId } from './lib/id';
import { chordFilename, chordToPngBlob, downloadBlob } from './lib/exportPng';
import { songFilename, songToPdfBlob } from './lib/exportPdf';
import { chordSheetFilename, songChordsToPngBlob } from './lib/exportChordSheet';
import { type ExportJob, copyPng, shareFile } from './lib/share';
import { ThemeProvider } from './theme/ThemeProvider';
import { PrefsProvider, useLinkPrefs, useOrient } from './hooks/usePrefs';
import type { ChordSpec } from './types/chord';
import type { NoteHandlers } from './components/SongNotes';
import type { VideoHandlers } from './components/SongVideos';
import type { Song } from './types/song';

/** How many recent songs the home screen offers, and the sidebar under its nav. */
const RECENT_SHOWN = 4;

function Router() {
  const { route, stack, go, replace, back, reshape, canGoBack } = useRoute();
  const auth = useAuth();
  const { store, songs, playlists, myChords, current, dispatch, sync } = useSongs(
    auth.account?.uid ?? null,
  );
  const { sharingFor } = useSharing(auth.account, dispatch);
  /* The prefs follow the account. Only a finished account (one with a handle)
     can write its profile document, so that is when they start to sync. */
  useLinkPrefs(auth.signedIn ? (auth.account?.uid ?? null) : null, auth.remotePrefs);
  /* Exports are drawn the player's way round too: what you print or save is
     what you see. */
  const orient = useOrient();
  const { updateFor } = useSharedUpdates(songs, 'songId' in route ? route.songId : null);
  /* Who feedback goes out under, and who has @-ed them. Only a finished
     account: a post is signed with the handle, and the rules check it. */
  const author = useMemo<FeedbackAuthor | null>(
    () =>
      auth.signedIn && auth.account?.handle
        ? {
            uid: auth.account.uid,
            handle: auth.account.handle,
            display: auth.account.display ?? auth.account.handle,
          }
        : null,
    [auth.signedIn, auth.account],
  );
  const { mentions, seen } = useMentions(author?.uid ?? null);
  const openFeedback = useCallback(() => go({ name: 'feedback' }), [go]);
  const [busy, setBusy] = useState<ExportJob | null>(null);
  /* The playlist entry to pick out on arrival, when the way in was a song's
     pill. Not in the route: it describes one arrival, and a hash carrying it
     would pick the row out again on every reload and every Back. */
  const [arriveAt, setArriveAt] = useState<string | null>(null);
  /* A song just added from someone else's link, while signed out. */
  const [keptHere, setKeptHere] = useState<string | null>(null);
  const arrived = useCallback(() => setArriveAt(null), []);
  /* A shape taken from the library, waiting for the editor we came from to
     pick it up. Cleared as soon as the editor is finished with. */
  const [picked, setPicked] = useState<ChordSpec | null>(null);
  /* Both editors clear it on the way out by their own buttons, but the sidebar
     is a way out too, and a shape left waiting would turn up in the next chord
     opened — in either editor, now there are two. */
  const pickInPlay =
    route.name === 'chordEditor' || route.name === 'myChord' || route.name === 'library';
  // Reset while rendering rather than in an effect: nothing draws the stale one.
  if (!pickInPlay && picked) setPicked(null);

  // The route names the song; the store's currentId has to follow it, or the
  // sidebar would highlight one song while the pane shows another.
  const routedSongId = 'songId' in route ? route.songId : null;
  useEffect(() => {
    if (routedSongId && routedSongId !== store.currentId) {
      dispatch({ type: 'OPEN_SONG', id: routedSongId });
    }
  }, [routedSongId, store.currentId, dispatch]);

  /* Opening a song, to write it or to play it, is what makes it recent. Kept
     beside the store rather than in the song: see `lib/recent.ts`. */
  const { recent, opened } = useRecent();
  useEffect(() => {
    if (routedSongId) opened(routedSongId);
  }, [routedSongId, opened]);
  const recentlyOpened = useMemo(() => recentSongs(songs, recent, RECENT_SHOWN), [songs, recent]);

  /* An account without a handle is a half-finished sign-in: nothing can be
     shared from it, because a shared song names its sender. So the claim step
     follows the user until it is done, wherever they landed. */
  useEffect(() => {
    if (auth.needsHandle && route.name !== 'signIn') go({ name: 'signIn' });
  }, [auth.needsHandle, route.name, go]);

  /* The song being deleted from its own screen. The route still names it once
     it is gone, and a song route with no song falls back to whichever song is
     current — so without this, deleting a song would quietly show you another
     one. Watched rather than done on the tap, because a shared song's delete
     waits on the database and may be refused, in which case we stay put. */
  const [leavingId, setLeavingId] = useState<string | null>(null);
  useEffect(() => {
    // Never cleared: once the route has moved on it can no longer match.
    if (!leavingId || routedSongId !== leavingId) return;
    if (!songs.some((s) => s.id === leavingId)) replace({ name: 'songs' });
  }, [leavingId, songs, routedSongId, replace]);

  /* Walking out of a song that still has nothing in it throws it away — the
     rule is the reducer's (DISCARD_IF_BLANK); this only says when. */
  const openId = openSongId(stack);
  const wasOpen = useRef<string | null>(null);
  useEffect(() => {
    const left = wasOpen.current;
    wasOpen.current = openId;
    if (left && left !== openId) dispatch({ type: 'DISCARD_IF_BLANK', id: left });
  }, [openId, dispatch]);

  const songFor = (id: string | null): Song | null => songs.find((s) => s.id === id) ?? null;

  /* How to play a song — its notes and videos — changed from the song screen
     and from creating it, so both say the same thing to the reducer. */
  const notesFor = (songId: string): NoteHandlers => ({
    onAdd: (note) => dispatch({ type: 'ADD_NOTE', id: songId, note }),
    onUpdate: (noteId, text, kind) =>
      dispatch({ type: 'UPDATE_NOTE', id: songId, noteId, text, kind }),
    onRemove: (noteId) => dispatch({ type: 'REMOVE_NOTE', id: songId, noteId }),
  });
  const videosFor = (songId: string): VideoHandlers => ({
    onAdd: (url, label) =>
      dispatch({ type: 'ADD_VIDEO', id: songId, videoId: newId(), url, label }),
    onLabel: (videoId, label) => dispatch({ type: 'LABEL_VIDEO', id: songId, videoId, label }),
    onRemove: (videoId) => dispatch({ type: 'REMOVE_VIDEO', id: songId, videoId }),
  });

  /** Chord names live on the chord, so a placement only carries its id. */
  const namerFor = useCallback(
    (song: Song) => (chordId: string) =>
      song.chords.find((c) => c.id === chordId)?.spec.name.trim() || null,
    [],
  );

  /**
   * "Create a song": three steps, name and artist, the words, the chords, and
   * then it plays (`CreateSong`, and ROADMAP "Creating a song"). It used to
   * land on the song screen with everything on offer at once; Rory wanted it
   * in the order a player has things to hand, one thing at a time.
   */
  const createSong = useCallback(() => {
    // The id is minted here rather than in the reducer so we can navigate to
    // the song we just created.
    const id = newId();
    dispatch({ type: 'CREATE_SONG', title: '', id });
    go({ name: 'create', songId: id, step: 'name' });
  }, [dispatch, go]);

  /**
   * Opening a song plays it: the reading view, with Edit one tap on. A song
   * with nothing to read yet opens to be filled in instead (`playOrEdit`).
   * Every list that opens a song comes through here; starting a song, and
   * coming back from its editors, go straight to the song screen as before.
   */
  const openSong = useCallback(
    (songId: string) => {
      const song = songs.find((s) => s.id === songId);
      const where = song && playOrEdit(song) === 'play' ? 'fullScreen' : 'song';
      go({ name: where, songId });
    },
    [songs, go],
  );

  /**
   * "Keep this song". The copy is made here and is theirs from this line on —
   * a new id, in this library, with or without an account. `replace`, so Back
   * from their new song does not return to an offer they have already taken.
   */
  const keepShared = useCallback(
    (shared: SharedSong) => {
      const id = newId();
      dispatch({ type: 'ADOPT_SONG', song: songFromShare(shared, id) });
      /* Still playing, now their own copy. Signed out, it lives on this
         device only, which is worth saying once — `keptHere` is that one
         arrival, like `arriveAt`, and not in the route. */
      setKeptHere(id);
      replace({ name: 'fullScreen', songId: id });
    },
    [dispatch, replace],
  );

  /** One export at a time, its failure logged rather than thrown at the screen. */
  const run = useCallback((job: ExportJob, work: () => Promise<void>) => {
    setBusy(job);
    work()
      .catch((err) => console.error(err))
      .finally(() => setBusy(null));
  }, []);

  const print = useCallback(
    (song: Song) =>
      run('print', async () => {
        const blob = await songToPdfBlob(song, namerFor(song), orient);
        downloadBlob(blob, songFilename(song.title));
      }),
    [run, namerFor, orient],
  );

  const saveChordsImage = useCallback(
    (song: Song) =>
      run('image', async () => {
        downloadBlob(await songChordsToPngBlob(song, orient), chordSheetFilename(song.title));
      }),
    [run, orient],
  );

  /** The phone's share sheet, which is the short way into a chat. */
  const shareChords = useCallback(
    (song: Song) =>
      run('share', async () => {
        const blob = await songChordsToPngBlob(song, orient);
        const file = new File([blob], chordSheetFilename(song.title), { type: 'image/png' });
        const outcome = await shareFile(file, song.title.trim() || 'Chords');
        // Refused after all: the picture is made, so hand it over the other way.
        if (outcome === 'unsupported') downloadBlob(blob, file.name);
      }),
    [run, orient],
  );

  /* The same three, for one shape: what the Chords tab offers on a chord. */
  const saveChordImage = useCallback(
    (spec: ChordSpec) =>
      run('image', async () => {
        downloadBlob(await chordToPngBlob(spec, orient), chordFilename(spec.name));
      }),
    [run, orient],
  );
  const shareChord = useCallback(
    (spec: ChordSpec) =>
      run('share', async () => {
        const blob = await chordToPngBlob(spec, orient);
        const file = new File([blob], chordFilename(spec.name), { type: 'image/png' });
        const outcome = await shareFile(file, spec.name.trim() || 'Chord');
        if (outcome === 'unsupported') downloadBlob(blob, file.name);
      }),
    [run, orient],
  );
  const copyChord = useCallback(
    // The promise, not the picture — see copyPng for why that matters to Safari.
    (spec: ChordSpec) => run('copy', () => copyPng(chordToPngBlob(spec, orient))),
    [run, orient],
  );

  const copyChords = useCallback(
    // The promise, not the picture — see copyPng for why that matters to Safari.
    (song: Song) => run('copy', () => copyPng(songChordsToPngBlob(song, orient))),
    [run, orient],
  );

  const landing = (
    <Landing
      recent={recentlyOpened}
      songCount={songs.length}
      onStart={createSong}
      onResume={openSong}
      onAllSongs={() => go({ name: 'songs' })}
      onFindShared={() => go({ name: 'shared' })}
      mentions={mentions}
      /* Straight to the thread when that is all there is; to the list,
         where each waits by name, when there is more than one. */
      onOpenMentions={() => {
        const threads = new Set(mentions.map((m) => m.threadId));
        if (threads.size === 1) go({ name: 'feedbackThread', threadId: mentions[0].threadId });
        else go({ name: 'feedback' });
      }}
      /* Offered to someone with no songs here, who may have plenty elsewhere. */
      onSignIn={firebaseEnabled && !auth.user ? () => go({ name: 'signIn' }) : undefined}
    />
  );

  /* Also what a playlist route falls back to, as `landing` is for a song's:
     the playlist was deleted, or the link names one this device never had. */
  const allPlaylists = (
    <Playlists
      playlists={playlists}
      songs={songs}
      onOpen={(playlistId) => {
        setArriveAt(null);
        go({ name: 'playlist', playlistId });
      }}
      onCreate={(name) => {
        // Minted here, like a song's, so we can go straight into it.
        const id = newId();
        dispatch({ type: 'CREATE_PLAYLIST', name, id });
        setArriveAt(null);
        go({ name: 'playlist', playlistId: id });
      }}
    />
  );

  /* Also what a `myChord` route falls back to, as `allPlaylists` is for a
     playlist's: the chord was deleted, or the link names one never kept here. */
  const library = () => {
    // A step when there is an editor underneath to hand a shape back to;
    // otherwise a place, where chords are made, opened and sent. That includes
    // the desktop sidebar's way in from a song screen: only an editor
    // underneath withholds it, since that would be one editor on another.
    const from = stack[stack.length - 2];
    const forEditor = from?.name === 'chordEditor' || from?.name === 'myChord';
    return (
      <Library
        mine={myChords}
        /* Back belongs to the library-as-step. Reached from the Chords tab
           it is a destination, the tab bar is the way out, and a Back
           button there only ever lands you on the home page. */
        onBack={libraryIsStep(from) && canGoBack ? back : undefined}
        onPick={
          forEditor
            ? (spec) => {
                setPicked(spec);
                back();
              }
            : undefined
        }
        place={
          forEditor
            ? undefined
            : {
                onMake: () => go({ name: 'myChord', chordId: null }),
                onEditMine: (chordId) => go({ name: 'myChord', chordId }),
                onDeleteMine: (chordId) => dispatch({ type: 'DELETE_MY_CHORD', id: chordId }),
                busy,
                onShare: shareChord,
                onSaveImage: saveChordImage,
                onCopy: copyChord,
              }
        }
      />
    );
  };

  const screen = () => {
    switch (route.name) {
      case 'landing':
        return landing;

      case 'songs':
        return (
          <Songs
            songs={songs}
            playlists={playlists}
            onPlay={(songId) => go({ name: 'fullScreen', songId })}
            onShare={(songId) => go({ name: 'ready', songId })}
            onEdit={(songId) => go({ name: 'song', songId })}
            onOpenPlaylist={({ playlistId, itemId }) => {
              setArriveAt(itemId);
              go({ name: 'playlist', playlistId });
            }}
            onAddToPlaylist={(id, songId) =>
              dispatch({ type: 'ADD_TO_PLAYLIST', id, songIds: [songId] })
            }
            onCreatePlaylist={(name, songId) =>
              dispatch({ type: 'CREATE_PLAYLIST', name, songIds: [songId] })
            }
            onStart={createSong}
            onFindShared={() => go({ name: 'shared' })}
            updateFor={updateFor}
            sharingFor={sharingFor}
            onSignIn={() => go({ name: 'signIn' })}
            onSettings={() => go({ name: 'settings' })}
          />
        );

      case 'playlists':
        return allPlaylists;

      case 'playlist': {
        const playlist = playlists.find((p) => p.id === route.playlistId);
        // Deleted, or a link to one this device has never had.
        if (!playlist) return allPlaylists;
        return (
          <PlaylistScreen
            key={playlist.id}
            playlist={playlist}
            playlists={playlists}
            songs={songs}
            arriveAt={arriveAt}
            onArrived={arrived}
            onBack={canGoBack ? back : undefined}
            onOpenSong={openSong}
            onAddSongs={() => go({ name: 'playlistAdd', playlistId: playlist.id })}
            onRename={(name) => dispatch({ type: 'RENAME_PLAYLIST', id: playlist.id, name })}
            onDelete={() => {
              dispatch({ type: 'DELETE_PLAYLIST', id: playlist.id });
              replace({ name: 'playlists' });
            }}
            onMove={(itemId, to) =>
              dispatch({ type: 'MOVE_PLAYLIST_ITEM', id: playlist.id, itemId, to })
            }
            onRemove={(itemId) =>
              dispatch({ type: 'REMOVE_FROM_PLAYLIST', id: playlist.id, itemId })
            }
          />
        );
      }

      case 'playlistAdd': {
        const playlist = playlists.find((p) => p.id === route.playlistId);
        if (!playlist) return allPlaylists;
        return (
          <PlaylistAdd
            playlist={playlist}
            songs={songs}
            onAdd={(songIds) => {
              dispatch({ type: 'ADD_TO_PLAYLIST', id: playlist.id, songIds });
              back();
            }}
            onBack={back}
          />
        );
      }

      case 'signIn':
        return (
          <SignIn
            needsHandle={auth.needsHandle}
            account={auth.account}
            sync={sync}
            onSignOut={auth.signOut}
            songCount={songs.length}
            /* `replace`: Back from Songs should not land on the account again. */
            onOpenSongs={() => replace({ name: 'songs' })}
            onSettings={() => go({ name: 'settings' })}
            onFeedback={openFeedback}
            mentionCount={mentions.length}
            suggestFrom={auth.user?.displayName ?? auth.user?.email ?? null}
            onClaim={auth.claimHandle}
            onDone={back}
            onCancel={back}
          />
        );

      case 'feedback':
        return (
          <Feedback
            author={author}
            mentions={mentions}
            onOpen={(threadId) => go({ name: 'feedbackThread', threadId })}
            onSignIn={() => go({ name: 'signIn' })}
          />
        );

      case 'feedbackThread':
        return (
          <FeedbackThreadScreen
            key={route.threadId}
            threadId={route.threadId}
            author={author}
            mentions={mentions}
            onSeen={seen}
            onSignIn={() => go({ name: 'signIn' })}
            /* A notice on Home can open a thread directly; Back from it
               should still leave, not strand you with no way out. */
            onBack={canGoBack ? back : openFeedback}
          />
        );

      case 'settings':
        return (
          <Settings
            signedIn={auth.signedIn}
            onBack={canGoBack ? back : undefined}
            onSignIn={() => go({ name: 'signIn' })}
          />
        );

      case 'library':
        return library();

      case 'myChord': {
        const editing = myChords.find((c) => c.id === route.chordId) ?? null;
        // Deleted, or a link to one this device has never had.
        if (route.chordId && !editing) return library();
        const toLibrary = () => {
          setPicked(null);
          // `replace`, which pops onto the library underneath when there is one.
          replace({ name: 'library' });
        };
        return (
          <ChordEditor
            key={`mine:${route.chordId ?? 'new'}`}
            where={editing ? 'One of my chords' : 'A chord of your own'}
            initial={picked ?? editing?.spec ?? null}
            saved={editing?.spec ?? null}
            mine={myChords}
            target={{ kind: 'mine', id: editing?.id ?? null }}
            onBrowseAll={() => go({ name: 'library' })}
            onCancel={toLibrary}
            onSave={(spec) => {
              if (editing) dispatch({ type: 'UPDATE_MY_CHORD', id: editing.id, spec });
              else dispatch({ type: 'KEEP_CHORD', spec });
              toLibrary();
            }}
          />
        );
      }

      case 'chordEditor': {
        const song = songFor(route.songId);
        if (!song) return landing;
        const editing = song.chords.find((c) => c.id === route.chordId) ?? null;
        const title = song.title.trim();
        const adding = title ? `Adding to ${title}` : 'Adding a chord';
        /* Back to the picker it was opened from ("Draw your own"), or to the
           song; a pop either way, by `replaceTop`. */
        const done = chordEditorReturn(stack, song.id);
        return (
          <ChordEditor
            /* Keyed, as the one above is: both sit at the same place in the
               tree, and a hop between them by hash would carry one chord's
               typed name into the other. */
            key={`song:${song.id}:${route.chordId ?? 'new'}`}
            where={song.chords.length > 0 ? `${adding} · ${song.chords.length} in` : adding}
            initial={picked ?? editing?.spec ?? null}
            saved={editing?.spec ?? null}
            mine={myChords}
            target={{ kind: 'song', keepByDefault: !editing }}
            onBrowseAll={() => go({ name: 'library' })}
            library={done.name === 'song'}
            /* Only a clash the edit makes: a song from before chords were
               held once can have two of the same, and the one opened must
               still save unchanged, to tick "Keep in My chords" say. */
            clash={(spec) =>
              editing && !chordChanged(spec, editing.spec)
                ? null
                : chordInSong(song, spec, editing?.id)?.spec.name.trim() || null
            }
            onCancel={() => {
              setPicked(null);
              replace(done);
            }}
            onSave={(spec, keep) => {
              setPicked(null);
              if (editing) {
                dispatch({ type: 'UPDATE_CHORD', id: song.id, chordId: editing.id, spec });
              } else {
                dispatch({ type: 'ADD_CHORD', id: song.id, spec });
              }
              // A copy, the other way: the song's chord and the kept one are
              // separate from here on. The reducer refuses what cannot be kept.
              if (keep) dispatch({ type: 'KEEP_CHORD', spec });
              replace(done);
            }}
          />
        );
      }

      case 'words': {
        const song = songFor(route.songId) ?? current;
        if (!song) return landing;
        return (
          <WordsEditor
            song={song}
            nameOf={namerFor(song)}
            sync={sync}
            onChange={(lyric) => dispatch({ type: 'SET_LYRIC', id: song.id, lyric })}
            onTitle={(title) => dispatch({ type: 'SET_TITLE', id: song.id, title })}
            onArtist={(artist) => dispatch({ type: 'SET_ARTIST', id: song.id, artist })}
            /* Finishing the words is a step forward when the song is new, so
               the editor stays underneath and its Back arrow can reach it. Come
               here from the song itself and it is a return trip instead. */
            onDone={() => {
              const under = stack[stack.length - 2];
              if (under?.name === 'song' && under.songId === song.id) back();
              else go({ name: 'song', songId: song.id });
            }}
            onBack={back}
          />
        );
      }

      case 'create': {
        const song = songFor(route.songId);
        if (!song) return landing;
        return (
          <CreateSong
            key={song.id}
            song={song}
            /* A reload or a link can land past a required step; it goes back. */
            step={reachableStep(song, route.step)}
            mine={myChords}
            nameOf={namerFor(song)}
            sync={sync}
            newId={newId}
            onTitle={(title) => dispatch({ type: 'SET_TITLE', id: song.id, title })}
            onArtist={(artist) => dispatch({ type: 'SET_ARTIST', id: song.id, artist })}
            onEditChord={(chordId) => go({ name: 'chordEditor', songId: song.id, chordId })}
            onCapo={(capo) => dispatch({ type: 'SET_CAPO', id: song.id, capo })}
            notesOn={notesFor(song.id)}
            videosOn={videosFor(song.id)}
            onLyric={(lyric) => dispatch({ type: 'SET_LYRIC', id: song.id, lyric })}
            onAddChord={(spec) => dispatch({ type: 'ADD_CHORD', id: song.id, spec })}
            onRemoveChord={(chordId) => dispatch({ type: 'REMOVE_CHORD', id: song.id, chordId })}
            onDraw={() => go({ name: 'chordEditor', songId: song.id, chordId: null })}
            onNext={(step) => go({ name: 'create', songId: song.id, step })}
            onBack={back}
            onStep={(step) => reshape((s) => toCreateStep(s, song.id, step))}
            onFinish={() => reshape((s) => afterCreate(s, song.id))}
          />
        );
      }

      case 'addChords': {
        const song = songFor(route.songId);
        if (!song) return landing;
        return (
          <AddChords
            song={song}
            mine={myChords}
            onAdd={(spec) => dispatch({ type: 'ADD_CHORD', id: song.id, spec })}
            onRemove={(chordId) => dispatch({ type: 'REMOVE_CHORD', id: song.id, chordId })}
            onDraw={() => go({ name: 'chordEditor', songId: song.id, chordId: null })}
            /* Back to the song, which is underneath, unless a reload or a
               link put this on top of the home page instead. */
            onDone={() => {
              const under = stack[stack.length - 2];
              if (under?.name === 'song' && under.songId === song.id) back();
              else replace({ name: 'song', songId: song.id });
            }}
          />
        );
      }

      case 'fullScreen': {
        const song = songFor(route.songId) ?? current;
        if (!song) return landing;
        // Exit returns to the previous screen, not to the landing page.
        const nudge = keptHere === song.id && firebaseEnabled && !auth.user;
        return (
          <FullScreen
            song={song}
            nameOf={namerFor(song)}
            onExit={back}
            /* Never a wall: the song is already theirs, on this device. */
            action={
              nudge ? (
                <div className="kept-nudge" role="status">
                  <p>Added to your songs on this device. Sign in to have it on every device.</p>
                  <span>
                    <button type="button" className="btn-ghost" onClick={() => setKeptHere(null)}>
                      Not now
                    </button>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => {
                        setKeptHere(null);
                        go({ name: 'signIn' });
                      }}
                    >
                      Sign in
                    </button>
                  </span>
                </div>
              ) : undefined
            }
            /* Pushed, so Back from the song screen comes back to playing —
               unless the song screen is what is underneath already. */
            onEdit={() => {
              const under = stack[stack.length - 2];
              if (under?.name === 'song' && under.songId === song.id) back();
              else go({ name: 'song', songId: song.id });
            }}
          />
        );
      }

      case 'ready': {
        const song = songFor(route.songId) ?? current;
        if (!song) return landing;
        return (
          <Ready
            song={song}
            nameOf={namerFor(song)}
            busy={busy}
            onPrint={() => print(song)}
            onShareChords={() => shareChords(song)}
            onSaveChordsImage={() => saveChordsImage(song)}
            onCopyChords={() => copyChords(song)}
            onCapo={(capo) => dispatch({ type: 'SET_CAPO', id: song.id, capo })}
            sharing={{ ...sharingFor(song), onSignIn: () => go({ name: 'signIn' }) }}
            onClose={back}
          />
        );
      }

      case 'sharedSong':
        return (
          <SharedSongScreen
            key={route.shareId}
            shareId={route.shareId}
            songs={songs}
            onKeep={keepShared}
            onOpenSong={(songId) => replace({ name: 'fullScreen', songId })}
            onBack={back}
          />
        );

      case 'shared':
        return (
          <SharedLibrary
            signedIn={auth.signedIn}
            songs={songs}
            onOpen={(shareId) => go({ name: 'sharedSong', shareId })}
            onSignIn={() => go({ name: 'signIn' })}
          />
        );

      case 'song': {
        const song = songFor(route.songId) ?? current;
        if (!song) return landing;
        return (
          <SongScreen
            song={song}
            nameOf={namerFor(song)}
            sync={sync}
            onBack={back}
            onAddChord={() => go({ name: 'addChords', songId: song.id })}
            onEditChord={(chordId) => go({ name: 'chordEditor', songId: song.id, chordId })}
            onEditWords={() => go({ name: 'words', songId: song.id })}
            onFullScreen={() => go({ name: 'fullScreen', songId: song.id })}
            onReady={() => go({ name: 'ready', songId: song.id })}
            onCapo={(capo) => dispatch({ type: 'SET_CAPO', id: song.id, capo })}
            onTitle={(title) => dispatch({ type: 'SET_TITLE', id: song.id, title })}
            onArtist={(artist) => dispatch({ type: 'SET_ARTIST', id: song.id, artist })}
            onPlace={(wordId, chordId) =>
              dispatch({ type: 'PLACE_CHORD', id: song.id, wordId, chordId })
            }
            onMoveChord={(chordId, to) =>
              dispatch({ type: 'REORDER_CHORD', id: song.id, chordId, to })
            }
            onOrderAsPlayed={() => dispatch({ type: 'ORDER_CHORDS_AS_PLAYED', id: song.id })}
            notesOn={notesFor(song.id)}
            onNotNeeded={(detail, notNeeded) =>
              dispatch({ type: 'SET_NOT_NEEDED', id: song.id, detail, notNeeded })
            }
            videosOn={videosFor(song.id)}
            update={updateFor(song)}
            onReplaceMine={(shared) =>
              dispatch({ type: 'REPLACE_FROM_SHARE', id: song.id, shared })
            }
            /* Mine goes its own way first, then theirs arrives beside it. The
               player stays where they are: they chose to keep this one, and
               the new one is at the top of Songs when they want it. */
            onKeepMine={(shared) => {
              dispatch({ type: 'STOP_FOLLOWING', id: song.id });
              dispatch({ type: 'ADOPT_SONG', song: songFromShare(shared, newId()) });
            }}
            sharing={sharingFor(song)}
            memberships={membershipBySong(playlists).get(song.id) ?? []}
            onDelete={() => {
              setLeavingId(song.id);
              sharingFor(song).onDelete();
            }}
          />
        );
      }
    }
  };

  const onGo = useCallback((next: Route) => go(next), [go]);

  return (
    <AppShell
      account={auth.account}
      sync={sync}
      onAccount={() => go({ name: 'signIn' })}
      onSignOut={auth.signOut}
      route={route}
      previous={stack[stack.length - 2]}
      songs={songs}
      recent={recentlyOpened}
      playlistCount={playlists.length}
      myChordCount={myChords.length}
      mentionCount={mentions.length}
      currentId={store.currentId}
      onGo={onGo}
      onOpenSong={openSong}
    >
      {screen()}
    </AppShell>
  );
}

export default function App() {
  const { phase, skip } = useSplash();

  return (
    <ThemeProvider>
      <PrefsProvider>
        {/* The app is mounted and laid out from the first frame, behind the
            splash rather than after it: a crossfade needs both halves moving at
            once, and a home screen that only began rendering when the splash
            left would arrive a beat late. */}
        <div className={`app-root${phase === 'hold' ? ' is-veiled' : ''}`}>
          <Router />
        </div>
        {phase !== 'gone' && <Splash leaving={phase !== 'hold'} onSkip={skip} />}
      </PrefsProvider>
    </ThemeProvider>
  );
}
