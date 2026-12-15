import { type ReactNode, useEffect, useRef } from 'react';
import {
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowRight,
  ArrowsOutSimple,
  CaretLeft,
  ClipboardText,
  Eraser,
  PencilSimple,
  Plus,
} from '@phosphor-icons/react';
import CapoChip, { capoLabel } from '../components/CapoChip';
import ChordDiagram from '../components/ChordDiagram';
import ChordPicker from '../components/ChordPicker';
import CreateSteps from '../components/CreateSteps';
import SavedLine from '../components/SavedLine';
import SongNotes, { type NoteHandlers } from '../components/SongNotes';
import SongVideos, { type VideoHandlers } from '../components/SongVideos';
import LyricBlock from '../components/lyric/LyricBlock';
import { useIsDesktop } from '../components/shell/useBreakpoint';
import { useLyricPaste } from '../hooks/useLyricPaste';
import { CREATE_STEPS, type CreateStep } from '../app/routes';
import { STEP_LABELS, ownChords, reachableStep, stepFilled } from '../lib/createSong';
import { lineCount } from '../lib/lyric';
import { NOTE_KIND_LABEL } from '../lib/notes';
import { MAX_ARTIST_CHARS, MAX_TITLE_CHARS, tooBigToSave } from '../lib/sharedSong';
import type { SyncView } from '../lib/syncStatus';
import type { ChordSpec } from '../types/chord';
import type { MyChord } from '../types/myChord';
import type { Song } from '../types/song';

interface Props {
  song: Song;
  step: CreateStep;
  mine: MyChord[];
  nameOf: (chordId: string) => string | null;
  sync: SyncView;
  newId: () => string;
  onTitle: (title: string) => void;
  onArtist: (artist: string) => void;
  onLyric: (lyric: string) => void;
  onAddChord: (spec: ChordSpec) => void;
  onRemoveChord: (chordId: string) => void;
  /** The fretboard, for a new chord of your own. */
  onDraw: () => void;
  /** The fretboard, for one of the song's chords. */
  onEditChord: (chordId: string) => void;
  onCapo: (capo: number | null) => void;
  notesOn: NoteHandlers;
  videosOn: VideoHandlers;
  /** To the next step: pushed, so Back comes back to this one. */
  onNext: (step: CreateStep) => void;
  onBack: () => void;
  /** A step from the progress bar or the review: back to check one, or on again. */
  onStep: (step: CreateStep) => void;
  /** The review's button: the song, playing. */
  onFinish: () => void;
}

const next = (step: CreateStep): CreateStep =>
  CREATE_STEPS[Math.min(CREATE_STEPS.indexOf(step) + 1, CREATE_STEPS.length - 1)];

/**
 * Creating a song, in the order a player has things to hand, one thing a step
 * under a progress bar: the name and who plays it, the words, the chords from
 * the library, any chords the library does not have, how to play it, and a
 * last look over the lot before it plays.
 *
 * The name and the words are required (Rory, 2026-12-15); the steps after
 * them can each be skipped, and filled in later from the song. Drawing a chord
 * by hand is a step of its own rather than a link under the library, so a
 * shape that is not there is asked about, not hidden. There is no step for
 * dropping chords onto words: the reading view shows the chords on their own
 * when none are placed, and placing them stays on the song screen.
 */
