---
version: 1
slug: "src-lib-shell"
primary_target: "src/lib/shell"
related_targets: []
---

# Educated portals (student, teacher, back office)

Scope: the shared shell and the working screens of the three portals. Mode: Operate.
Audience and jobs: see PRODUCT.md. Students on phones between classes; teachers taking the call in class on a
phone; staff at a desk all day on lists, forms and approvals.
Constraints: French UI, RTL-ready (logical properties), light and dark, permissions hide what is not allowed,
no invented data or photos, Tekup colours "a bit modernized", Tekup logo from brand/.
Decision note: unattended scheduled run; the decision page could not be answered, so the assigned direction was
taken as the build (assumption recorded in docs/run-report-frontend-design.md).

## Direction contract

THESIS: Educated is a mosaic of small facts (a session, an absence, an installment, a grade), so the portals
show records as tesserae: one square tile per fact, coloured by its state, laid in rows you can count at a glance.
It refuses the grey admin template with one indigo button and the soft consumer card feed.

OWN-WORLD: Tekup's tile sphere modernized: a deep aubergine-purple rail (#24104a) carrying the white logo plate
and a seven-tile mosaic strip (purple, violet, indigo, royal blue, sky); a cool lavender-tinted ground; white
surfaces with hairline borders and small 6px radii; violet-indigo as the action colour only; state colours
(green present/paid, amber late/at risk, red absent/critical, sky info). One workhorse face, Atkinson Hyperlegible
Next, tabular numerals in tables.

STORY: a person signs in, sees the portal of their role, reads where they stand (today, what is waiting, what
is late) and does the day's task in one or two steps.

FIRST VIEWPORT: purple rail at the inline start (phone: top bar plus a bottom bar of four main sections and
"Plus"); page title with one line of context; the day's work first (student: today's classes, attendance and
payment tiles; teacher: today's sessions and calls to do; staff: what needs handling), primary action in the
action colour.

FORM: grounded candidate 5 of 7 (Bardo mosaic tesserae), seed:c2dc9ba6a2ffaa46. Raises: from the split-flap
board, fixed column rhythm for timetables and tables; from the warm consumer app, the action colour only on
things that can be pressed, and a thumb-reachable bottom bar on phones.

Signature move: tesserae rows: attendance per subject (one tile per session), installments (one tile per due
date), the call sheet summary.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
