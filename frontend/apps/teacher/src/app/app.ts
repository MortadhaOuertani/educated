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
    { label: 'Emploi du temps', link: '/seances', icon: 'calendar', main: true },
    { label: 'Mes classes', link: '/classes', icon: 'book' },
    { label: 'Notes et surveillances', link: '/notes', icon: 'chart', main: true },
    { label: 'Stages encadrés', link: '/stages', icon: 'briefcase' },
    { label: 'États de réalisation', link: '/etats', icon: 'clipboard' },
    { label: 'Mes honoraires', link: '/honoraires', icon: 'wallet' },
    { label: 'Messagerie', link: '/messages', icon: 'message' },
    { label: 'Actualités', link: '/actualites', icon: 'megaphone' },
    { label: 'Vie du campus', link: '/vie-campus', icon: 'coffee' },
    { label: 'Mon profil', link: '/profil', icon: 'user' },
  ];
  protected readonly isTeacher = computed(() => this.session.me()?.personType === 'TEACHER');
}
