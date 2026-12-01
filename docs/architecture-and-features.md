# Unitek — Architecture and Features

This document explains how the Unitek platform (Tekup) is built, which features are developed, what each module
does and when it is used during a school year.

Related documents: [roles and functionalities](roles-and-functionalities.md) (what each user sees) and
[class diagram](class-diagram.md) (the data model).

---

## 1. Overview

Unitek is a school management platform with three web portals that share one backend:

| Portal | App | Local URL | Who uses it |
|---|---|---|---|
| Student space | `frontend/apps/student` | http://localhost:4200 | Students |
| Teacher space | `frontend/apps/teacher` | http://localhost:4201 | Teachers |
| Back-office | `frontend/apps/backoffice` | http://localhost:4202 | Administrative staff (access set by role) and Super Admin |

The API is documented with Swagger at http://localhost:8080/swagger-ui.html (use the **Authorize** button with a
Keycloak access token).

---

## 2. Architecture

```
  Student app      Teacher app      Back-office app          (Angular 22, Nx monorepo)
       \               |               /
        \              |              /      HTTPS + Keycloak access token (JWT)
         v             v             v
   +-------------------------------------------+        +-------------+
   |   Spring Boot backend (modular monolith)  | <----> |  Keycloak   |  sign-in, 2FA
   |                                           |        +-------------+
   |  parametrage  administration  scolarite   |
   |  pedagogie    emploidutemps   assiduite   |        +-------------+
   |  stages       examens         finances    | -----> | PostgreSQL  |  one schema per module
   |  vieetablissement   communication         |        +-------------+
   |  shared (security, tenant, files, audit)  |        +-------------+
   +-------------------------------------------+ -----> |  SeaweedFS  |  files (S3 API)
                                                         +-------------+
```

### 2.1 Technologies

| Part | Technology |
|---|---|
| Backend | Spring Boot 4.2, Java 25, Spring Modulith 2.2 |
| Database | PostgreSQL 18, one schema per module, Flyway migrations |
| Sign-in | Keycloak 26.8 (OpenID Connect, 2FA) |
| Files | SeaweedFS through its S3-compatible API (course materials, internship documents) |
| Messaging / cache | RabbitMQ and Redis are configured in the stack; the code does not rely on them yet |
| Frontend | Angular 22 in an Nx 24 monorepo: 3 apps + 2 shared libraries |
| API documentation | springdoc-openapi (Swagger UI) |
| Local infrastructure | Docker Compose (`infra/docker-compose.yml`), Mailpit to catch e-mails |

### 2.2 Modular monolith

The backend is **one application** split into **11 business modules** plus a `shared` module. Each module is a Java
package `tn.tekup.unitek.<module>` with the same inner layout:

| Package | Role |
|---|---|
| `api` | The only part other modules may use: read-only "directories" (e.g. `StudentDirectory`) and the events the module publishes |
| `domain` | JPA entities and repositories (private to the module) |
| `service` | Business rules and event listeners |
| `web` | REST controllers (back-office endpoints and portal endpoints) |
| `setup` | Reference data created at start-up |

Rules, checked automatically by `ModularityTest`:

- A module never reaches into another module's `domain`, `service` or `web`, only into its `api`.
- Module dependencies must not form a cycle.
- Each module owns its tables in its **own database schema**. Links to another module's data are stored as `UUID`
  ids, never as foreign keys across schemas.

Why this choice: the team gets the clear boundaries of microservices (each module could later be extracted) while
keeping one deployment, one database and simple transactions.

### 2.3 Events between modules

Modules react to each other through **domain events** instead of calling each other directly. Listeners run **after**
the publishing transaction commits, in their own transaction. Events are stored in a table (Spring Modulith event
registry) and replayed on restart if a listener did not finish, so none are lost.

