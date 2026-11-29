# Frontend standard

How the Unitek frontend is organized and how to add to it. Follow it for every change so the three portals stay consistent and easy to read. Lint enforces the rules marked **(lint)**.

## Workspace

```
frontend/
  apps/
    student/      Espace étudiant
    teacher/      Espace enseignant
    backoffice/   Espace de gestion
  libs/
    core/         API, session, permissions, shared models, date helpers (no UI)
    ui/           Shared components and all shared styles
  PRODUCT.md      Who the product is for (used by the design skills)
  brand/          Tekup logo
```

Apps import libraries through `@edu/core` and `@edu/ui`, never through relative paths into `libs/`.

## Inside an app

```
src/app/
  app.ts, app.html        Root component: the shell and the router outlet
  app.config.ts           Providers
  app.routes.ts           One lazy-loaded route per feature
  app.spec.ts             Tests of the app
  core/                   App-wide services and guards (for example access.ts, current-year.service.ts)
  shared/                 Types and helpers used by more than one feature
  features/
    <feature>/
      <feature>.page.ts     The routed component: state and actions only
      <feature>.page.html   Its template
      <feature>.page.scss   Only if the page needs a style no shared class gives (rare)
      <feature>.model.ts    The data types, label maps and small pure helpers of this feature
```

Rules:

- One folder per screen in `features/`. The folder name is the feature name in English (`absences`, `grades`, `finances`).
- A feature never imports another feature. If two features need the same thing, move it to `shared/` (or `core/` for a service). **(lint)**
- Templates go in a `.html` file, never inline in the `.ts` file. **(lint)**
- Keep the component class small: signals for state, one method per user action, one `load…()` method per request. Put calculations that can be tested on their own in the model file as plain functions.

## File and class names

| What                        | File                      | Class / name                              |
| --------------------------- | ------------------------- | ----------------------------------------- |
| Routed screen               | `grades.page.ts`          | `GradesPage`                              |
| Reusable component          | `shell.component.ts`      | `ShellComponent`                          |
| Service                     | `current-year.service.ts` | `CurrentYearService`                      |
| Types, labels, pure helpers | `grades.model.ts`         | `Grade`, `GRADE_REASON`, `gradeProblem()` |
| Test                        | same name + `.spec.ts`    |                                           |

- Files use kebab-case. The template has the same name as its component (`grades.page.ts` → `grades.page.html`).
- Component selectors start with `edu-` (`edu-grades-page`). **(lint)**
- Label maps for statuses are constants in UPPER_CASE (`INSTALLMENT_STATUS`).

## Angular code

- Standalone components, signals (`signal`, `computed`, `input`), and the built-in control flow (`@if`, `@for`, `@switch`).
- Get services with `inject()`.
- Call the backend only through `ApiService` from `@edu/core`, and show errors with `errorMessage(e)`.
- Check permissions with `SessionService.can(entity, operation)`. Hide what the person cannot do; do not show disabled buttons for it.
- No expensive work in templates (no filtering or sorting in the HTML); use `computed()`.
- Write plain code: clear names, no clever one-liners, a short comment on top of each component saying what the screen is for.

## Styles

All shared styles are in `libs/ui/src/styles/` and every app loads `index.scss`. The visual decisions behind them
(palette, type, the tiles) are described in `DESIGN.md`.

