# Review: Virtual Advisors (commit c374007)

Verdict: APPROVED. No blockers.

Evidence
- Requirements: four tabs show an `AdvisorCard` only for the open tab (AppShell.tsx), never on Daily Updates (e2e asserts count 0). 16 GIFs at 96x96 are embedded as data URIs in `art.generated.ts` (75 KB source, about 56 KB of GIF data, under the 250 KB budget). They are produced by the committed script `e2e/make-advisors.py`. The CSS sets `image-rendering: pixelated` and uses only CSS variables.
- Moods are pure functions in `mood.ts`. Assets and Liabilities follow the Net Worth State and are bored with no accounts of that kind. Goals use the worst percent with thresholds <25 and <75. Budgets: none or no entries means bored, over means angry, 80% or more means curious, a budget with no entries among others means bored, otherwise happy. The thresholds match `budgetProgress.near`. The zero-entry rule is documented in the code and in AGENTS.md. The boundary tests are in `advisors.test.ts`.
- Lines use formatRupees and formatDate (IST). Terms follow GLOSSARY, and the "Advisor" entry was added.
- Names: Asset Goblin, Goal Gardener and Budget Cricket are original. Bob Cratchit was requested. A grep for Griphook, Jiminy, Samwise, Gamgee and Gringotts in src and the art script found nothing.
- Recorded checks in the commit message: build ok (single file, 507 KB), 239 unit tests passed, 3 e2e tests passed with an advisor asserted on all four tabs (mood, data-URI GIF, 96x96, pixelated, a rupee figure), and screenshots were added.
- Housekeeping: AGENTS.md Status, tasks.md, GLOSSARY.md and structure.md were updated. No steering decision was changed.

Non-blocking: a Goal or Budget with a zero target or limit reads as 0% (angry). The existing progress helpers already behave this way, and validation presumably prevents such targets.
