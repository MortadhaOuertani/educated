import { Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SessionService } from '@edu/core';
import { NavItem, ShellComponent } from '@edu/ui';

@Component({
  selector: 'edu-root',
  imports: [ShellComponent, RouterOutlet],
  templateUrl: './app.html',
})
export class App {
  private readonly session = inject(SessionService);

  protected readonly navItems: NavItem[] = [
    { label: 'Accueil', link: '/', icon: 'home', main: true },
    { label: 'Emploi du temps', link: '/emploi-du-temps', icon: 'calendar', main: true },
    { label: 'Mes cours', link: '/cours', icon: 'book' },
    { label: 'Mes absences', link: '/absences', icon: 'check' },
    { label: 'Examens et notes', link: '/notes', icon: 'chart', main: true },
    { label: 'Mon stage', link: '/stage', icon: 'briefcase' },
    { label: 'Demandes de documents', link: '/demandes', icon: 'file' },
    { label: 'Paiements', link: '/paiements', icon: 'wallet' },
    { label: 'Messagerie', link: '/messages', icon: 'message' },
    { label: 'Actualités', link: '/actualites', icon: 'megaphone' },
    { label: 'Dossier d’admission', link: '/admission', icon: 'upload' },
    { label: 'Vie du campus', link: '/vie-campus', icon: 'coffee' },
    { label: 'Mon profil', link: '/profil', icon: 'user' },
  ];

  protected readonly isStudent = computed(() => this.session.me()?.personType === 'STUDENT');
  /** The pre-registration form: no menu, no sign-in. */
  protected readonly isPublic = computed(() => this.session.status() === 'public');
}
