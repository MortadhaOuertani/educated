import { Component, input } from '@angular/core';

/** Loading state shared by every screen: a row of empty tiles that brighten in turn, and what is being loaded. */
@Component({
  selector: 'edu-loading',
  templateUrl: './loading.component.html',
})
export class LoadingComponent {
  readonly label = input('Chargement…');
  protected readonly tiles = [1, 2, 3, 4, 5, 6, 7];
}
