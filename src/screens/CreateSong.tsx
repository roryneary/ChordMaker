import { useEffect, useRef } from 'react';
import {
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowRight,
  ArrowsOutSimple,
  CaretLeft,
  ClipboardText,
  Eraser,
} from '@phosphor-icons/react';
import ChordPicker from '../components/ChordPicker';
import CreateSteps from '../components/CreateSteps';
import SavedLine from '../components/SavedLine';
import LyricBlock from '../components/lyric/LyricBlock';
import { useIsDesktop } from '../components/shell/useBreakpoint';
import { useLyricPaste } from '../hooks/useLyricPaste';
import type { CreateStep } from '../app/routes';
import { reachableStep, stepDone } from '../lib/createSong';
import { lineCount } from '../lib/lyric';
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
  onTitle: (title: string) => void;
  onArtist: (artist: string) => void;
  onLyric: (lyric: string) => void;
  onAddChord: (spec: ChordSpec) => void;
  onRemoveChord: (chordId: string) => void;
  onDraw: () => void;
  /** To the next step: pushed, so Back comes back to this one. */
  onNext: (step: CreateStep) => void;
  onBack: () => void;
  /** A step from the progress bar: back to check one, or forward again. */
  onStep: (step: CreateStep) => void;
  /** The last step's button: the song, playing. */
  onFinish: () => void;
}

/**
 * Creating a song, in the order a player has things to hand: what it is
 * called and who plays it, then the words, then the chords. A progress bar
 * says how far along you are.
 *
 * The name and the words are required — Rory's call, 2026-12-15: a song here
 * is a lyric sheet with chords over it. The artist is not. There is no step
 * for dropping chords onto words: the reading view shows the chords on their
 * own when none are placed, and placing them stays on the song screen for
 * whoever wants it.
 */
export default function CreateSong({
  song,
  step,
  mine,
  nameOf,
  sync,
  onTitle,
  onArtist,
  onLyric,
  onAddChord,
  onRemoveChord,
  onDraw,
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

     And when this step appeared. A double click (or double tap) on "Next" lands its
     second half on the same spot, which by then is the next step's button —
     and on the words step that skipped the chords altogether. So a press in
     the first moment of a step is not taken as meant for it. */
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

  /* Any step whose steps before it are done can be gone to from the bar:
     back to check the name or the words, or on again. */
  const steps = (
    <CreateSteps
      step={step}
      canGo={(s) => reachableStep(song, s) === s}
      done={(s) => (s === 'chords' ? song.chords.length > 0 : stepDone(song, s))}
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

  /** The one button at the foot, and what it says when it cannot be pressed yet. */
  const action = (label: string, go: () => void, blocked: string | null) => (
    /* Keyed by step: one button reused across steps would take a double
       click's second half as a press of the next step's button, and skip it. */
    <div key={step} className="editor-action create-action">
      {blocked && (
        <p className="action-hint" role="status">
          {blocked}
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
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );

  if (step === 'name') {
    return (
      <div className="editor create">
        {bar}
        {steps}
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
        </form>
        {action('Next: the words', () => onNext('words'), named ? null : 'Give the song a name to carry on.')}
      </div>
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
    return (
      <div className="editor create">
        {bar}
        {steps}
        {isDesktop ? (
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
        )}
        {action('Next: the chords', () => onNext('chords'), worded ? null : 'Paste the words to carry on.')}
      </div>
    );
  }

  const n = song.chords.length;
  return (
    <div className="editor create">
      {bar}
      {steps}
      <div className="editor-body create-body create-chords">
        <h1 className="display-sm" ref={headRef} tabIndex={-1}>
          Which chords?
        </h1>
        <p className="editor-hint">Tap the ones the song uses. Tap again to take one out.</p>
        <ChordPicker
          song={song}
          mine={mine}
          onAdd={onAddChord}
          onRemove={onRemoveChord}
          onDraw={onDraw}
        />
      </div>
      <div key={step} className="editor-action create-action">
        {n === 0 && (
          <p className="action-hint" role="status">
            No chords yet. You can add them later from the song.
          </p>
        )}
        <div className="editor-actions">
          {backButton}
          <button
            type="button"
            className="btn-primary btn-block create-next"
            onClick={settled(onFinish)}
          >
            <ArrowsOutSimple size={16} />
            {n ? `Play it · ${n} chord${n === 1 ? '' : 's'}` : 'Play it'}
          </button>
        </div>
      </div>
    </div>
  );
}
