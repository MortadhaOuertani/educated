# Run progress — frontend completion and design (scheduled run, 2026-11-21)

## Done
- Part 0 steps 1–2 (portal redirect, stale token) were done before this run by the interactive session.
- Part 0 step 3: demo data seeder. One `*DemoData` class per module in `<module>/setup/`, on with
  `educated.bootstrap.demo-extras` (defaults to `DEMO_DATA`, off in the integration tests), each runs once
  (checks a marker record). Local database reset (`DROP DATABASE educated` + backend restart) and seeded:
  3 classes, 21 students, 5 teachers, 14 assignments, 3 published timetables (305 sessions), 160 calls,
  13 grade grids, 15 report cards, 6 exams, 9 internships, 21 fee plans, 42 payments, news, messages, chat,
  canteen menus, surveys, infirmary, entry tickets, access events.
- French locale registered once in `provideEducated` (LOCALE_ID 'fr').
- Teacher home rewritten (today, next sessions, invigilations, defenses to authorize, unread count) + tests.
- Part 0 step 4: student.demo (10 screens), teacher.demo (6 screens), superadmin (14 screens) checked in the
  browser: right portal, right title, every link shows its own filled screen, all API calls 200.

- Part 1 so far: backend `GET /api/me/contacts` + conversation `otherName` (ContactService), `GET /api/me/canteen-menus`,
  `classCode` on assignment DTOs, deduplicated exam rooms (tests added). Shared pages in libs/ui: Messages
  (inbox + discussions), Vie du campus (surveys + canteen), notification settings. Teacher profile page.
  French label maps in libs/core (no more raw codes). Back office: Paramétrage, timetable editing (versions,
  slots, publish), Matières et plans d'étude, new teacher + workload, Calendrier des examens, Soutenances.

- Part 1 (continued): Finances (student account + fee plan, fee schedules, teacher payment preparation, denied
  actions respected via new `SessionService.canRunAction`), Rôles (role editor, change requests approval),
  Utilisateurs (deactivate, remove role), student record (status, absences, sanctions, class change),
  Assiduité (policy, staff call sheets, teacher hours validation), Billets/infirmerie/accès, student entry tickets,
  teacher call states (`GET /api/teacher/call-states`, new), French dates in notifications, seeded chat authors.
- Live end-to-end checks done: staff processes a document request -> student sees "Traitée" + notification;
  payment recorded -> student payments + notification; teacher call with an absence -> student absences +
  notification; teacher reply -> student notification and discussion; student answers a survey; reserves a meal;
  teacher authorizes a defense. All 20 back-office screens load with no 4xx/5xx.

## In progress
- Part 2: design pass (impeccable), DESIGN.md.

## Left (priority order)
1. Design pass on shared styles and main screens (student home, teacher call on phone, back-office lists).
2. README, final report (endpoint table), stop dev servers.
