import { Component } from '@angular/core';

/** The drawing of the welcome banner: a pile of books with a graduation cap and a plant. Decorative. */
@Component({
  selector: 'edu-welcome-art',
  templateUrl: './welcome-art.component.html',
  host: { class: 'welcome-art', 'aria-hidden': 'true' },
})
export class WelcomeArtComponent {}
