import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, SessionService, errorMessage } from '@edu/core';
import { Observable } from 'rxjs';
import { ConfirmService } from '../confirm/confirm.service';
import { EmptyStateComponent } from '../empty-state/empty-state.component';
import { IconComponent } from '../icon/icon.component';
import { Picker } from '../mail/mail.model';
import { RecipientPickerComponent } from '../mail/recipient-picker.component';
import { ModalComponent } from '../modal/modal.component';
import { toastSignal } from '../toast/toast.service';
import {
  ACTION_LABEL,
  ATTENDANCE_LABEL,
  ActionEvent,
  ActionPriority,
  ActionStatus,
  AgendaItem,
  Attendance,
  DECISION_LABEL,
  Decision,
  DecisionStatus,
  ENTRY_LABEL,
  EntryKind,
  KIND_LABEL,
  LOCATION_LABEL,
  MINUTES_LABEL,
  MeetingAction,
  MeetingDetail,
  MeetingDocument,
  MeetingRow,
  MinutesEntry,
  PRIORITY_LABEL,
  ParticipantResponse,
  RECURRENCE_LABEL,
  RESPONSE_LABEL,
  RaaTag,
  STATUS_LABEL,
  StructuralProject,
  actionTone,
  day,
  decisionTone,
  eventText,
  hhmm,
  minutesTone,
  responseTone,
  saveBlob,
  size,
  statusTone,
  when,
} from './reunions.model';

type Tab = 'infos' | 'participants' | 'agenda' | 'documents' | 'minutes' | 'follow' | 'history';

interface ActionForm {
  id: string | null;
  description: string;
  ownerUserId: string;
  dueDate: string;
  priority: ActionPriority;
  status: ActionStatus;
  decisionId: string;
  projectId: string;
  tagIds: string[];
}

interface DecisionForm {
  id: string | null;
  text: string;
  decidedOn: string;
  status: DecisionStatus;
  projectId: string;
  tagIds: string[];
}

interface AgendaForm {
  id: string | null;
  title: string;
  presenterUserId: string;
  durationMinutes: number | null;
  notes: string;
}

/**
 * One meeting (/reunions/:id), in tabs: its details (postpone, cancel, add to an agenda), the participants (answers,
 * reminders, attendance with the reason of an absence), the ordre du jour, the documents (versions, confidential
 * ones), the compte rendu (writing, validation by the participants, publication, Word and PDF), the decisions and
 * actions (owner, due date, priority, comments with a file, history, carry-over), and the history of the meeting.
 * What each one may do comes from the server (flags).
 */