```
libs/ui/src/styles/
  index.scss              Loads every partial below, layer by layer, in this order
  fonts/                  Inter variable font files (OFL), self-hosted

  settings/               Values only: the one place with raw colours and sizes
    _tokens.scss          Colours (light and dark), spacing, text sizes, radius, shadows, motion, widths
    _breakpoints.scss     Screen sizes for media queries ($edu-phone)
    _fonts.scss           @font-face rules for Inter

  base/
    _elements.scss        Plain HTML elements: body, headings, links, inputs, focus ring, selection

  layout/                 The page frame and how blocks sit in a page
    _frame.scss           Side menu (brand, sections or back-office modules that open on their screens,
                          "Se déconnecter"), closing down to icons; page column, content width
    _topbar.scss          Top bar: menu button, module › page, screen search (Ctrl K dialog), what the portal
                          projects (academic year), light/dark switch, messages and notifications menus
                          (.edu-menu-pop popovers), avatar and name
    _phone-nav.scss       Phones: side menu hidden, bottom bar with the main sections, "Plus" sheet
    _full-page.scss       Full-page messages (signing in, opening the portal, sign-in error)
    _grids.scss           .actions (row of buttons), .grid (cards side by side), .columns (sections side by side)

  components/             Reusable pieces that look the same on every screen
    _icon.scss            <edu-icon> size, .icon-box (coloured square) and the .tone-* colours
    _button.scss          .btn, .btn-secondary, .btn-ghost, .btn-danger, .btn-sm; .icon-btn (-primary, -success,
                          -danger): an action shown as its icon, always with aria-label and title
    _badge.scss           .badge, .badge-info/-warning/-success/-danger
    _card.scss            .card, .card-header, .card-unread, .facts (label / value pairs)
    _panel.scss           .panel, .panel-head, .panel-body, .panel-item (card whose table or list runs to its edges)
    _table.scss           table.data, td.num, td.time, td.actions, tr.unread
    _form.scss            .form, .field, .choice, .choice-row, .check-grid, .question, .input-short
    _tabs.scss            .tabs, .tab (role="tablist" / role="tab")
    _list.scss            .edu-list, .pick-list, .feed / .feed-item
    _message.scss         .edu-muted, .edu-error, .edu-success, .lead
    _empty.scss           .empty-state (drawn by <edu-empty-state>)
    _tiles.scss           .tiles, .tile-ok/-warn/-bad/-info, .tiles-legend (drawn by <edu-tiles>)
    _chat.scss            The messaging screen: .msg-app (inbox .msg-list with .msg-chips, open item .msg-pane),
                          .msg-day separators, .msg-group runs of .bubble / .bubble-mine, .msg-composer
    _modal.scss           .edu-modal (drawn by <edu-modal>), .field-wide, .secret, .inline-form, .role-list,
                          .modal-subhead
    _toast.scss           .edu-toasts / .edu-toast (live notification pop-ups, drawn by the shell)

  patterns/               Arrangements made for one kind of screen, built from components
    _calendar.scss        <edu-calendar> (FullCalendar 7, Breezy theme mapped to our tokens, full page height),
                          .calendar-legend
    _list-page.scss       List screens: .page-head (+ .page-count, .page-actions), .list-panel (tabs, filter bar,
                          table, .list-foot with .pager), .filter-bar / .filter-fields (drawn by <edu-filter-bar>),
                          .row-actions, .row-selected, .list-empty, .skeleton-row, .list-panel-attention
    _pilotage.scss        Back-office home and control screens: .period-bar / .chip-toggle, .kpi-row / .kpi,
                          .control-tiles, .conflict-*, .rate (bar against the thresholds), .attention-* points
    _home.scss            Home pages: .welcome banner, .stat-row / .stat-card, .panel-grid, .quick-grid
    _attendance-call.scss The call: .segmented (Présent / Absent / Retard with .is-absent / .is-late), .call-list
    _timetable.scss       .week-day (week view)

  utilities/
    _helpers.scss         One-purpose helpers: .visually-hidden, .num, .table-scroll, .hide-phone
```

Shared components in `libs/ui` (import them from `@edu/ui`):

