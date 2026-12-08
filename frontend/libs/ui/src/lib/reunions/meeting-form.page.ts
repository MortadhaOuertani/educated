import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService, SessionService, errorMessage } from '@edu/core';
import { IconComponent } from '../icon/icon.component';
import { Picker } from '../mail/mail.model';
import { RecipientPickerComponent } from '../mail/recipient-picker.component';
import { toastSignal } from '../toast/toast.service';
import {
  CATEGORY_LABEL,
  Department,
  LOCATION_LABEL,
  LocationKind,
  MeetingCategory,
  MeetingDetail,
  MeetingRow,
  MeetingType,
  RECURRENCE_LABEL,
  Recurrence,
  StructuralProject,
} from './reunions.model';

interface Room {
  id: string;
  code: string;
  name: string;
  capacity: number | null;
  active: boolean;
}

interface Guest {
  name: string;
  email: string;
  required: boolean;
}

interface AgendaLine {
  title: string;
  durationMinutes: number | null;
  notes: string;
}

/**
 * Plans a meeting (/reunions/nouvelle) or changes one (/reunions/:id/modifier): its type, subject, date and hours,
 * place (salle, bureau, labo or à distance with a visio link), project and department; when it is new, how it repeats,
 * who is invited (required or optional, by group, fonction, département or person, plus external guests) and its
 * ordre du jour. Everyone invited receives a notification and an e-mail with the invitation for their agenda.
 */
