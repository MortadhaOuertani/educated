import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../icon/icon.component';
import { RowAction, actionIcons, actionLabels, actionTones } from '../icon/actions';

/**
 * The actions of one record, always visible, each with the icon it has on every screen:
 *   <edu-row-actions [actions]="actionsOf(room)" [of]="room.code" />
 * An action the person may not do is left out (null); one the record's state refuses stays, disabled, and says why.
 */
@Component({
  selector: 'edu-row-actions',
  imports: [IconComponent, RouterLink],
  templateUrl: './row-actions.component.html',
})
export class RowActionsComponent {
  readonly actions = input.required<(RowAction | null | false | undefined)[]>();
  /** The record, for the buttons' accessible names ("Modifier : A-101"). */
  readonly of = input<string | null>('');

  protected readonly icons = actionIcons;
  protected readonly tones = actionTones;
  protected readonly shown = computed(() =>
    this.actions()
      .filter((a): a is RowAction => !!a)
      .map((a) => ({ ...a, text: a.label ?? actionLabels[a.kind] })),
  );
}
