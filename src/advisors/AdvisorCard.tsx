import './advisors.css';
import type { Advice } from './advisors';
import { ADVISOR_ART } from './art.generated';

/** The Advisor of one tab: a 96x96 pixel-art GIF for the mood, and a speech line with real figures. */
export function AdvisorCard({ advice }: { advice: Advice }) {
  return (
    <aside className="advisor" aria-label={`${advice.name}, advisor`} data-advisor={advice.id} data-mood={advice.mood}>
      <img
        className="advisor-art"
        src={ADVISOR_ART[advice.id][advice.mood]}
        width={96}
        height={96}
        alt={`${advice.name} looks ${advice.mood}`}
      />
      <div className="advisor-bubble">
        <strong className="advisor-name">{advice.name}</strong>
        <p>{advice.line}</p>
      </div>
    </aside>
  );
}
