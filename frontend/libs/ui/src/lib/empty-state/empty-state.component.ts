import { Component, input } from '@angular/core';

/**
 * Empty state: what is missing, in plain words, and what usually happens next. Put a button or link inside the tag
 * when the person can do something about it.
 */
@Component({
  selector: 'edu-empty-state',
  templateUrl: './empty-state.component.html',
})
export class EmptyStateComponent {
  readonly title = input.required<string>();
  readonly hint = input<string | null>(null);
}
