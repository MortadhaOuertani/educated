import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink, RouterLinkActive } from '@angular/router';

/**
 * The tabs of the back-office Actualités pages (Actualités, Historique), shown when the route says so
 * (data.commTabs). The messagerie is not among them: it opens from the messages icon of the top bar.
 */
@Component({
  selector: 'edu-comm-tabs',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './comm-tabs.component.html',
})
export class CommTabsComponent {
  protected readonly shown = !!inject(ActivatedRoute).snapshot.data['commTabs'];
}
