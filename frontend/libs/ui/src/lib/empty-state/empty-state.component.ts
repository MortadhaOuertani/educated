import { Component, input } from '@angular/core';
import { IconComponent, IconName } from '../icon/icon.component';

/**
 * Empty state: what is missing, in plain words, and what usually happens next. Put a button or link inside the tag
 * when the person can do something about it. With an icon, the block is centred and roomier: use it when the
 * empty state is the whole content of the page (nothing chosen yet).
 */
@Component({
  selector: 'edu-empty-state',
  imports: [IconComponent],
  templateUrl: './empty-state.component.html',
})
export class EmptyStateComponent {
  readonly title = input.required<string>();
  readonly hint = input<string | null>(null);
  readonly icon = input<IconName | null>(null);
}
