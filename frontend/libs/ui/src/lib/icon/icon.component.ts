import { Component, input } from '@angular/core';

/** The names of the icons drawn by IconComponent. */
export type IconName =
  | 'home'
  | 'tick'
  | 'paperclip'
  | 'image'
  | 'video'
  | 'reply'
  | 'play'
  | 'chevron-up'
  | 'calendar'
  | 'clock'
  | 'info'
  | 'pin'
  | 'book'
  | 'check'
  | 'chart'
  | 'briefcase'
  | 'file'
  | 'wallet'
  | 'bell'
  | 'message'
  | 'user'
  | 'users'
  | 'grid'
  | 'settings'
  | 'coffee'
  | 'sun'
  | 'moon'
  | 'logout'
  | 'menu'
  | 'close'
  | 'chevron-left'
  | 'chevron-right'
  | 'trophy'
  | 'clipboard'
  | 'megaphone'
  | 'upload'
  | 'cap'
  | 'trend'
  | 'search'
  | 'sidebar'
  | 'chevron-down'
  | 'plus'
  | 'filter'
  | 'edit'
  | 'trash'
  | 'eye'
  | 'approve'
  | 'refuse'
  | 'send'
  | 'copy'
  | 'download'
  | 'key'
  | 'refresh'
  | 'power'
  | 'ban'
  | 'more'
  | 'flag'
  | 'alert'
  | 'eye-off'
  | 'lock'
  | 'unlock'
  | 'star'
  | 'undo'
  | 'shield'
  | 'inbox';

/**
 * A line icon on a 24px grid, 1.75 stroke, drawn in the current text colour. Decorative by default
 * (aria-hidden); the control around it carries the accessible name.
 */
@Component({
  selector: 'edu-icon',
  templateUrl: './icon.component.html',
  host: { class: 'edu-icon', 'aria-hidden': 'true' },
})
export class IconComponent {
  readonly name = input.required<IconName>();
}
