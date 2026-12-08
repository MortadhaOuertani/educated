import { Component, DestroyRef, afterNextRender, computed, effect, inject, untracked } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SessionService } from '@edu/core';
import { IconComponent, ShellComponent } from '@edu/ui';
import { RecordActions } from './shared/record-actions.service';
import { CurrentYearService } from './core/current-year.service';
import { buildNavGroups } from './core/access';
import { startTableSelection } from './core/table-selection';

@Component({
  selector: 'edu-root',
  imports: [ShellComponent, RouterOutlet, IconComponent],
  templateUrl: './app.html',
})
export class App {
  private readonly session = inject(SessionService);

  protected readonly year = inject(CurrentYearService);
  protected readonly message = inject(RecordActions).message;
  protected readonly navGroups = computed(() =>
    buildNavGroups(
      (type, operation) => this.session.can(type, operation),
      (module) => this.session.isModuleVisible(module),
      (link) => this.session.isSectionVisible(link),
    ),
  );

  protected readonly hasAccess = computed(() => {
    const me = this.session.me();
    return !!me && (me.administrative || Object.keys(me.permissions).length > 0);
  });

  constructor() {
    // A selection column on every list table.
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => destroyRef.onDestroy(startTableSelection(document.body)));

    // The academic year shown in the top bar; loaded once the person is signed in.
    effect(() => {
      if (this.session.status() === 'ready' && this.hasAccess()) {
        untracked(() => this.year.load());
      }
    });
  }
}
