import { Component, input } from '@angular/core';
import { IconComponent, IconName } from '@edu/ui';

/** The header of an administration screen: what it manages and its button. */
@Component({
  selector: 'edu-admin-head',
  imports: [IconComponent],
  templateUrl: './admin-head.component.html',
})
export class AdminHeadComponent {
  readonly icon = input.required<IconName>();
  readonly title = input.required<string>();
  readonly hint = input('');
}
