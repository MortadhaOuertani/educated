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
    { label: 'Vie du campus', link: '/vie-campus', icon: 'coffee' },
    { label: 'Messages', link: '/messages', icon: 'message', main: true },
    { label: 'Notifications', link: '/notifications', icon: 'bell' },
    { label: 'Mon profil', link: '/profil', icon: 'user' },
  ];
  protected readonly isTeacher = computed(() => this.session.me()?.personType === 'TEACHER');
}
