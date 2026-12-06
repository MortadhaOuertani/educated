import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ApiService, SessionService } from '@edu/core';
import { NavGroup, ShellComponent } from '@edu/ui';
import { EnrollmentService } from './shared/enrollment.service';
import { PhotoService } from './shared/photo.service';

@Component({
  selector: 'edu-root',
  imports: [ShellComponent, RouterOutlet],
  templateUrl: './app.html',
})
export class App {
  private readonly session = inject(SessionService);
  protected readonly photo = inject(PhotoService);

  /**
   * The side menu in sections, as in the management space: a section opens on its screens. On phones the screens
   * marked `main` fill the bottom bar, the others go under « Plus ».
   */
  private readonly enrollment = inject(EnrollmentService);

  private readonly sections: NavGroup[] = [
    { label: 'Accueil', icon: 'home', items: [{ label: 'Accueil', link: '/', icon: 'home', main: true }] },
    {
      label: 'Ma scolarité',
      icon: 'cap',
      items: [
        { label: 'Emploi du temps', link: '/emploi-du-temps', icon: 'calendar', main: true },
        { label: 'Mes cours', link: '/cours', icon: 'book' },
        { label: 'Examens et notes', link: '/notes', icon: 'chart', main: true },
        { label: 'Mes absences', link: '/absences', icon: 'check' },
      ],
    },
    {
      label: 'Démarches',
      icon: 'file',
      items: [
        { label: 'Demandes de documents', link: '/demandes', icon: 'file' },
        { label: 'Réclamations', link: '/reclamations', icon: 'flag' },
        { label: 'Dossier d’admission', link: '/admission', icon: 'upload' },
      ],
    },
    {
      label: 'Mon stage',
      icon: 'briefcase',
      items: [{ label: 'Mon stage', link: '/stage', icon: 'briefcase' }],
    },
    {
      label: 'Finances',
      icon: 'wallet',
      items: [
        { label: 'Mes échéances', link: '/echeances', icon: 'calendar' },
        { label: 'Historique des paiements', link: '/paiements', icon: 'wallet' },
      ],
    },
    {
      label: 'Messagerie',
      icon: 'message',
      items: [{ label: 'Messagerie', link: '/messages', icon: 'message', main: true }],
    },
    {
      label: 'Vie étudiante',
      icon: 'megaphone',
      items: [
        { label: 'Actualités', link: '/actualites', icon: 'megaphone' },
        { label: 'Notifications', link: '/notifications', icon: 'bell' },
        { label: 'Vie du campus', link: '/vie-campus', icon: 'coffee' },
      ],
    },
  ];

  /** The menu, with the messagerie greyed out for a student who is not enrolled this year. */
  protected readonly navGroups = computed<NavGroup[]>(() =>
    this.enrollment.enrolled() === false
      ? this.sections.map((g) =>
          g.label === 'Messagerie'
            ? {
                ...g,
                items: g.items.map((i) => ({
                  ...i,
                  disabled: true,
                  disabledReason: 'Réservée aux étudiants inscrits cette année',
                })),
              }
            : g,
        )
      : this.sections,
  );

  private readonly api = inject(ApiService);
  /** The academic year shown in the top bar (« 2026-2027 »). */
  protected readonly yearCode = signal<string | null>(null);

  protected readonly isStudent = computed(() => this.session.me()?.personType === 'STUDENT');
  /** The pre-registration form: no menu, no sign-in. */
  protected readonly isPublic = computed(() => this.session.status() === 'public');

  constructor() {
    // The photo of the top bar, once the student is signed in.
    effect(() => {
      if (this.session.status() === 'ready' && this.isStudent()) {
        untracked(() => {
          this.photo.load();
          this.enrollment.load();
          this.api.get<{ yearCode: string | null }>('/me/academic-calendar').subscribe({
            next: (c) => this.yearCode.set(c.yearCode),
            error: () => this.yearCode.set(null),
          });
        });
      }
    });
  }
}
