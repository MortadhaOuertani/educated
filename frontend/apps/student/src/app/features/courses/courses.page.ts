import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ApiService, errorMessage, SESSION_TYPE } from '@edu/core';
import { IconComponent } from '@edu/ui';
import { Subject, Material, Homework } from './courses.model';

/** Mes cours: subjects of the class, course materials to download and homework. */
@Component({
  selector: 'edu-courses-page',
  imports: [DatePipe, IconComponent],
  templateUrl: './courses.page.html',
})
export class CoursesPage {
  protected readonly sessionTypes = SESSION_TYPE;
  private readonly api = inject(ApiService);

  protected readonly subjects = signal<Subject[]>([]);
  protected readonly materials = signal<Material[]>([]);
  protected readonly homework = signal<Homework[]>([]);
  protected readonly error = signal<string | null>(null);

  constructor() {
    const fail = (e: unknown) => this.error.set(errorMessage(e));
    this.api.get<Subject[]>('/student/subjects').subscribe({ next: (s) => this.subjects.set(s), error: fail });
    this.api.get<Material[]>('/student/materials').subscribe({ next: (m) => this.materials.set(m), error: fail });
    this.api.get<Homework[]>('/student/homework').subscribe({ next: (h) => this.homework.set(h), error: fail });
  }

  /** Asks for a short-lived download link, then opens it. */
  protected download(material: Material): void {
    this.api.get<{ url: string }>(`/student/materials/${material.id}/link`).subscribe({
      next: (link) => window.open(link.url, '_blank'),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
