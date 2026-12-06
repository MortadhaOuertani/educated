import { IconName } from '../icon/icon.component';

export interface NavItem {
  label: string;
  link: string;
  /** Icon shown in the phone bottom bar and beside the label in the rail. */
  icon?: IconName;
  /** On phones, the first items marked as main are kept in the bottom bar; the rest go under "Plus". */
  main?: boolean;
  /** Shown greyed out and not clickable (with `disabledReason` as its tooltip), and left out on phones. */
  disabled?: boolean;
  disabledReason?: string;
}

/** A module of the back office (Scolarité, Pédagogie…): a header in the side menu that opens on its screens. */
export interface NavGroup {
  label: string;
  icon: IconName;
  items: NavItem[];
}

/** Two letters for the avatar circle: first letters of the first two words ("Demo Student" gives "DS"). */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('');
}

/** The items of the phone bottom bar: the main ones, at most four (the fifth slot is "Plus"). */
export function bottomBarItems(items: NavItem[]): NavItem[] {
  return items.filter((item) => item.main && !item.disabled).slice(0, 4);
}

/**
 * The group of the current page: the one holding the item whose link matches the address best (longest prefix).
 * The home ("/") only matches itself.
 */
export function groupOfUrl(groups: NavGroup[], url: string): NavGroup | null {
  const path = url.split(/[?#]/)[0];
  let best: { group: NavGroup; length: number } | null = null;
  for (const group of groups) {
    for (const item of group.items) {
      const matches = item.link === '/' ? path === '/' : path === item.link || path.startsWith(item.link + '/');
      if (matches && (!best || item.link.length > best.length)) {
        best = { group, length: item.link.length };
      }
    }
  }
  return best?.group ?? null;
}

/** A stable colour class for a person's initials circle (tone-0 to tone-5), so the same person keeps the same colour. */
export function toneOf(id: string): string {
  let sum = 0;
  for (const c of id) {
    sum += c.charCodeAt(0);
  }
  return 'tone-' + (sum % 6);
}

/** How long ago something happened, short: "à l'instant", "il y a 5 min", "il y a 3 h", then the date ("12/11"). */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) {
    return "à l'instant";
  }
  if (minutes < 60) {
    return `il y a ${minutes} min`;
  }
  if (minutes < 24 * 60) {
    return `il y a ${Math.floor(minutes / 60)} h`;
  }
  const date = new Date(iso);
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
}
