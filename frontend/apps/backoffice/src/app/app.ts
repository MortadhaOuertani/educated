import { Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SessionService } from '@edu/core';
import { ShellComponent } from '@edu/ui';
import { buildNav } from './core/access';

@Component({
  selector: 'edu-root',
  imports: [ShellComponent, RouterOutlet],
  templateUrl: './app.html',
})
export class App {
  private readonly session = inject(SessionService);

  protected readonly navItems = computed(() => buildNav((type, operation) => this.session.can(type, operation)));

  protected readonly hasAccess = computed(() => {
    const me = this.session.me();
    return !!me && (me.administrative || Object.keys(me.permissions).length > 0);
  });
}
