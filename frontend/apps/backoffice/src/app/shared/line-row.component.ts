import { Component, input, model } from '@angular/core';
import { IconComponent } from '@edu/ui';

/** A bar cut in parts (in fixed colours), out of a total, and the words that say it. */
export interface LineBar {
  parts: number[];
  total: number;
  text: string;
}

/**
 * One record on a line of its own (study plan screens): its number or colour, its name, a few named values, a bar and
 * its actions (the content). `expandable` shows the lines put inside (edu-line-row) when opened; `lineExtra` is a
 * badge or a field between the bar and the actions.
 */
@Component({
  selector: 'edu-line-row',
  imports: [IconComponent],
  templateUrl: './line-row.component.html',
  host: { class: 'line-row', '[class.is-open]': 'expandable() && open()' },
})
export class LineRowComponent {
  readonly name = input.required<string>();
  readonly detail = input('');
  readonly lead = input<number | string | null>(null);
  readonly color = input<string | null>(null);
  readonly cells = input<[string, string | number | null | undefined][]>([]);
  readonly bar = input<LineBar | null>(null);
  readonly expandable = input(false);
  readonly open = model(false);
}