| Event (published by) | Who reacts | What happens |
|---|---|---|
| `StudentEnrolled` (scolarite) | finances | Creates the student's fee plan for the year |
| `MakeUpConfirmed` (pedagogie) | emploidutemps, communication | Schedules the make-up session; notifies the teacher |
| `SessionScheduled` (emploidutemps) | communication | Notifies the class of the make-up session |
| `SessionCancelled` (emploidutemps) | communication | Notifies the class that the session is cancelled |
| `AbsencesRecorded` (assiduite) | communication | Notifies absent and late students |
| `DocumentRequestStatusChanged` (scolarite) | communication | Notifies the student of the new status |
| `SanctionIssued` (scolarite) | communication | Notifies the student |
| `ExamCalendarPublished` (examens) | communication | Notifies students and invigilating teachers |
| `GradesPublished` (examens) | communication | Notifies the class |
| `ReportCardsPublished` (examens) | communication | Notifies each student |
| `InternshipStatusChanged` (stages) | communication | Notifies the student; notifies the supervisor of a defense request |
| `PaymentReceived` (finances) | communication | Notifies the student with the receipt number |
| `PaymentReminderSent` (finances) | communication | Sends the reminder to the student |

### 2.4 Real time

Each signed-in person keeps one live connection per open portal (`GET /api/me/live`, Server-Sent Events). The
server pushes, after the database commit:

| Event | Sent to | What the portals do |
|---|---|---|
| `notification` | the person notified | Bell counter +1, a pop-up, the notifications page and home figures refresh, calendars reload on cancelled or added sessions |
| `chat` | the participants of a discussion | The new message appears in the open discussion; others are marked "Nouveau" |
| `work` | the staff | A pop-up ("Nouvelle demande de document"...), the dashboard figures and the matching list refresh |

`work` comes from the `WorkSubmitted` event (shared), published when a student sends a document request, an absence
proof or declares an internship, and when a teacher asks for a make-up session. Connections are kept in memory:
with several backend instances the events would go through RabbitMQ.

### 2.5 Multi-establishment (tenancy)

Every business table has an `establishment_id`. Hibernate fills it in and filters on it automatically, so one
establishment never sees another's data. A back-office user who works for several establishments picks one in the
UI; the app sends it in the `X-Establishment-Id` header and the backend checks the user is allowed to use it.

### 2.6 Security

- **Keycloak** only signs users in (password, 2FA) and issues the access token.
- **The backend decides what a user may do**, using its own role model in the `administration` module: visible
  modules, default policy (allow or deny all), rights per entity, menus, and denied actions. Every endpoint checks it
  with `@PreAuthorize`.
- Portal endpoints (`/api/student/...`, `/api/teacher/...`, `/api/me/...`) only return the signed-in person's own data.
- Nobody can change their own roles, and giving admin rights needs a Super Admin: a Super Admin applies it at once, a delegated role only files a request.
- The Super Admin creates accounts from the back office: the backend creates the Keycloak sign-in through the
  Keycloak admin API, with the `unitek-admin` service client (`infra/keycloak/unitek-realm.json`, secret in
  `KEYCLOAK_ADMIN_CLIENT_SECRET`, client scope `kc-admin-api`). The person gets a temporary password, shown once to
  the Super Admin, and must change it at the first sign-in.
- Roles add up. A teacher (or a student) given a back-office role by the Super Admin keeps their own portal and gets a
  link to the "Espace de gestion", where they see only the screens their role allows. Example, tested in
  `TeacherDelegationIntegrationTest`: a "Coordinateur pédagogique" role (deny all, read and write teaching
  assignments) lets a teacher give a class's subject to another teacher, and nothing else.

### 2.7 Frontend

| Project | Content |
|---|---|
| `apps/student` | Home, timetable, courses, grades, absences, internship, payments, document requests, profile |
| `apps/teacher` | Home, sessions, classes (materials, journal, homework), attendance, grades, internships |
| `apps/backoffice` | Dashboard, students, teaching, timetables, attendance, exams, internships, finances, campus life, communication, document requests, users, roles |
| `libs/core` | API client, session (Keycloak) service, establishment interceptor, error handling, shared models |
| `libs/ui` | App shell (side menu, top bar with screen search and the messages and notifications menus), theme, shared pages (notifications, messages, campus life), pop-up, filter bar, calendar, icons |

Every back-office list screen is built the same way: a title with the count and the main button, a filter bar above
each table (a search over all columns and one filter per column), actions as icons, and every form in a pop-up.
The back-office menu groups the screens by module (Scolarité, Pédagogie, Examens, Finances, Campus,
Administration); messages and notifications are menus in the top bar of the three portals.

### 2.8 API conventions

| Prefix | Used by | Example |
|---|---|---|
| `/api/<module>/...` | Back-office (permission-checked) | `/api/scolarite/students` |
| `/api/student/...` | Student app (own data only) | `/api/student/timetable` |
| `/api/teacher/...` | Teacher app (own data only) | `/api/teacher/sessions` |
| `/api/me/...` | Any signed-in person | `/api/me/notifications`, `/api/me/live` (real time) |

