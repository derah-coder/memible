/** The places in the bar at the bottom, from left to right. Adding sits between the second and third. */
export const tabs = ["home", "mine", "progress", "you"] as const;
export type Tab = (typeof tabs)[number];

export function isTab(view: string): view is Tab {
  return tabs.some((tab) => tab === view);
}
