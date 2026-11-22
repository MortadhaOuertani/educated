import { IconName } from '../icon/icon.component';

export interface NavItem {
  label: string;
  link: string;
  /** Icon shown in the phone bottom bar and beside the label in the rail. */
  icon?: IconName;
  /** On phones, the first items marked as main are kept in the bottom bar; the rest go under "Plus". */
  main?: boolean;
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
  return items.filter((item) => item.main).slice(0, 4);
}
