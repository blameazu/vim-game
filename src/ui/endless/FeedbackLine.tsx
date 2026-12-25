import { CodeText } from '../CodeText';
import { label, t, type Feedback } from './shared';

export interface FeedbackLineProps {
  /** Why the last key did nothing. */
  hint: string | null;
  /** Counts blocked keys, so a repeated message moves again. */
  bump: number;
  feedback: Feedback | null;
  /** The set, sprint or daily set is over. */
  ended: boolean;
}

/** The line under the editor: a refused key, or how the last round went. */
export function FeedbackLine({ hint, bump, feedback, ended }: FeedbackLineProps) {
  return (
    <p className="hint" data-testid="endless-feedback" aria-live="polite">
      {hint ? (
        <span key={bump} className="hint-bump">
          ⓘ <CodeText text={hint} />
        </span>
      ) : feedback && !ended ? (
        feedback.used <= feedback.bestLength ? (
          <span className="endless-perfect">{feedback.choice ? t.choiceGood(feedback.used) : feedback.edit ? (feedback.used < feedback.bestLength ? t.beatSuggested(feedback.used) : t.matchSuggested(feedback.used)) : t.perfect(feedback.used)}</span>
        ) : (
          <>
            <CodeText text={feedback.choice ? t.choiceLonger(feedback.used, feedback.choice === 'i' ? 'i' : label(feedback.choice), feedback.best, feedback.bestLength, t.choiceWhy[feedback.choice] ?? '') : feedback.edit ? t.longerEdit(feedback.used, feedback.best) : t.longer(feedback.used, feedback.best)} />
            {feedback.retry && (
              <span className="endless-retry" data-testid="endless-retry">
                {' '}
                <CodeText text={t.retry(label(feedback.retry))} />
              </span>
            )}
          </>
        )
      ) : (
        ' '
      )}
      {!hint && feedback?.practice && !ended && (
        <span data-testid="endless-practice-result">
          {' '}⏱ {t.practiceResult[feedback.practice.kind](feedback.practice.now, feedback.practice.before)} {feedback.practice.left > 0 ? t.practiceLeft(feedback.practice.left) : t.practiceDone}
        </span>
      )}
    </p>
  );
}