export default function CreateSong({
  song,
  step,
  mine,
  nameOf,
  sync,
  newId,
  onTitle,
  onArtist,
  onLyric,
  onAddChord,
  onRemoveChord,
  onDraw,
  onEditChord,
  onCapo,
  notesOn,
  videosOn,
  onNext,
  onBack,
  onStep,
  onFinish,
}: Props) {
  const isDesktop = useIsDesktop();
  const artistRef = useRef<HTMLInputElement>(null);
  const headRef = useRef<HTMLHeadingElement>(null);
  /* A new step is a new page as far as anyone using a keyboard or a screen
     reader is concerned: say so by moving to its heading. The name step has
     its own autofocus, on the field.

     And when this step appeared. A double click (or double tap) on "Next"
     lands its second half on the same spot, which by then is the next step's
     button — and that once skipped a step altogether. So a press in the first
     moment of a step is not taken as meant for it. */
  const shownAt = useRef(0);
  useEffect(() => {
    shownAt.current = performance.now();
    if (step !== 'name') headRef.current?.focus();
  }, [step]);
  const settled = (go: () => void) => () => {
    if (performance.now() - shownAt.current > 450) go();
  };
  const paste = useLyricPaste(song.lyric, onLyric);

  const named = song.title.trim().length > 0;
  const worded = song.lyric.trim().length > 0;
  const lines = worded ? lineCount(song.lyric) : 0;
  const filled = stepFilled(song, step);

  /* Any step whose steps before it are done can be gone to from the bar:
     back to check one, or on again. */
  const steps = (
    <CreateSteps
      step={step}
      canGo={(s) => reachableStep(song, s) === s}
      done={(s) => stepFilled(song, s)}
      onGo={onStep}
    />
  );

  /* Back, beside the step's own button, on every step after the first: the
     arrow at the top does the same, but it is small and a long way from the
     thumb, and checking the step before is something you do as you go. */
  const backButton = step !== 'name' && (
    <button type="button" className="btn-secondary btn-block" onClick={onBack}>
      <ArrowLeft size={16} />
      Back
    </button>
  );

  const bar = (
    <div className="editor-bar create-bar">
      <button type="button" className="icon-btn accent" onClick={onBack} aria-label="Back">
        <CaretLeft size={20} />
      </button>
      <span className="editor-context">
        {step === 'name' || !named ? 'Create a song' : song.title.trim()}
      </span>
      <SavedLine sync={sync} />
    </div>
  );

  /** The step's own button at the foot, Back beside it, and why it cannot be pressed yet. */
  const action = (
    label: ReactNode,
    go: () => void,
    { blocked = null, hint = null }: { blocked?: string | null; hint?: string | null } = {},
  ) => (
    /* Keyed by step, so each step's button is a new one (see `settled`). */
    <div key={step} className="editor-action create-action">
      {(blocked ?? hint) && (
        <p className="action-hint" role="status">
          {blocked ?? hint}
        </p>
      )}
      <div className="editor-actions">
        {backButton}
        <button
          type="button"
          className="btn-primary btn-block create-next"
          disabled={!!blocked}
          onClick={settled(go)}
        >
          {label}
        </button>
      </div>
    </div>
  );

  /** An optional step's button: "Skip" until there is something in it. */
  const onward = () =>
    action(
      filled ? (
        <>
          Next: {STEP_LABELS[next(step)].toLowerCase()}
          <ArrowRight size={16} />
        </>
      ) : (
        <>
          Skip
          <ArrowRight size={16} />
        </>
      ),
      () => onNext(next(step)),
      { hint: filled ? null : 'Nothing here is needed. You can add it later from the song.' },
    );

  const heading = (text: string) => (
    <h1 className="display-sm" ref={headRef} tabIndex={-1}>
      {text}
    </h1>
  );

  const page = (body: ReactNode, foot: ReactNode) => (
    <div className="editor create">
      {bar}
      {steps}
      {body}
      {foot}
    </div>
  );

  if (step === 'name') {
    return page(
      <form
        className="editor-body create-body"
        onSubmit={(e) => {
          e.preventDefault();
          if (named) onNext('words');
        }}
      >
        <h1 className="display-sm">What&apos;s the song called?</h1>
        <input
          className="input name-input"
          value={song.title}
          onChange={(e) => onTitle(e.target.value)}
          /* At mount only, which is exactly when the step is new. */
          autoFocus
          maxLength={MAX_TITLE_CHARS}
          placeholder="The Harbour Lights"
          aria-label="Song name"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="next"
          onKeyDown={(e) => {
            // Enter goes to the artist, not past it: most songs have one.
            if (e.key === 'Enter') {
              e.preventDefault();
              artistRef.current?.focus();
            }
          }}
        />
        <div className="label-row create-artist-label">
          <h2>
            <label htmlFor="create-artist">Who plays it?</label>
          </h2>
          <span>if you know</span>
        </div>
        <input
          id="create-artist"
          ref={artistRef}
          className="input name-input"
          value={song.artist ?? ''}
          onChange={(e) => onArtist(e.target.value)}
          maxLength={MAX_ARTIST_CHARS}
          placeholder="The band, or the singer"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="next"
        />
        {/* Lets Enter in the artist box submit the form, and so move on. */}
        <button type="submit" hidden />
      </form>,
      action(
        <>
          Next: the words
          <ArrowRight size={16} />
        </>,
        () => onNext('words'),
        { blocked: named ? null : 'Give the song a name to carry on.' },
      ),
    );
  }

  if (step === 'words') {
    const problem = paste.pasteError ?? tooBigToSave(song);
    const tidyRow = (paste.blanks > 0 || paste.beforeTidy !== null) && (
      <div className="words-tidy">
        {paste.blanks > 0 && (
          <>
            <span>{`${paste.blanks} blank line${paste.blanks === 1 ? '' : 's'}`}</span>
            <button type="button" className="btn-ghost" onClick={paste.tidy}>
              <Eraser size={15} />
              Remove blank lines
            </button>
          </>
        )}
        {paste.beforeTidy !== null && (
          <button type="button" className="btn-ghost" onClick={paste.untidy}>
            <ArrowCounterClockwise size={15} />
            Put them back
          </button>
        )}
      </div>
    );
    const box = (
      <>
        <div className="label-row label-row-lead">
          <h1 className="create-h" ref={headRef} tabIndex={-1}>
            Paste the words
          </h1>
          <span>{lines ? `${lines} line${lines === 1 ? '' : 's'}` : 'all of them at once'}</span>
          <span className="spacer" />
          <button type="button" className="btn-ghost" onClick={paste.pasteFromClipboard}>
            <ClipboardText size={15} />
            Paste
          </button>
        </div>
        {tidyRow}
        <textarea
          className="input lyric-input"
          value={song.lyric}
          onChange={(e) => paste.edit(e.target.value)}
          placeholder={'The harbour lights are on\n\nand the last boat leaves at nine'}
          aria-label="The words"
          spellCheck={false}
        />
        {problem && <p className="words-error">{problem}</p>}
        <p className="words-note">
          Your line breaks stay as they are. A blank line becomes a gap on the sheet.
        </p>
      </>
    );
    return page(
      isDesktop ? (
        <div className="create-split">
          <section className="words-body create-words">{box}</section>
          <section className="create-preview">
            <p className="micro-label">How it&apos;ll read</p>
            <div className="preview">
              <div className="preview-head">
                <strong>{song.title.trim() || 'Untitled'}</strong>
                {song.artist?.trim() && <span>{song.artist.trim()}</span>}
              </div>
              <LyricBlock
                lyric={song.lyric}
                words={song.words}
                placements={song.placements}
                nameOf={nameOf}
                sizes={{ word: 17, chord: 12.5 }}
              />
              {!worded && <p className="preview-empty">Nothing pasted yet.</p>}
            </div>
          </section>
        </div>
      ) : (
        <div className="editor-body words-body create-body">{box}</div>
      ),
      action(
        <>
          Next: the chords
          <ArrowRight size={16} />
        </>,
        () => onNext('chords'),
        { blocked: worded ? null : 'Paste the words to carry on.' },
      ),
    );
  }

  if (step === 'chords') {
    return page(
      <div className="editor-body create-body create-chords">
        {heading('Which chords?')}
        <p className="editor-hint">
          Tap the ones the song uses; tap again to take one out. Anything the library does not
          have, you draw in the next step.
        </p>
        <ChordPicker
          song={song}
          mine={mine}
          onAdd={onAddChord}
          onRemove={onRemoveChord}
          /* The next step is where drawing happens, so the picker's own way
             there goes to it rather than opening a fretboard on top. */
          onDraw={() => onNext('own')}
        />
      </div>,
      onward(),
    );
  }

  if (step === 'own') {
    const own = ownChords(song);
    return page(
      <div className="editor-body create-body create-chords">
        {heading('Any chords not in the library?')}
        <p className="editor-hint">
          A shape of your own, a different way of playing one, anything the library did not have:
          draw it on the fretboard.
        </p>
        <button type="button" className="create-draw" onClick={onDraw}>
          <Plus size={22} />
          <span>
            <strong>Draw a chord</strong>
            <em>Tap where your fingers go</em>
          </span>
        </button>
        {own.length > 0 && (
          <>
            <p className="section-label">Yours in this song</p>
            <ul className="chord-grid">
              {own.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className="card chord-cell"
                    onClick={() => onEditChord(c.id)}
                    aria-label={`Change ${c.spec.name.trim() || 'this chord'}`}
                  >
                    <strong>{c.spec.name.trim() || '—'}</strong>
                    <ChordDiagram spec={c.spec} />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>,
      onward(),
    );
  }

  if (step === 'play') {
    return page(
      <div className="editor-body create-body">
        {heading('How is it played?')}
        <p className="editor-hint">
          The capo, the strumming or picking pattern, anything you would tell someone playing it,
          and a video of it if there is one.
        </p>
        <div className="label-row">
          <h2>Capo</h2>
          <span>which fret, or none</span>
        </div>
        <div className="create-capo">
          <CapoChip capo={song.capo} onChange={onCapo} />
        </div>
        <div className="label-row">
          <h2>Strumming, picking and notes</h2>
        </div>
        <SongNotes notes={song.notes} words={song.words} on={notesOn} newId={newId} />
        <div className="label-row label-row-videos">
          <h2>Videos</h2>
          <span>see how it is played</span>
        </div>
        <SongVideos videos={song.videos} on={videosOn} />
      </div>,
      onward(),
    );
  }

  /* Review: everything the steps asked, on one page, each part with a way back
     to its step. What you check before it plays. */
  const section = (to: CreateStep, title: string, body: ReactNode) => (
    <section className="review-part">
      <div className="label-row">
        <h2>{title}</h2>
        <span className="spacer" />
        <button
          type="button"
          className="btn-ghost"
          onClick={() => onStep(to)}
          aria-label={`Change ${title.toLowerCase()}`}
        >
          <PencilSimple size={14} />
          Change
        </button>
      </div>
      {body}
    </section>
  );
  const none = (text: string) => <p className="review-none">{text}</p>;
  const preview = song.lyric.split('\n').filter((l) => l.trim()).slice(0, 4);
  const notes = song.notes ?? [];
  const videos = song.videos ?? [];

  return page(
    <div className="editor-body create-body create-review">
      {heading('Check it over')}
      <p className="editor-hint">Everything you have put in. Change anything before it plays.</p>

      {section(
        'name',
        'Name',
        <p className="review-name">
          <strong>{song.title.trim()}</strong>
          {song.artist?.trim() ? <span>{song.artist.trim()}</span> : <em>No artist given</em>}
        </p>,
      )}

      {section(
        'words',
        'Words',
        <div className="review-words">
          {preview.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
          <em>
            {lines} line{lines === 1 ? '' : 's'}
          </em>
        </div>,
      )}

      {section(
        'chords',
        'Chords',
        song.chords.length ? (
          <ul className="chord-grid review-chords">
            {song.chords.map((c) => (
              <li key={c.id}>
                <div className="card chord-cell is-static">
                  <strong>{c.spec.name.trim() || '—'}</strong>
                  <ChordDiagram spec={c.spec} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          none('No chords yet.')
        ),
      )}

      {section(
        'play',
        'How to play',
        <div className="review-play">
          <p>{capoLabel(song.capo)}</p>
          {notes.map((n) => (
            <p key={n.id}>
              <em>{NOTE_KIND_LABEL[n.kind]}</em> {n.text}
            </p>
          ))}
          {videos.length > 0 && (
            <p>
              {videos.length} video{videos.length === 1 ? '' : 's'}
            </p>
          )}
          {notes.length === 0 && videos.length === 0 && none('No notes or videos.')}
        </div>,
      )}
    </div>,
    action(
      <>
        <ArrowsOutSimple size={16} />
        Play it
      </>,
      onFinish,
    ),
  );
}
