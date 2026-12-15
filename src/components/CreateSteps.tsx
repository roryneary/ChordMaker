import { Check } from '@phosphor-icons/react';
import { CREATE_STEPS, type CreateStep } from '../app/routes';
import { STEP_LABELS } from '../lib/createSong';

interface Props {
  step: CreateStep;
  /** Whether a step can be gone to now: every step before it is done. */
  canGo: (step: CreateStep) => boolean;
  /** Whether a step has something in it: ticked, wherever you are. */
  done: (step: CreateStep) => boolean;
  onGo: (step: CreateStep) => void;
}

/**
 * Where you are in creating a song: three steps, the done ones ticked. Any step
 * that can be reached is a button — back to check the name or the words, or
 * forward again — and one that cannot yet (the words, before there is a name)
 * is only a label, so the bar never offers a step it would refuse.
 */
export default function CreateSteps({ step, canGo, done, onGo }: Props) {
  const at = CREATE_STEPS.indexOf(step);
  return (
    <div className="create-progress">
      <ol className="create-steps" aria-label={`Step ${at + 1} of ${CREATE_STEPS.length}`}>
        {CREATE_STEPS.map((s, i) => {
          /* Ticked by what is in it, not by being behind you: back on the name,
             the words you pasted are still done, and still one tap away. */
          const ticked = i !== at && done(s);
          const go = i !== at && canGo(s);
          const state = i === at ? 'is-current' : ticked ? 'is-done' : go ? 'is-open' : '';
          const body = (
            <>
              <span className="create-step-dot">
                {ticked ? <Check size={11} weight="bold" /> : i + 1}
              </span>
              <span className="create-step-label">{STEP_LABELS[s]}</span>
            </>
          );
          return (
            <li key={s} className={state} aria-current={i === at ? 'step' : undefined}>
              {go ? (
                <button
                  type="button"
                  className="create-step-go"
                  onClick={() => onGo(s)}
                  aria-label={`${i < at ? 'Back to' : 'On to'} ${STEP_LABELS[s].toLowerCase()}`}
                >
                  {body}
                </button>
              ) : (
                <span className="create-step-go">{body}</span>
              )}
            </li>
          );
        })}
      </ol>
      {/* On a phone the dots carry no names — six do not fit — so the step you
          are on is said underneath instead. Hidden from screen readers, which
          have the list's own label and the step's heading. */}
      <p className="create-progress-now" aria-hidden>
        Step {at + 1} of {CREATE_STEPS.length} · {STEP_LABELS[step]}
      </p>
    </div>
  );
}
