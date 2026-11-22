import { Component, input } from '@angular/core';
import { Tile } from './tiles.model';

/**
 * A row of tesserae: one small square per fact (a session, an installment, a student), coloured by its state.
 * The row is a list for screen readers, with `summary` read once instead of every tile.
 */
@Component({
  selector: 'edu-tiles',
  templateUrl: './tiles.component.html',
})
export class TilesComponent {
  readonly tiles = input.required<Tile[]>();
  /** What the row says in words, e.g. "2 absences sur 12 séances". */
  readonly summary = input.required<string>();
  readonly large = input(false);
}
