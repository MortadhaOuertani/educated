import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { addDays, ApiService, errorMessage, isoDate, SESSION_TYPE } from '@edu/core';
import { Assignment } from '../../shared/assignment.model';
import { Material, JournalEntry, Homework, Session, MATERIAL_TYPES } from './classes.model';

/** Mes classes: for each subject taught, course materials, the course journal and homework. */
@Component({
  selector: 'edu-classes-page',
  imports: [DatePipe, FormsModule],
  templateUrl: './classes.page.html',
})
export class ClassesPage {
  protected readonly sessionTypes = SESSION_TYPE;
  private readonly api = inject(ApiService);

  protected readonly materialTypes = MATERIAL_TYPES;
  protected readonly assignments = signal<Assignment[]>([]);
  protected readonly selected = signal<Assignment | null>(null);
  protected readonly materials = signal<Material[]>([]);
  protected readonly journal = signal<JournalEntry[]>([]);
  protected readonly homework = signal<Homework[]>([]);
  protected readonly recentSessions = signal<Session[]>([]);
  protected readonly error = signal<string | null>(null);

  protected materialTitle = '';
  protected materialType = 'COURSE';
  protected file: File | null = null;
  protected journalSessionId = '';
  protected journalContent = '';
  protected homeworkTitle = '';
  protected homeworkDue = '';

  constructor() {
    this.api.get<Assignment[]>('/teacher/assignments').subscribe({
      next: (list) => this.assignments.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected select(assignment: Assignment): void {
    this.selected.set(assignment);
    this.loadDetails(assignment);
    const today = new Date();
    this.api.get<Session[]>('/teacher/sessions', { from: isoDate(addDays(today, -14)), to: isoDate(today) }).subscribe({
      next: (sessions) => this.recentSessions.set(sessions.filter((s) => s.teachingAssignmentId === assignment.id)),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected pickFile(event: Event): void {
    this.file = (event.target as HTMLInputElement).files?.[0] ?? null;
  }

  protected upload(assignment: Assignment): void {
    if (!this.file) {
      return;
    }
    const form = new FormData();
    form.append('title', this.materialTitle);
    form.append('materialType', this.materialType);
    form.append('file', this.file);
    this.api.postForm(`/teacher/assignments/${assignment.id}/materials`, form).subscribe({
      next: () => {
        this.materialTitle = '';
        this.file = null;
        this.loadDetails(assignment);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected writeJournal(assignment: Assignment): void {
    const body = {
      sessionOccurrenceId: this.journalSessionId,
      content: this.journalContent,
    };
    this.api.post(`/teacher/assignments/${assignment.id}/journal`, body).subscribe({
      next: () => {
        this.journalSessionId = '';
        this.journalContent = '';
        this.loadDetails(assignment);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected giveHomework(assignment: Assignment): void {
    const body = {
      title: this.homeworkTitle,
      assignedDate: isoDate(new Date()),
      dueDate: this.homeworkDue || null,
    };
    this.api.post(`/teacher/assignments/${assignment.id}/homework`, body).subscribe({
      next: () => {
        this.homeworkTitle = '';
        this.homeworkDue = '';
        this.loadDetails(assignment);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadDetails(assignment: Assignment): void {
    const fail = (e: unknown) => this.error.set(errorMessage(e));
    this.api.get<Material[]>(`/teacher/assignments/${assignment.id}/materials`).subscribe({
      next: (list) => this.materials.set(list),
      error: fail,
    });
    this.api.get<JournalEntry[]>(`/teacher/assignments/${assignment.id}/journal`).subscribe({
      next: (list) => this.journal.set(list),
      error: fail,
    });
    this.api.get<Homework[]>(`/teacher/assignments/${assignment.id}/homework`).subscribe({
      next: (list) => this.homework.set(list),
      error: fail,
    });
  }
}
