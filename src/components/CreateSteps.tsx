import { Check } from '@phosphor-icons/react';
import { CREATE_STEPS, type CreateStep } from '../app/routes';

const LABELS: Record<CreateStep, string> = {
  name: 'Name',
  words: 'Words',
  chords: 'Chords',
};

/**
 * Where you are in creating a song: three steps, the done ones ticked. It is a
 * picture of the way through, not a way to jump about — Back and the button at
 * the foot are how you move, so a step that is not yet possible cannot be
 * reached by tapping its name.
 */
export default function CreateSteps({ step }: { step: CreateStep }) {
  const at = CREATE_STEPS.indexOf(step);
  return (
    <ol className="create-steps" aria-label={`Step ${at + 1} of ${CREATE_STEPS.length}`}>
      {CREATE_STEPS.map((s, i) => {
        const state = i < at ? 'is-done' : i === at ? 'is-current' : '';
        return (
          <li key={s} className={state} aria-current={i === at ? 'step' : undefined}>
            <span className="create-step-dot">{i < at ? <Check size={11} weight="bold" /> : i + 1}</span>
            <span className="create-step-label">{LABELS[s]}</span>
          </li>
        );
      })}
    </ol>
  );
}