@Component({
  selector: 'edu-meeting-form-page',
  imports: [FormsModule, RouterLink, IconComponent, RecipientPickerComponent],
  templateUrl: './meeting-form.page.html',
})
export class MeetingFormPage {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);

  /** The meeting to change (route parameter), none for a new one. */
  readonly id = input<string>();

  protected readonly error = toastSignal('error');
  protected readonly types = signal<MeetingType[]>([]);
  protected readonly projects = signal<StructuralProject[]>([]);
  protected readonly departments = signal<Department[]>([]);
  protected readonly rooms = signal<Room[]>([]);
  protected readonly picker = signal<Picker | null>(null);
  protected readonly detail = signal<MeetingDetail | null>(null);
  protected readonly saving = signal(false);
  protected readonly required = signal<string[]>([]);
  protected readonly optional = signal<string[]>([]);

  protected readonly categories = Object.keys(CATEGORY_LABEL) as MeetingCategory[];
  protected readonly categoryLabel = CATEGORY_LABEL;
  protected readonly locationKinds = Object.keys(LOCATION_LABEL) as LocationKind[];
  protected readonly locationLabel = LOCATION_LABEL;
  protected readonly recurrences = Object.keys(RECURRENCE_LABEL) as Recurrence[];
  protected readonly recurrenceLabel = RECURRENCE_LABEL;

  protected title = '';
  protected purpose = '';
  protected typeId = '';
  protected projectId = '';
  protected departmentId = '';
  protected meetingDate = '';
  protected startsAt = '09:00';
  protected endsAt = '10:00';
  protected locationKind: LocationKind = 'ROOM';
  protected roomId = '';
  protected locationDetail = '';
  protected videoLink = '';
  protected writerUserId = '';
  protected confidential = false;
  protected applyToSeries = false;

  protected recurrence: Recurrence = 'NONE';
  protected repeatUntil = '';
  protected repeatDates: string[] = [];
  protected newDate = '';
  protected guests: Guest[] = [];
  protected agenda: AgendaLine[] = [{ title: '', durationMinutes: null, notes: '' }];

  protected readonly editing = computed(() => !!this.id());
  protected readonly typesByCategory = computed(() =>
    this.categories
      .map((c) => ({ category: c, types: this.types().filter((t) => t.category === c && (t.active || t.id === this.typeId)) }))
      .filter((g) => g.types.length),
  );
  /** Who can write the minutes: the people already invited (when the meeting is changed). */
  protected readonly writers = computed(() =>
    (this.detail()?.participants ?? []).flatMap((p) => (p.userId ? [{ userId: p.userId, name: p.name }] : [])),
  );

  constructor() {
    this.api.get<MeetingType[]>('/reunions/types').subscribe((t) => this.types.set(t));
    this.api.get<StructuralProject[]>('/reunions/projects').subscribe((p) => this.projects.set(p.filter((x) => x.active)));
    this.api.get<Department[]>('/reunions/departments').subscribe((d) => this.departments.set(d));
    if (this.session.can('Room', 'READ')) {
      this.api.get<Room[]>('/parametrage/rooms').subscribe((r) => this.rooms.set(r.filter((x) => x.active)));
    }
    effect(() => {
      const id = this.id();
      if (id) {
        this.api.get<MeetingDetail>(`/reunions/meetings/${id}`).subscribe({
          next: (d) => this.fill(d),
          error: (e) => this.error.set(errorMessage(e)),
        });
      } else {
        this.api.get<Picker>('/me/recipients', { mode: 'meeting' }).subscribe((p) => this.picker.set(p));
      }
    });
  }

  private fill(d: MeetingDetail): void {
    const m = d.meeting;
    this.detail.set(d);
    this.title = m.title;
    this.purpose = d.purpose ?? '';
    this.typeId = m.typeId;
    this.projectId = m.projectId ?? '';
    this.departmentId = m.departmentId ?? '';
    this.meetingDate = m.meetingDate;
    this.startsAt = m.startsAt.slice(0, 5);
    this.endsAt = m.endsAt.slice(0, 5);
    this.locationKind = m.locationKind;
    this.roomId = d.roomId ?? '';
    this.locationDetail = d.locationDetail ?? '';
    this.videoLink = m.videoLink ?? '';
    this.writerUserId = m.writerUserId ?? '';
    this.confidential = m.confidential;
  }

  protected addDate(): void {
    if (this.newDate && !this.repeatDates.includes(this.newDate)) {
      this.repeatDates = [...this.repeatDates, this.newDate].sort();
    }
    this.newDate = '';
  }

  protected removeDate(date: string): void {
    this.repeatDates = this.repeatDates.filter((d) => d !== date);
  }

  protected addGuest(): void {
    this.guests = [...this.guests, { name: '', email: '', required: true }];
  }

  protected removeGuest(index: number): void {
    this.guests = this.guests.filter((_, i) => i !== index);
  }

  protected addItem(): void {
    this.agenda = [...this.agenda, { title: '', durationMinutes: null, notes: '' }];
  }

  protected removeItem(index: number): void {
    this.agenda = this.agenda.filter((_, i) => i !== index);
  }

  protected moveItem(index: number, step: number): void {
    const target = index + step;
    if (target < 0 || target >= this.agenda.length) {
      return;
    }
    const items = [...this.agenda];
    [items[index], items[target]] = [items[target], items[index]];
    this.agenda = items;
  }

  /** Sum of the durations of the ordre du jour, against the length of the meeting. */
  protected agendaMinutes(): number {
    return this.agenda.reduce((t, a) => t + (a.durationMinutes ?? 0), 0);
  }

  protected meetingMinutes(): number {
    const [h1, m1] = this.startsAt.split(':').map(Number);
    const [h2, m2] = this.endsAt.split(':').map(Number);
    return h2 * 60 + m2 - (h1 * 60 + m1);
  }

  protected save(): void {
    const meeting = {
      title: this.title,
      purpose: this.purpose || null,
      typeId: this.typeId,
      projectId: this.projectId || null,
      departmentId: this.departmentId || null,
      meetingDate: this.meetingDate,
      startsAt: this.startsAt,
      endsAt: this.endsAt,
      locationKind: this.locationKind,
      roomId: this.locationKind === 'ROOM' ? this.roomId || null : null,
      locationDetail: this.locationDetail || null,
      videoLink: this.videoLink || null,
      writerUserId: this.writerUserId || null,
      confidential: this.confidential,
    };
    this.saving.set(true);
    const id = this.id();
    if (id) {
      this.api.put<MeetingDetail>(`/reunions/meetings/${id}`, { meeting, applyToSeries: this.applyToSeries }).subscribe({
        next: () => void this.router.navigate(['/reunions', id]),
        error: (e) => {
          this.saving.set(false);
          this.error.set(errorMessage(e));
        },
      });
      return;
    }
    const body = {
      meeting,
      recurrence: this.recurrence,
      repeatUntil: this.recurrence === 'WEEKLY' || this.recurrence === 'MONTHLY' ? this.repeatUntil || null : null,
      repeatDates: this.recurrence === 'CUSTOM' ? this.repeatDates : [],
      requiredKeys: this.required(),
      optionalKeys: this.optional(),
      guests: this.guests.filter((g) => g.email.trim()),
      agenda: this.agenda
        .filter((a) => a.title.trim())
        .map((a) => ({ title: a.title, presenterUserId: null, durationMinutes: a.durationMinutes, notes: a.notes || null })),
    };
    this.api.post<MeetingRow[]>('/reunions/meetings', body).subscribe({
      next: (rows) => void this.router.navigate(['/reunions', rows[0].id]),
      error: (e) => {
        this.saving.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }
}
