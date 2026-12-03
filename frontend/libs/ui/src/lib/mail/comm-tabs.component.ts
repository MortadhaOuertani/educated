import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink, RouterLinkActive } from '@angular/router';

/**
 * The tabs of the back-office Communication pages (Messagerie, Actualités, Historique), shown when the route says
 * so (data.commTabs); the portals of teachers and students have them in their menu instead.
 */
@Component({
  selector: 'edu-comm-tabs',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './comm-tabs.component.html',
})
export class CommTabsComponent {
  protected readonly shown = !!inject(ActivatedRoute).snapshot.data['commTabs'];
}