| Component                                             | Use it for                                                                                                                                                                                                                                                    |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<edu-shell>`                                         | The page frame of an app (`title`, `navItems` with `icon` and `main` for the phone bottom bar)                                                                                                                                                                |
| `<edu-icon name="…">`                                 | A line icon from the shared set (`IconName`); never emoji or text glyphs                                                                                                                                                                                      |
| `<edu-tiles [tiles] [summary]>`                       | A row of tiles, one per fact coloured by its state (sessions, installments, the call). Build the tiles with `tilesForCounts()` or map your records to `Tile`                                                                                                  |
| `<edu-calendar [events] (rangeChange) (eventSelect)>` | A full-page calendar with week, month and list views (FullCalendar 7, Breezy theme). Map your records to `CalendarEvent` with a `tone`                                                                                                                        |
| `<edu-welcome-art>`                                   | The drawing on the right of a home page's welcome banner                                                                                                                                                                                                      |
| `<edu-empty-state title hint>`                        | What is missing and what happens next; put a button inside when there is an action                                                                                                                                                                            |
| `<edu-modal title [(open)] size>`                     | Every form that creates or edits something. Put the form in the body with an `id`, and its buttons in an element with the `modalFoot` attribute (`<button form="that-id">`)                                                                                   |
| `<edu-filter-bar [fields] [(values)]>`                | The card above every list: a search over all columns, then one labelled field per column, always visible. Filter the rows with `applyFilters(rows, fields, values)`; `valueAt` reads paths like `person.lastName` and French labels                           |
| `<edu-record-views name [rows] [card] [views]>`       | One list shown as a table, tiles, bars, a feed, a timeline or a navigator; an empty list says so with `emptyText`, `emptyIcon`, `emptyHint`. The filter bar and the table (`recordTable`) go inside; `card` maps a row to a `RecordCard`; row actions go in `<ng-template eduRecordActions>` |
| `<edu-row-actions [actions] of>` | The actions of a row, always visible, one icon, word and colour per action (`icon/actions.ts`). In the back office build them with `RecordActions` (shared): edit, remove, activation, state, call |
| `NotificationsPage`, `MessagesPage`, `CampusLifePage` | The same screens in every portal (route them in `app.routes.ts`)                                                                                                                                                                                              |

Rules:

- Use the shared classes first. Most pages need no stylesheet of their own.
- Raw values (colours, sizes) live only in `settings/`. Everywhere else, use the tokens: `var(--edu-primary)`,
  `var(--edu-space-4)`, `var(--edu-text-sm)`. Dark mode then works by itself.
- Put a new style in the layer it belongs to:
  - a piece used on several screens (a new kind of badge, a list style) goes in `components/`;
  - an arrangement for one kind of screen (the home pages, the call) goes in `patterns/`;
  - something about the frame of every page goes in `layout/`.
    Add the new partial to `index.scss` in its layer. Write a comment at the top saying what it is for and its markup.
- A style for one page only goes in that page's `.page.scss` (Angular scopes it to the page). It can use the
  breakpoints with `@use 'settings/breakpoints' as *;`.
- Blue (`--edu-primary`) is the main colour: the selected menu item, buttons, links. The `.tone-*` colours say what
  kind of thing an icon square or a label is; the state colours (`--edu-success`, `--edu-warning`, `--edu-danger`,
  `--edu-info`) are for statuses and errors.
- No all-caps labels, no emoji, no gradients or glows.
- A list screen follows the same order: `.page-head` (title, count, main button), then a `.list-panel` with its tabs,
  `<edu-filter-bar>`, the table and the pager. Row actions are `.icon-btn` in `.row-actions`; creating and editing
  open an `<edu-modal>`. Actions that cannot be undone (publish, cancel, pay, delete) ask for confirmation first.
- Use logical properties (`margin-inline-start`, `padding-block`, `text-align: start`, `border-inline-end`) instead
  of left/right, so the layout works when Arabic (right to left) is added.
- The app's own `src/styles.scss` is only for something truly specific to that app.
- Remove a class when the last screen using it goes away, so the folder only holds styles that are used.

## Real time

`LiveService` (`@edu/core`) keeps the live connection the shell opens after sign-in. A screen that shows data which
can change while it is open subscribes to it and reloads only what changed:

```ts
inject(LiveService)
  .notifications.pipe(takeUntilDestroyed())
  .subscribe(() => this.load());
```

`notifications` (the person was notified), `chatMessages` (a discussion message) and `work` (staff: new request to
handle, with its `kind`). Do not poll the server with timers.

## Text and languages

- The interface is in French today; English is planned next and Arabic later.
- Keep visible text in the templates (not built in TypeScript) so it can be translated later. Label maps in model files are the exception and will move to translations.

## Tests and checks

Run before every commit, from `frontend/`:

```
npx nx run-many -t build test lint
```

- Every pure helper in a model file gets a test.
- A new screen gets at least one test that it renders the data it loads.
- Format with Prettier (`npx prettier --write <files>`). The settings are in `.prettierrc`: single quotes, 120 columns.