@Component({
  selector: 'edu-meeting-detail-page',
  imports: [FormsModule, RouterLink, IconComponent, EmptyStateComponent, ModalComponent, RecipientPickerComponent],
  templateUrl: './meeting-detail.page.html',
})
export class MeetingDetailPage {
  private readonly api = inject(ApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly session = inject(SessionService);

  readonly id = input.required<string>();

  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');
  protected readonly d = signal<MeetingDetail | null>(null);
  protected readonly tab = signal<Tab>('infos');
  protected readonly tags = signal<RaaTag[]>([]);
  protected readonly projects = signal<StructuralProject[]>([]);
  protected readonly picker = signal<Picker | null>(null);
  protected readonly later = signal<MeetingRow[]>([]);
  protected readonly history = signal<{ action: MeetingAction; events: ActionEvent[] } | null>(null);
  protected readonly modal = signal<
    null | 'postpone' | 'cancel' | 'invite' | 'agenda' | 'upload' | 'decision' | 'action' | 'comment' | 'carry' | 'review'
  >(null);

  protected readonly L = {
    status: STATUS_LABEL,
    response: RESPONSE_LABEL,
    attendance: ATTENDANCE_LABEL,
    minutes: MINUTES_LABEL,
    entry: ENTRY_LABEL,
    decision: DECISION_LABEL,
    action: ACTION_LABEL,
    priority: PRIORITY_LABEL,
    location: LOCATION_LABEL,
    recurrence: RECURRENCE_LABEL,
    kind: KIND_LABEL,
  };
  protected readonly responses: ParticipantResponse[] = ['ACCEPTED', 'DECLINED', 'UNAVAILABLE'];
  protected readonly attendances = Object.keys(ATTENDANCE_LABEL) as Attendance[];
  protected readonly entryKinds = Object.keys(ENTRY_LABEL) as EntryKind[];
  protected readonly decisionStatuses = Object.keys(DECISION_LABEL) as DecisionStatus[];
  protected readonly actionStatuses = Object.keys(ACTION_LABEL) as ActionStatus[];
  protected readonly priorities = Object.keys(PRIORITY_LABEL) as ActionPriority[];
  protected readonly tone = { statusTone, minutesTone, responseTone, actionTone, decisionTone };
  protected readonly fmt = { day, hhmm, when, size, eventText };

  protected readonly flags = computed(() => this.d()?.flags);
  protected readonly myUserId = computed(() => this.session.me()?.userId ?? null);
  protected readonly me = computed(() => this.d()?.participants.find((p) => p.userId && p.userId === this.myUserId()) ?? null);
  /** People who can be presenter, owner of an action or writer: the invited with an account. */
  protected readonly people = computed(() =>
    (this.d()?.participants ?? []).flatMap((p) => (p.userId ? [{ userId: p.userId, name: p.name }] : [])),
  );
  protected readonly counts = computed(() => {
    const ps = this.d()?.participants ?? [];
    return {
      total: ps.length,
      accepted: ps.filter((p) => p.response === 'ACCEPTED').length,
      declined: ps.filter((p) => p.response === 'DECLINED' || p.response === 'UNAVAILABLE').length,
      pending: ps.filter((p) => p.response === 'PENDING').length,
      present: ps.filter((p) => p.attendance === 'PRESENT').length,
    };
  });
  protected readonly minutesEditable = computed(() => {
    const d = this.d();
    return !!d && d.flags.canWriteMinutes && d.meeting.status !== 'CANCELLED' && (!d.minutes || d.minutes.status === 'DRAFT');
  });
  protected readonly agendaTitle = computed(() => {
    const map = new Map((this.d()?.agenda ?? []).map((a) => [a.id, a.title]));
    return (id: string | null) => (id ? (map.get(id) ?? '') : '');
  });
  protected readonly tagLabel = computed(() => {
    const map = new Map(this.tags().map((t) => [t.id, t.label]));
    return (id: string) => map.get(id) ?? '';
  });

  // Forms of the modals and tabs.
  protected respondNote = '';
  protected postponeForm = { meetingDate: '', startsAt: '', endsAt: '', reason: '' };
  protected cancelForm = { reason: '', wholeSeries: false };
  protected inviteKeys: string[] = [];
  protected inviteRequired = true;
  protected guest = { name: '', email: '' };
  protected remindPending = true;
  protected attendance: Record<string, { attendance: Attendance | ''; reason: string }> = {};
  protected agendaForm: AgendaForm = { id: null, title: '', presenterUserId: '', durationMinutes: null, notes: '' };
  protected uploadForm = { title: '', agendaItemId: '', confidential: false, documentKey: '' as string, file: null as File | null };
  protected summary = '';
  protected entries: MinutesEntry[] = [];
  protected reviewForm = { verdict: 'APPROVED' as 'APPROVED' | 'CHANGES_REQUESTED', comment: '' };
  protected decisionForm: DecisionForm = this.emptyDecision();
  protected actionForm: ActionForm = this.emptyAction();
  protected commentForm = { action: null as MeetingAction | null, comment: '', file: null as File | null };
  protected carryForm = { action: null as MeetingAction | null, meetingId: '' };

  constructor() {
    this.api.get<RaaTag[]>('/reunions/tags').subscribe((t) => this.tags.set(t.filter((x) => x.active)));
    this.api.get<StructuralProject[]>('/reunions/projects').subscribe((p) => this.projects.set(p.filter((x) => x.active)));
    effect(() => this.load(this.id()));
  }

  protected load(id = this.id()): void {
    this.api.get<MeetingDetail>(`/reunions/meetings/${id}`).subscribe({
      next: (d) => this.show(d),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private show(d: MeetingDetail): void {
    this.d.set(d);
    this.attendance = Object.fromEntries(
      d.participants.map((p) => [p.id, { attendance: p.attendance ?? '', reason: p.absenceReason ?? '' }]),
    );
    this.summary = d.minutes?.summary ?? '';
    this.entries = (d.minutes?.entries ?? []).map((e) => ({ ...e, tagIds: [...e.tagIds] }));
    this.respondNote = this.me()?.responseNote ?? '';
  }

  /** Calls the server and shows the meeting it returns, with a message. */
  private run(call: Observable<unknown>, message: string, close = true): void {
    call.subscribe({
      next: (d) => {
        this.show(d as MeetingDetail);
        this.notice.set(message);
        if (close) {
          this.modal.set(null);
        }
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private base(): string {
    return `/reunions/meetings/${this.id()}`;
  }

  // ---- Infos ------------------------------------------------------------------------------------------------------

  protected openPostpone(): void {
    const m = this.d()?.meeting;
    if (!m) {
      return;
    }
    this.postponeForm = { meetingDate: m.meetingDate, startsAt: m.startsAt.slice(0, 5), endsAt: m.endsAt.slice(0, 5), reason: '' };
    this.modal.set('postpone');
  }

  protected openCancel(): void {
    this.cancelForm = { reason: '', wholeSeries: false };
    this.modal.set('cancel');
  }

  /** A modal closed by its cross or Échap. */
  protected closeModal(open: boolean): void {
    if (!open) {
      this.modal.set(null);
    }
  }

  protected postpone(): void {
    this.run(this.api.post(`${this.base()}/postpone`, this.postponeForm), 'Réunion reportée : les participants sont prévenus.');
  }

  protected cancel(): void {
    this.run(this.api.post(`${this.base()}/cancel`, this.cancelForm), 'Réunion annulée : les participants sont prévenus.');
  }

  protected downloadIcs(): void {
    this.api.getBlob(`${this.base()}/invite.ics`).subscribe((b) => saveBlob(b, 'reunion.ics'));
  }

  // ---- Participants -----------------------------------------------------------------------------------------------

  protected respond(response: ParticipantResponse): void {
    this.run(this.api.post(`${this.base()}/respond`, { response, note: this.respondNote || null }), `Réponse enregistrée : ${RESPONSE_LABEL[response]}.`);
  }

  protected openInvite(): void {
    this.inviteKeys = [];
    this.guest = { name: '', email: '' };
    this.inviteRequired = true;
    if (!this.picker()) {
      this.api.get<Picker>('/me/recipients', { mode: 'meeting' }).subscribe((p) => this.picker.set(p));
    }
    this.modal.set('invite');
  }

  protected invite(): void {
    const guest = this.guest.email.trim() ? { ...this.guest, required: this.inviteRequired } : null;
    this.run(
      this.api.post(`${this.base()}/participants`, { keys: this.inviteKeys, required: this.inviteRequired, guest }),
      'Invitations envoyées.',
    );
  }

  protected setRequired(participantId: string, required: boolean): void {
    this.run(this.api.put(`${this.base()}/participants/${participantId}`, { required }), 'Participant mis à jour.', false);
  }

  protected async uninvite(participantId: string, name: string): Promise<void> {
    if (await this.confirm.ask({ title: 'Retirer le participant', message: `Retirer ${name} de la réunion ? Il ou elle est prévenu(e).`, confirmLabel: 'Retirer', danger: true })) {
      this.run(this.api.delete(`${this.base()}/participants/${participantId}`), `${name} est retiré(e).`, false);
    }
  }

  protected remind(): void {
    this.api.post<{ count: number }>(`${this.base()}/remind`, { onlyPending: this.remindPending }).subscribe({
      next: (r) => this.notice.set(`Rappel envoyé à ${r.count} personne(s).`),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected saveAttendance(): void {
    const lines = Object.entries(this.attendance)
      .filter(([, v]) => v.attendance)
      .map(([participantId, v]) => ({ participantId, attendance: v.attendance, reason: v.reason || null }));
    this.run(this.api.put(`${this.base()}/attendance`, { lines }), 'Présences enregistrées.', false);
  }

  // ---- Ordre du jour ----------------------------------------------------------------------------------------------

  protected openAgenda(item?: AgendaItem): void {
    this.agendaForm = item
      ? { id: item.id, title: item.title, presenterUserId: item.presenterUserId ?? '', durationMinutes: item.durationMinutes, notes: item.notes ?? '' }
      : { id: null, title: '', presenterUserId: '', durationMinutes: null, notes: '' };
    this.modal.set('agenda');
  }

  protected saveAgenda(): void {
    const f = this.agendaForm;
    const body = { title: f.title, presenterUserId: f.presenterUserId || null, durationMinutes: f.durationMinutes, notes: f.notes || null };
    this.run(
      f.id ? this.api.put(`${this.base()}/agenda/${f.id}`, body) : this.api.post(`${this.base()}/agenda`, body),
      'Ordre du jour mis à jour.',
    );
  }

  protected async deleteItem(item: AgendaItem): Promise<void> {
    if (await this.confirm.ask({ title: 'Retirer le point', message: `Retirer « ${item.title} » de l'ordre du jour ?`, confirmLabel: 'Retirer', danger: true })) {
      this.run(this.api.delete(`${this.base()}/agenda/${item.id}`), 'Point retiré.', false);
    }
  }

  protected moveItem(index: number, step: number): void {
    const ids = (this.d()?.agenda ?? []).map((a) => a.id);
    const target = index + step;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    this.run(this.api.put(`${this.base()}/agenda-order`, { itemIds: ids }), 'Ordre du jour réordonné.', false);
  }

  protected agendaMinutes(): number {
    return (this.d()?.agenda ?? []).reduce((t, a) => t + (a.durationMinutes ?? 0), 0);
  }

  // ---- Documents --------------------------------------------------------------------------------------------------

  protected openUpload(doc?: MeetingDocument): void {
    this.uploadForm = {
      title: doc?.title ?? '',
      agendaItemId: doc?.agendaItemId ?? '',
      confidential: doc?.confidential ?? false,
      documentKey: doc?.documentKey ?? '',
      file: null,
    };
    this.modal.set('upload');
  }

  protected pickUpload(event: Event): void {
    this.uploadForm.file = (event.target as HTMLInputElement).files?.[0] ?? null;
  }

  protected upload(): void {
    const f = this.uploadForm;
    if (!f.file) {
      return;
    }
    const form = new FormData();
    form.append('file', f.file);
    if (f.title) form.append('title', f.title);
    if (f.agendaItemId) form.append('agendaItemId', f.agendaItemId);
    form.append('confidential', String(f.confidential));
    if (f.documentKey) form.append('documentKey', f.documentKey);
    this.run(this.api.postForm(`${this.base()}/documents`, form), f.documentKey ? 'Nouvelle version ajoutée.' : 'Document ajouté.');
  }

  protected openDocument(versionId: string): void {
    this.api.get<{ url: string }>(`${this.base()}/documents/${versionId}/link`).subscribe({
      next: (l) => window.open(l.url, '_blank', 'noopener'),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected async deleteDocument(doc: MeetingDocument): Promise<void> {
    if (await this.confirm.ask({ title: 'Supprimer le document', message: `Supprimer « ${doc.title} » et ses ${doc.versions.length} version(s) ?`, confirmLabel: 'Supprimer', danger: true })) {
      this.run(this.api.delete(`${this.base()}/documents/${doc.documentKey}`), 'Document supprimé.', false);
    }
  }

  // ---- Compte rendu -----------------------------------------------------------------------------------------------

  protected addEntry(kind: EntryKind = 'POINT', agendaItemId: string | null = null): void {
    this.entries = [...this.entries, { id: null, kind, agendaItemId, text: '', tagIds: [] }];
  }

  /** One entry per point of the ordre du jour, to start the minutes. */
  protected entriesFromAgenda(): void {
    const done = new Set(this.entries.map((e) => e.agendaItemId));
    const added = (this.d()?.agenda ?? []).filter((a) => !done.has(a.id)).map((a) => ({ id: null, kind: 'POINT' as EntryKind, agendaItemId: a.id, text: '', tagIds: [] }));
    this.entries = [...this.entries, ...added];
  }

  protected removeEntry(index: number): void {
    this.entries = this.entries.filter((_, i) => i !== index);
  }

  protected toggleTag(list: string[], tagId: string): string[] {
    return list.includes(tagId) ? list.filter((t) => t !== tagId) : [...list, tagId];
  }

  protected saveMinutes(submit = false): void {
    const body = {
      summary: this.summary || null,
      entries: this.entries.filter((e) => e.text.trim()).map((e) => ({ id: e.id, kind: e.kind, agendaItemId: e.agendaItemId, text: e.text, tagIds: e.tagIds })),
    };
    this.api.put<MeetingDetail>(`${this.base()}/minutes`, body).subscribe({
      next: (d) => {
        if (submit) {
          this.run(this.api.post(`${this.base()}/minutes/submit`, {}), 'Compte rendu soumis à validation : les participants sont prévenus.');
        } else {
          this.show(d);
          this.notice.set('Brouillon enregistré.');
        }
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected review(): void {
    this.run(this.api.post(`${this.base()}/minutes/review`, this.reviewForm), this.reviewForm.verdict === 'APPROVED' ? 'Merci : votre accord est enregistré.' : 'Votre demande de correction est envoyée au rédacteur.');
  }

  protected openReview(verdict: 'APPROVED' | 'CHANGES_REQUESTED'): void {
    this.reviewForm = { verdict, comment: '' };
    this.modal.set('review');
  }

  protected minutesStep(step: 'validate' | 'publish' | 'reopen'): void {
    const text = { validate: 'Compte rendu validé.', publish: 'Compte rendu publié : les participants sont prévenus.', reopen: 'Compte rendu rouvert en brouillon.' }[step];
    this.run(this.api.post(`${this.base()}/minutes/${step}`, {}), text, false);
  }

  protected exportWord(): void {
    this.api.getBlob(`${this.base()}/minutes.doc`).subscribe({
      next: (b) => saveBlob(b, `compte-rendu-${this.d()?.meeting.recordNumber ?? ''}.doc`),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  /** The browser prints the minutes alone (choose « Enregistrer au format PDF »). */
  protected printPdf(): void {
    window.print();
  }

  // ---- Décisions et actions ---------------------------------------------------------------------------------------

  private emptyDecision(): DecisionForm {
    return { id: null, text: '', decidedOn: this.d()?.meeting.meetingDate ?? '', status: 'PENDING', projectId: this.d()?.meeting.projectId ?? '', tagIds: [] };
  }

  private emptyAction(): ActionForm {
    return { id: null, description: '', ownerUserId: '', dueDate: '', priority: 'MEDIUM', status: 'TODO', decisionId: '', projectId: this.d()?.meeting.projectId ?? '', tagIds: [] };
  }

  protected openDecision(dec?: Decision): void {
    this.decisionForm = dec
      ? { id: dec.id, text: dec.text, decidedOn: dec.decidedOn, status: dec.status, projectId: dec.projectId ?? '', tagIds: [...dec.tagIds] }
      : this.emptyDecision();
    this.modal.set('decision');
  }

  protected saveDecision(): void {
    const f = this.decisionForm;
    const body = { text: f.text, decidedOn: f.decidedOn || null, status: f.status, projectId: f.projectId || null, tagIds: f.tagIds };
    this.run(f.id ? this.api.put(`/reunions/decisions/${f.id}`, body) : this.api.post(`${this.base()}/decisions`, body), 'Décision enregistrée.');
  }

  protected setDecisionStatus(dec: Decision, status: DecisionStatus): void {
    const body = { text: dec.text, decidedOn: dec.decidedOn, status, projectId: dec.projectId, tagIds: dec.tagIds };
    this.run(this.api.put(`/reunions/decisions/${dec.id}`, body), `Décision : ${DECISION_LABEL[status]}.`, false);
  }

  protected async deleteDecision(dec: Decision): Promise<void> {
    if (await this.confirm.ask({ title: 'Supprimer la décision', message: `Supprimer « ${dec.text} » ?`, confirmLabel: 'Supprimer', danger: true })) {
      this.api.delete(`/reunions/decisions/${dec.id}`).subscribe({
        next: () => this.load(),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
  }

  protected openAction(a?: MeetingAction, decisionId = ''): void {
    this.actionForm = a
      ? { id: a.id, description: a.description, ownerUserId: a.ownerUserId, dueDate: a.dueDate, priority: a.priority, status: a.status, decisionId: a.decisionId ?? '', projectId: a.projectId ?? '', tagIds: [...a.tagIds] }
      : { ...this.emptyAction(), decisionId };
    this.modal.set('action');
  }

  protected saveAction(): void {
    const f = this.actionForm;
    const body = { description: f.description, ownerUserId: f.ownerUserId, dueDate: f.dueDate, priority: f.priority, status: f.status, decisionId: f.decisionId || null, projectId: f.projectId || null, tagIds: f.tagIds };
    if (f.id) {
      this.api.put(`/reunions/actions/${f.id}`, body).subscribe({
        next: () => {
          this.modal.set(null);
          this.notice.set('Action mise à jour.');
          this.load();
        },
        error: (e) => this.error.set(errorMessage(e)),
      });
    } else {
      this.run(this.api.post(`${this.base()}/actions`, body), 'Action ajoutée : son responsable est prévenu.');
    }
  }

  protected canChangeAction(a: MeetingAction): boolean {
    return !!this.flags()?.canManageActions || a.ownerUserId === this.myUserId();
  }

  protected setActionStatus(a: MeetingAction, status: ActionStatus): void {
    this.api.post(`/reunions/actions/${a.id}/status`, { status }).subscribe({
      next: () => {
        this.notice.set(`Action : ${ACTION_LABEL[status]}.`);
        this.load();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected openComment(a: MeetingAction): void {
    this.commentForm = { action: a, comment: '', file: null };
    this.modal.set('comment');
  }

  protected pickComment(event: Event): void {
    this.commentForm.file = (event.target as HTMLInputElement).files?.[0] ?? null;
  }

  protected sendComment(): void {
    const f = this.commentForm;
    if (!f.action) {
      return;
    }
    const form = new FormData();
    if (f.comment) form.append('comment', f.comment);
    if (f.file) form.append('file', f.file);
    this.api.postForm(`/reunions/actions/${f.action.id}/comments`, form).subscribe({
      next: () => {
        this.modal.set(null);
        this.notice.set('Commentaire ajouté.');
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected openHistory(a: MeetingAction): void {
    this.api.get<ActionEvent[]>(`/reunions/actions/${a.id}/history`).subscribe({
      next: (events) => this.history.set({ action: a, events }),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected openEventFile(e: ActionEvent): void {
    const a = this.history()?.action;
    if (!a) {
      return;
    }
    this.api.get<{ url: string }>(`/reunions/actions/${a.id}/history/${e.id}/link`).subscribe({
      next: (l) => window.open(l.url, '_blank', 'noopener'),
      error: (err) => this.error.set(errorMessage(err)),
    });
  }

  /** Carry-over: the later meetings the person can see. */
  protected openCarry(a: MeetingAction): void {
    this.carryForm = { action: a, meetingId: '' };
    const m = this.d()?.meeting;
    if (!m) {
      return;
    }
    this.api.get<MeetingRow[]>('/reunions/meetings', { scope: 'mine', from: m.meetingDate }).subscribe((rows) =>
      this.later.set(rows.filter((r) => r.id !== m.id && r.status !== 'CANCELLED')),
    );
    this.modal.set('carry');
  }

  protected carry(): void {
    const f = this.carryForm;
    if (!f.action) {
      return;
    }
    this.api.post(`/reunions/actions/${f.action.id}/carry-over`, { meetingId: f.meetingId }).subscribe({
      next: () => {
        this.modal.set(null);
        this.notice.set("Action reportée à l'ordre du jour de la réunion choisie.");
        this.load();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected actionsOf(decisionId: string | null): MeetingAction[] {
    return (this.d()?.actions ?? []).filter((a) => a.decisionId === decisionId);
  }
}
