# Module Réunions

Planning and following up the meetings of the establishment, from the specification "Cahier des charges – Module
Réunions TEK-UP". Everything is implemented except the AI features (automatic minutes, summaries, suggestions).

Backend: `tn.tekup.unitek.reunions` (Spring Modulith module, depends on `shared`, `parametrage::api`,
`administration::api`, `pedagogie::api`, `communication::api`). Frontend: `libs/ui/src/lib/reunions` (entry point
`@edu/ui/reunions`, lazy-loaded), used by the back office and the teacher portal.

## Screens

| Portal | Path | Who | What |
| --- | --- | --- | --- |
| Back office, teacher | `/reunions` | everyone | Mes réunions: to answer, minutes to write or review, my actions, upcoming and past meetings, calendar address and `.ics` import |
| Back office, teacher | `/reunions/nouvelle`, `/reunions/:id/modifier` | `Meeting CREATE` / organiser | Plan or change a meeting |
| Back office, teacher | `/reunions/:id` | members (everyone for a non-confidential meeting with `Meeting READ`) | Tabs: infos, participants, ordre du jour, documents, compte rendu, décisions et actions, historique |
| Back office, teacher | `/reunions-actions` | everyone | Suivi des actions (mine, or all with `MeetingAction READ`) |
| Back office | `/reunions-liste` | `Meeting READ` | Every meeting, filters, CSV and RAA exports |
| Back office | `/reunions-decisions` | `Decision READ` | Register of decisions |
| Back office | `/reunions-pilotage` | `Meeting READ` | Governance: late minutes, pending decisions, open actions, counts by type, département, organiser, project |
| Back office | `/reunions-archives` | `Meeting READ` | Archive by academic year, grouped by comité, département or projet; search; retention (`Meeting DELETE`) |
| Back office | `/reunions-types`, `/reunions-projets`, `/reunions-etiquettes` | `MeetingType`, `StructuralProject`, `RaaTag` | Lists of the module |
| Back office | `/departements` | `Department` | Départements; a teacher belongs to one (teacher form) |

Migration V47 makes the Réunions module visible for every existing role: anyone can be invited.

## Tables (schema `reunions`, migration V46)

Every table has the base columns (`id`, `establishment_id`, `created_*`, `updated_*`, `version`, `archived_at`) and
`record_number`.

| Table | Content |
| --- | --- |
| `meeting_type` | code (`ADM-01`…), label, category, frequency, usual participants, retention years, active. 23 types seeded; ADM-01 and ADM-04 inactive (phase 1) |
| `structural_project` | code, name, description, owner |
| `raa_tag` | label, description ("À intégrer au RAA" seeded) |
| `meeting` | title, purpose, type, project, department, academic year, date and hours, location kind, room or place, video link, organiser, writer, confidential, status, series and recurrence, cancel reason, ICS UID/sequence, external source |
| `meeting_participant` | user or external guest (name, e-mail), required, response and note, attendance and reason of absence |
| `agenda_item` | position, title, presenter, duration, notes |
| `meeting_document` | document key (versions share it), version number, file, agenda item, confidential |
| `meeting_minutes` | status, version, summary, submitted/validated/published dates |
| `minutes_entry` (+ `minutes_entry_tag`) | kind (point, observation, recommendation, achievement), agenda item, text, RAA tags |
| `minutes_review` | participant, minutes version, verdict, comment |
| `decision` (+ `decision_tag`) | text, date, status, project, tags |
| `meeting_action` (+ `action_tag`) | description, owner, due date, priority, status, decision, project, follow-up meeting, tags |
| `action_event` | history of an action: created, owner, due date, status, priority, comment (with file), carried over |
| `meeting_log` | history of a meeting |
| `calendar_feed` | the secret token of each user's calendar address |

## States

- Meeting: `SCHEDULED` (planifiée), `POSTPONED` (reportée), `CANCELLED` (annulée), `HELD` (tenue, once its end has passed).
- Response: `PENDING`, `ACCEPTED` (confirmé), `DECLINED` (refusé), `UNAVAILABLE` (indisponible). Attendance: `PRESENT`, `ABSENT`, `EXCUSED` with a reason.
- Minutes: `DRAFT` → `IN_REVIEW` (participants approve or ask for a correction) → `VALIDATED` → `PUBLISHED`. Reopening goes back to `DRAFT`; a published one gets a new version. Publication and each update notify the participants.
- Decision: `PENDING`, `VALIDATED`, `IMPLEMENTED`.
- Action: `TODO`, `IN_PROGRESS`, `DONE`, `BLOCKED`, `POSTPONED`; priority `HIGH`, `MEDIUM`, `LOW`. Overdue = due date passed and not done.

## Notifications, e-mails and reminders

Invitations, changes, postponements and cancellations send a notification (type `MEETING`) and an e-mail with an
`.ics` invitation (`METHOD:REQUEST` or `CANCEL`, same UID, increasing `SEQUENCE`) so Google Calendar and Outlook update
the event. `ReunionsReminders` runs every 15 minutes (`unitek.reunions.reminders-enabled`): reminder 24 hours before a
meeting, reminders of overdue actions. Organisers can also send a reminder by hand.

## Calendars (Google, Microsoft)

- Subscription: each user has a private address `/api/public/reunions/calendar/{establishment}/{token}.ics` (Google
  Agenda: « À partir de l'URL »; Outlook: « S'abonner à partir du web »). It can be reset.
- One meeting: `GET /api/reunions/meetings/{id}/invite.ics`.
- Import: an `.ics` exported from Google or Outlook (`POST /api/reunions/calendar/import`); a meeting already
  imported (same UID) is updated.

A direct two-way API sync with Google Calendar or Microsoft Graph is not included: it needs an application registered
with Google and Microsoft and their credentials.

## Exports

CSV files (UTF-8 with BOM, `;`, open in Excel): `/api/reunions/exports/meetings.csv`, `decisions.csv`, `actions.csv`,
`raa.csv` (every tagged entry, decision and action of the meetings matching the filters). Minutes: Word
(`/meetings/{id}/minutes.doc`) and PDF through the browser's print (« Enregistrer au format PDF »), the page printing
the minutes alone.

## Retention

Each type has a retention in years. `GET /api/reunions/retention` lists the meetings past it,
`POST /api/reunions/retention/apply` archives them with everything attached (`Meeting DELETE`).