In total the API has **197 operations on 152 paths**.

**Deleting.** Business data is never removed: `DELETE /api/archive/{type}/{id}` archives a back-office object
(`archivedAt`), with the role's `DELETE` right on that type. Archived rows disappear from the lists (the archivable
entities carry `@SQLRestriction("archived_at is null")`) while what refers to them still reads them by id. The
archivable types are listed in `ArchiveService.ARCHIVABLE`; a module can refuse a case with an `ArchiveGuard`
(a published timetable, the current academic year).

---

## 3. Modules: functionalities and when they are used

The modules are listed in the order a school year uses them.

### 3.1 `parametrage` — Settings

**When:** once when the platform is set up, then at the start of each school year.

- Establishments and feature switches.
- Academic years and their semesters (periods); opening a year makes it the current one (`AcademicYearOpened`).
- Cycles, programs, study levels, classes and rooms.

Endpoints: `/api/parametrage/*`.

### 3.2 `administration` — Accounts and roles

**When:** at set-up, and whenever a staff member joins, leaves or changes job.

- User accounts linked to Keycloak; create an account (its Keycloak sign-in with a temporary password, its type,
  the teacher or student it belongs to, a first role); activate or deactivate an account.
- Role builder with layers (module visibility, default policy, per-entity rights, menus, denied actions).
- Visible modules decide which screens a role's users see (the menu also needs the right to read the screen's
  object). Checking a module in the role editor gives read access to its objects and to the few objects its screens
  read in other modules; unchecking it takes them away.
- Assign and remove roles; role changes that grant admin rights wait for a Super Admin's approval, unless a Super Admin makes them.
- Personal preferences (`/api/me/preferences`).
- `superadmin` becomes Super Admin automatically on first sign-in.

Endpoints: `/api/administration/users`, `/api/administration/roles`, `/api/administration/role-change-requests`, `/api/me`.

### 3.3 `scolarite` — Student records

**When:** during enrollment (before and at the start of the year), then all year for student follow-up.

- Learner records (create, update, change status).
- Guardians (parents) and their relationship to the student.
- Enrollments in a class for a year, and class changes during the year. Enrolling triggers the fee plan.
- Disciplinary sanctions.
- Document requests (certificates, transcripts...): the student asks from the portal, staff process them, the student is notified.

Endpoints: `/api/scolarite/*`; student side: `/api/student/profile`, `/api/student/document-requests`.

### 3.4 `pedagogie` — Teaching

