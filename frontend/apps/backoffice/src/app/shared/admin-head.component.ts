import { Component, input, output } from '@angular/core';
import { IconComponent, IconName } from '@edu/ui';

/** A figure of the header: how many records are in a state; choosing it filters the list. */
export interface AdminFigure {
  key: string;
  label: string;
  value: number;
}

/** The header of an administration screen: what it manages, its figures (which filter the list) and its button. */
@Component({
  selector: 'edu-admin-head',
  imports: [IconComponent],
  templateUrl: './admin-head.component.html',
})
export class AdminHeadComponent {
  readonly icon = input.required<IconName>();
  readonly title = input.required<string>();
  readonly hint = input('');
  readonly figures = input<AdminFigure[]>([]);
  /** The figure filtering the list ('' for all). */
  readonly chosen = input('');
  readonly pick = output<string>();
}
