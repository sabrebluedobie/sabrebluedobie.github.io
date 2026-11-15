# Navigation first-paint fix

## Scope

The expanded no-JS navigation previously remained in normal layout until
DOMContentLoaded added `nav-ready`. On a 412px viewport this changed the header
from 940px to108px and moved the hero upward832px. The successfully loaded head
script now marks navigation capability before body paint. CSS reserves the
compact layout without waiting for initialization. Disabled JavaScript and a
blocked script download retain expanded accessible links. Initialization errors
remove the capability marker and inert attributes to restore that fallback.

Tradeoff: this small script is now parser-blocking. A slow script request can
delay first paint, but a failed request does not leave navigation inaccessible.
An initialization error may still cause a layout jump when restoring fallback;
accessibility is deliberately prioritized in that exceptional path.

The Sabre portrait also now reserves its existing350×525px,2:3 box before decode.
It remains responsive at smaller widths. No image format/content was changed.

## Verification (2026-11-15)

-16 Node tests passed: three bootstrap regressions and13 existing Sabre reel tests.
-JavaScript syntax and `git diff --check` passed; navigation SCSS compiled with Sass.
-Isolated Chrome checks passed for drawer open/close, Escape/focus restoration,
  Tab wrap, keyboard dropdown operation, repeated toggles, background inert
  restoration, desktop dropdown, and disabled/blocked/failing JavaScript.
-Disabled/blocked initialization preserved15 accessible links. Successful412px
  initialization held the header at108px with no observed layout shifts.
-Browser tests used the live rendered HTML with only local source changes
  substituted in a disposable browser. They are not a deployment.

Controlled Lighthouse13.6.0 mobile A/B (three alternating runs per version;
HTML/nav assets supplied locally, other resources fetched normally):

| Version | Scores | LCP seconds | CLS |
|---|---|---|---|
| Baseline |69,85,58 |8.37,4.00,4.18 |0,0,.869 |
| Fixed |92,83,92 |3.10,3.95,3.14 |0,0,0 |

Median score69→92; median LCP4.18→3.14 seconds. These controlled measurements are
not production PSI/CrUX data or a promise of identical deployed results.

## Remaining validation

Full Jekyll build and `public-journeys.test.cjs` were not completed: the locked
Nokogiri1.19.0 native extension fails compilation with the installed Ruby3.2.2
and macOS compiler; system Ruby4 is incompatible with other locked dependencies.
No Gemfile or lockfile changes were made. Run the full build and generated-site
tests in a compatible environment before merging/deploying. Recheck production
Lighthouse after an authorized deployment. No merge or deployment performed.