**When:** before the year starts (study plans, assignments) and all year (teachers' course work).

- Subjects and study plans per level (draft → active → archived).
- Teachers, their grades (ranks) and workload.
- Teaching assignments: which teacher teaches which subject to which class.
- Teacher portal: course materials (files), course journal, homework.
- Make-up requests: a teacher asks to make up a session, staff approve it, and the session is scheduled.

Endpoints: `/api/pedagogie/*`; teacher side: `/api/teacher/assignments/*`, `/api/teacher/make-up-requests`; student side: `/api/student/subjects`, `/materials`, `/homework`.

### 3.5 `emploidutemps` — Timetables

**When:** before each semester (building timetables), then every week (sessions, cancellations).

- Standard time slots (programme des séances), managed with `GET/POST /api/emploidutemps/time-slots` and
  `PUT/DELETE /api/emploidutemps/time-slots/{id}`. Defaults: day slots (cours du jour) S1 08:45-10:15,
  S2 10:30-12:00, S3 12:45-14:15, S4 14:30-16:00; evening slots (cours du jour aménagé) S5 18:00-19:30,
  S6 19:45-21:15. A slot used by a timetable cannot be deleted.
- Weekly timetables per class, built slot by slot with clash checks (same teacher, class or room at the same time).
- Publishing a timetable creates the dated sessions of the semester.
- Session cancellation (the class is notified) and make-up sessions.

Endpoints: `/api/emploidutemps/*`; student side: `/api/student/timetable`; teacher side: `/api/teacher/sessions`.

**Added from the Educated comparison** (`docs/ecarts-educated.md`):

- University calendar: `GET/POST/DELETE /api/emploidutemps/calendar-closures` (public holidays, vacations; publishing a
  timetable creates no session on these days).
- Slot control: `GET /api/emploidutemps/slot-control?from&to` (sessions overlapping in the same room, with the same
  teacher or for the same class; sessions without a teacher or a room).
- Hour volume: `GET /api/emploidutemps/hour-volumes?schoolClassId|teacherId` (planned, scheduled, done, cancelled and
  remaining hours of each subject taught) and `PUT /api/pedagogie/study-plans/{id}/subjects/{planSubjectId}/hours`
  (cours, TD, TP and project hours of a subject in a plan).

### 3.6 `assiduite` — Attendance

**When:** every session (teachers take the call), and all year for follow-up.

- Teachers take the call per session; it can be edited for 48 hours after it is confirmed.
- Absence rates per subject and the absence policy.
- Students send justification requests for absences; staff accept or refuse them.
- Teacher hours taught, validated by staff (used for teacher payments).
- Absent or late students are notified.

Endpoints: `/api/assiduite/*`; teacher side: `/api/teacher/sessions/{id}/attendance`; student side: `/api/student/absences`, `/api/student/absence-requests`.

Absence overview: `GET /api/assiduite/absence-pilot?from&to[&schoolClassId]` (rates by class and by subject, confirmed
calls only, against the thresholds) and `GET /api/assiduite/attention` (the counts of the back-office home).

### 3.7 `examens` — Exams and grades

**When:** around each exam session and at the end of each semester.

- Exam sessions and exam calendar, with room and invigilator checks; publishing notifies students and teachers.
- Grade grids: teachers enter and confirm grades; staff publish them.
- Report cards with averages and ranks, generated then published.

Endpoints: `/api/examens/*`; teacher side: `/api/teacher/grade-grids`, `/api/teacher/invigilations`; student side: `/api/student/exams`, `/grades`, `/report-cards`.

### 3.8 `stages` — Internships

**When:** mostly in the final year or the internship period, from declaration to defense.

- Students declare an internship (company, nature, supervisors) and upload documents.
- Staff approve or refuse it; companies and internship natures are managed by staff.
- The student requests a defense; the academic supervisor authorizes it.
- Juries, defense sessions, defenses, grades and mentions; results are published.

Endpoints: `/api/stages/*`; student side: `/api/student/internships`; teacher side: `/api/teacher/internships`, `/api/teacher/juries`.

### 3.9 `finances` — Fees and payments

**When:** at enrollment (fee plan) and on each due date during the year; monthly for teacher payments.

- Fee schedules per level.
- Fee plan per student, split into installments (created automatically on enrollment).
- Payments with receipt numbers; overdue installments and payment reminders.
- Teacher fees (honoraires), priced by the teacher's grade and paid once per semester. A pay semester is six months:
  **September to February**, then **March to August** (an academic semester is paid with the months of the pay
  semester it ends in, so a Semestre 1 ending in January also pays February). At the end of the semester,
  "Générer les honoraires du semestre" makes a sheet per teacher, ready to pay, from his **approved months**. The
  états de réalisation (back office and teacher portal) show the six months of one semester, with arrows to the
  previous or next semester.
  Each month is an **état de réalisation** (back office: Honoraires enseignants → États de réalisation): the teacher's
  sessions (planned times, attendance call as real start and end, presence, absence type, minutes counted, price),
  invigilations, PFE students and juries, with the amounts. The teacher checks it in his portal ("États de
  réalisation"): he validates the month or flags wrong lines with a comment. The staff correct a duration, send the
  month back, and the direction approves it (or approves without the teacher, never with open claims). A month in a
  sheet cannot be disapproved. Meetings (réunions) are shown but not recorded yet.
  A vacataire who becomes permanent gets `permanentSince`, the Monday his contract starts (the teacher form asks for
  it; this week's Monday by default). His work before that Monday (sessions, invigilations, juries, PFE students) is
  paid as a vacataire's, at the prices of the grade he had then (kept as `visitingGrade`); from it he is a permanent
  teacher, and only his day hours from that week fill his charge. His charge is his grade's hours for the teaching
  weeks left in the semester (192 h × 14 / 15 for one week as a vacataire), and the PFE students his grade includes
  are prorated the same way over the academic year. In "Mes honoraires", each line of such a teacher says
  "Vacataire" or "Permanent" under its price.
  The back-office list opens on this month (or a whole semester), with each teacher's fees by kind (teaching,
  invigilations, PFE students, jury member, president, reporter), both approvals, filters, sorting, a CSV export and a
  detail per row. The direction approves several months at once (`POST /api/finances/statements/approve`: the ticked
  rows, or every validated month shown) and reminds every teacher still to validate
  (`POST /api/finances/statements/remind`); months not in the needed state are skipped and counted.
  **Heures supplémentaires** shows, per pay semester, the hours done against due by day and evening, and the PFE students
  against due; a shortfall is shown, never deducted.
  Who is paid for what:
  - a **vacataire** is paid for every validated hour (day or evening price), every published invigilation (day or
    evening price per hour), every PFE student he supervises and every jury seat (president or member, or rapporteur);
  - a **permanent** teacher's day hours are covered by his salary up to his grade's hours per semester (294 h for an
    engineer): he is paid for the day hours beyond them (heures supplémentaires, at the day price), for evening hours,
    evening invigilations and evening juries, and for the PFE students above his grade's number (12 by default);
  - a day hour and an evening hour each have their own price on the grade;
  - evening work starts at the first evening time slot (S5), 18:00 if none; a PFE student is paid in the month the
    internship is approved (in that semester); the same work is never paid twice (cancelled sheets free it again).
  The screen also shows, week by week for each month of the semester, what each teacher was paid or is owed.

Endpoints: `/api/finances/*`; student side: `/api/student/payments`.

### 3.10 `vieetablissement` — Campus life

**When:** day to day.

- Surveys; answers to anonymous surveys keep no author.
- Canteen menus and meal reservations.
- Infirmary visits.
- Entry tickets and access control (access points and access events).

Endpoints: `/api/vie-etablissement/*`; portal side: `/api/me/surveys`, `/api/me/meal-reservations`, `/api/student/entry-tickets`.

### 3.11 `communication` — Notifications and messages

**When:** all the time; most of it happens automatically.

- Notifications created from the other modules' events (see §2.3), with unread count and read status.
- Notification preferences per person.
- Messages from staff to an audience or a class; news (draft, then published).
- Discussions (conversations) between users. The messaging screen, the same in the three portals, shows the
  discussions and the establishment's messages in one inbox (search, filters), the discussion day by day, and a
  picker to write to someone new.

Endpoints: `/api/communication/*`; everyone: `/api/me/notifications`, `/api/me/messages`, `/api/me/news`, `/api/me/conversations`.

### 3.12 `shared` — Technical foundation

Not a business module. Contains security (Keycloak token handling, permissions), tenancy (establishment filter),
file storage (S3), auditing, error handling and the Swagger configuration.

---

## 4. A school year, step by step

| Moment | Modules used |
|---|---|
| Platform set-up | parametrage, administration |
| Preparing the year | parametrage (open the year, classes), pedagogie (study plans, assignments), finances (fee schedules) |
| Enrollment | scolarite (students, enrollments) → finances (fee plan created automatically) |
| Before each semester | emploidutemps (build and publish timetables) |
| Every week | emploidutemps (sessions), assiduite (calls), pedagogie (materials, journal, homework), communication |
| During the year | scolarite (document requests, sanctions), finances (payments, reminders), vieetablissement (canteen, surveys, infirmary) |
| Exam periods | examens (calendar, grade grids, report cards) |
| Internship period | stages (declaration → approval → defense → grade) |
| End of the month | assiduite (validate teacher hours) → finances (teacher payments) |

---

## 5. Status

**Done:** all 11 modules, with back-office screens and the matching student and teacher portal screens.
Tests: 90 backend tests (embedded PostgreSQL) and 153 frontend tests. Real-time updates (messages, notifications,
new work for the staff) and role delegation to teachers are in place.

**Not done yet:**

- Push, SMS and e-mail sending: notifications are stored and shown in the apps, but nothing leaves the server.
- Report card PDFs, the dashboard's attention points, and skipping public holidays when sessions are generated.
- One answer per person for anonymous surveys (nothing links an answer to its author).
- RabbitMQ and Redis are in the stack but not used by the code yet (the live connections are kept in memory, so one
  backend instance).
- Parents/guardians have no portal (the mobile app is out of scope for now).
- Deactivating an account blocks it in Unitek but not in Keycloak; the users screen loads the first 100 accounts.
- The student and teacher portals do not use the back office's list layout (filter bar, pop-ups, icon actions) yet.
