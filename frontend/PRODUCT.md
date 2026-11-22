# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Shared by the three portals of this workspace (`apps/student`, `apps/teacher`, `apps/backoffice`):

- **Students (apprenants) of Tekup**, in the student portal. They check their timetable, courses and homework, absences and justifications, grades and report cards, internship and defense, payments, and notifications. They often do this from a phone, between classes.
- **Teachers**, in the teacher portal. They see their sessions, take the call, ask for make-up sessions, share course material, keep the course journal, enter grades, check their invigilations and follow the internships they supervise.
- **Administrative staff**, in the back office. Their access is not fixed: the Super Admin builds roles that grant read, write or specific actions per section. One person can therefore see only part of the back office, and screens must stay usable when some sections or actions are hidden.

## Product Purpose

Educated is Tekup's school management platform. It replaces the earlier Educated portals with one system covering academic records, teaching, timetables, attendance, internships, exams and grades, finances, campus life and communication. Success means each person finishes their daily task (taking the call, entering grades, checking a timetable, recording a payment) quickly and without errors, and that the institution's rules (attendance thresholds, grade publication, payment schedules) are applied the same way for everyone.

## Operating Context

- Back-office staff work at a desk on a computer, often all day, on lists, forms and approvals.
- Teachers take the call in the classroom at the start of a session, so that screen must work on a phone or tablet. There is a 48-hour window to edit an attendance sheet.
- Students use the portal mostly on a phone.
- One installation can serve several establishments; data is separated per establishment.
- Sign-in is through Keycloak, with two-factor authentication available.

## Capabilities and Constraints

- Angular 22 in an Nx monorepo: three apps sharing `libs/core` (API, session, dates) and `libs/ui` (shell, notifications page, theme service). Design work should go through the shared library so the three portals stay consistent.
- A light and dark theme already exists (`ThemeService`).
- **Languages:** the UI is currently written in French only. The target is **English and French** now. **Arabic (right to left) may come later**, so layouts should not block RTL (use logical properties such as `margin-inline-start`, no direction-specific icons without a mirror).
- Permissions decide what each back-office user sees; navigation and actions are hidden when not allowed, not shown disabled.
- Not built yet (do not design as if live): push/SMS/e-mail delivery, report card PDFs, dashboard "attention points".

## Brand Commitments

- Product name: **Educated**, by **Tekup**.
- The logo is in [`brand/tekup-logo.png`](brand/tekup-logo.png) (deep purple, violet, royal blue, sky blue).
- Visual direction chosen by the user (2026-11-22): a classic, friendly student-portal dashboard in blue (white side menu under a blue brand block, welcome banner, figure cards with coloured icon squares, panels), Poppins. See `DESIGN.md`.

## Evidence on Hand

- Tekup logo: `brand/tekup-logo.png` (PNG, on a light grey background; no vector version yet).
- Roles and functionalities documents (EN/FR) and the class diagram in `../docs/`.
- Demo data from the backend bootstraps (demo class, student, teacher). There are no real testimonials, statistics or photos; do not invent them.

## Product Principles

1. **The daily task first.** Each screen serves one job (the call, a grade grid, a payment) and gets it done in as few steps as possible.
2. **One platform, three portals.** Students, teachers and staff see different things, but the same components, words and behavior.
3. **Rules are visible.** When the institution's rules block an action (a closed attendance sheet, unbalanced weights, a published grade), the screen says why in plain words.
4. **Only show what the person may do.** Role-based access shapes the interface; nobody faces buttons they cannot use.
5. **Ready for more languages.** French and English now, Arabic later, without redesigning layouts.
