import { of, Subject } from 'rxjs';
import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SessionService, ApiService, LiveNotification, LiveService } from '@edu/core';
import { ShellComponent } from './shell.component';
import { NavGroup, NavItem, groupOfUrl, timeAgo } from './shell.model';

@Component({
  imports: [ShellComponent],
  template: `<edu-shell title="Espace étudiant" [navItems]="items"><p id="content">Bonjour</p></edu-shell>`,
})
class HostComponent {
  items: NavItem[] = [
    { label: 'Accueil', link: '/' },
    { label: 'Demandes de documents', link: '/demandes' },
  ];
}

function fakeSession(status: 'loading' | 'ready' | 'error') {
  return {
    status: signal(status),
    error: signal('Connexion impossible au serveur d’authentification (Keycloak).'),
    establishments: signal([
      {
        id: 'e1',
        code: 'TEKUP',
        name: { fr: 'TEK-UP University', en: null, ar: null },
      },
    ]),
    selectedEstablishmentId: signal('e1'),
    displayName: computed(() => 'Demo Student'),
    otherPortals: computed(() => []),
    me: signal(null),
    logout: vi.fn(),
    switchEstablishment: vi.fn(),
  };
}

describe('ShellComponent', () => {
  function render(status: 'loading' | 'ready' | 'error') {
    const session = fakeSession(status);
    const live = {
      start: vi.fn(),
      notifications: new Subject<LiveNotification>(),
      chatMessages: new Subject(),
      work: new Subject(),
    };
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideRouter([]),
        { provide: SessionService, useValue: session },
        { provide: ApiService, useValue: { get: (path: string) => of(path.endsWith('count') ? { count: 0 } : []) } },
        { provide: LiveService, useValue: live },
      ],
    });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    return { element: fixture.nativeElement as HTMLElement, session, live, fixture };
  }

  it('waits for the sign-in before showing the page', () => {
    const { element } = render('loading');
    expect(element.textContent).toContain('Connexion…');
    expect(element.querySelector('#content')).toBeNull();
  });

  it('explains when Keycloak cannot be reached', () => {
    const { element } = render('error');
    expect(element.textContent).toContain('Connexion impossible');
    expect(element.textContent).toContain('Keycloak');
  });

  it('shows the user, the menu and the page once signed in', () => {
    const { element, session } = render('ready');
    expect(element.textContent).toContain('Demo Student');
    expect(element.textContent).toContain('TEK-UP University');
    expect(element.querySelectorAll('.edu-nav a').length).toBe(2);
    expect(element.querySelector('.edu-breadcrumb')?.textContent).toContain('Accueil');
    expect(element.querySelector('#content')?.textContent).toBe('Bonjour');

    (
      Array.from(element.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Se déconnecter'),
      ) as HTMLButtonElement
    ).click();
    expect(session.logout).toHaveBeenCalled();
  });

  it('opens the live connection and shows a new notification as it arrives', () => {
    const { element, live, fixture } = render('ready');
    expect(live.start).toHaveBeenCalled();

    live.notifications.next({
      id: 'n1',
      type: 'GRADE',
      title: 'Notes publiées',
      body: 'Bases de données : votre note est disponible.',
      targetType: 'GradeGrid',
      targetId: 'g1',
      createdAt: '2026-11-22T17:00:00Z',
    });
    fixture.detectChanges();

    expect(element.querySelector('.edu-toast')?.textContent).toContain('Notes publiées');
    expect(element.querySelector('.edu-bell-count')?.textContent?.trim()).toBe('1');
  });
});

describe('groupOfUrl', () => {
  const groups: NavGroup[] = [
    { label: 'Accueil', icon: 'home', items: [{ label: 'Tableau de bord', link: '/' }] },
    { label: 'Scolarité', icon: 'users', items: [{ label: 'Apprenants', link: '/apprenants' }] },
    { label: 'Pédagogie', icon: 'book', items: [{ label: 'Emplois du temps', link: '/emplois' }] },
  ];

  it('finds the module of a page and of its sub-pages, ignoring the query', () => {
    expect(groupOfUrl(groups, '/apprenants')?.label).toBe('Scolarité');
    expect(groupOfUrl(groups, '/apprenants/42?tab=notes')?.label).toBe('Scolarité');
    expect(groupOfUrl(groups, '/?iss=x')?.label).toBe('Accueil');
  });

  it('does not take a page for another one that starts the same way', () => {
    expect(groupOfUrl(groups, '/emplois-du-temps')).toBeNull();
  });
});

describe('timeAgo', () => {
  const now = new Date(2026, 10, 22, 18, 0);

  it('says how long ago, then the date after a day', () => {
    expect(timeAgo(new Date(2026, 10, 22, 17, 59, 40).toISOString(), now)).toBe("à l'instant");
    expect(timeAgo(new Date(2026, 10, 22, 17, 55).toISOString(), now)).toBe('il y a 5 min');
    expect(timeAgo(new Date(2026, 10, 22, 15, 0).toISOString(), now)).toBe('il y a 3 h');
    expect(timeAgo(new Date(2026, 10, 12, 9, 0).toISOString(), now)).toBe('12/11');
  });
});
