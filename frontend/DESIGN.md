---
name: Unitek
description: Tekup's school platform; three portals (student, teacher, back office) built from one shared library of tokens and classes.
colors:
  primary: '#1d5fd6'
  primary-hover: '#1449ad'
  primary-text: '#ffffff'
  primary-soft: '#eaf1fd'
  bg: '#f5f7fb'
  surface: '#ffffff'
  surface-2: '#f8fafd'
  text: '#1f2a44'
  muted: '#6b7690'
  border: '#e6eaf2'
  banner: '#eef4fe'
  success: '#1a8a4a'
  warning: '#a86400'
  danger: '#d1303d'
  info: '#0b7d9c'
  violet: '#6d3fd0'
typography:
  body:
    fontFamily: 'Poppins, system-ui, -apple-system, Segoe UI, Roboto, sans-serif'
    fontSize: '0.875rem'
    fontWeight: 400
  heading:
    fontFamily: 'Poppins, system-ui, -apple-system, Segoe UI, Roboto, sans-serif'
    fontWeight: 600
---

# Unitek design system

The source of truth is `libs/ui/src/styles/` (tokens in `_tokens.scss`). This file explains the decisions; when
they disagree, the code wins and this file should be fixed.

## Direction

A classic, friendly student portal, chosen by the user from a reference ("SRMS" student result system): a white side
menu under a blue brand block, a light blue-grey page, white cards, a welcome banner on each home page, figures in
cards with a coloured icon square, and panels (latest results, announcements, coming sessions, quick access).
Familiar on purpose: students and staff recognise it at once.

## Colour

- **Blue `#1d5fd6`** is the main colour: the brand block of the side menu, the selected menu item, buttons, links.
- **Page `#f5f7fb`**, **cards white** with a `#e6eaf2` border and a very light shadow.
- **Icon squares** use six soft tints, each with its own text colour: blue, green, violet, amber, red, cyan
  (`.tone-*`). The tint tells what kind of figure it is, not whether it is good or bad.
- **States** (success, warning, danger, info) are for statuses, grade mentions and errors only.
- **Dark mode** redefines every token in `:root[data-theme='dark']`; components never use a raw colour.

## Type

Poppins, self-hosted (`styles/fonts`, Latin and Latin Extended, weights 400 to 700). Body 14px; headings and
figures 600; buttons 500. Numbers in tables and figures use tabular figures.

## Layout

- **Desktop**: side menu 240px (brand block with the Tekup logo on a white plate, then the sections with icons, then
  "Se déconnecter" in red), top bar (page name, theme switch, notifications bell with the unread count, avatar and
  name), content up to 1240px wide.
- **Phone** (under 720px): top bar with the logo, page name, bell and avatar; a bottom bar with the main sections and
  "Plus" for the rest; figures two per row; panels stacked; secondary table columns hidden with `.hide-phone`.

## Home pages

Every portal's home follows the same order: welcome banner (`.welcome` with `<edu-welcome-art>`), a row of figures
(`.stat-row` of `.stat-card`, each a link to its screen), then panels (`.panel-grid` of `.panel`, each with a
`.panel-head` title and link). Figures only appear when the person's role can read that data.

## Rules

- Use tokens and the shared classes; no raw colours or sizes in pages.
- One main (blue filled) button per area; others are `.btn-secondary`.
- Real data only: no invented figures, people or testimonials. Empty states say what is missing.
- No emoji in the interface; icons come from `<edu-icon>`.

## Back office: "Clair"

The management space has its own theme (`apps/backoffice/src/styles.scss`), from the design artifact
"Unitek, Design system Tekup": royal blue `#2c56d6` to act, sky 50 `#e2f0fc` for the menu, selection and banners, page
`#f7fafe`, Figtree, radii 10 (fields, buttons), 16 (panels) and 20 (banners). One filled button per area, the others
tonal. Every list offers the views that fit its records (`<edu-record-views>`), the most useful one first.
