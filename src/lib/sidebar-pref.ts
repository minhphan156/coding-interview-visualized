/** Desktop sidebar width preference. Expanded is the default. */

export const SIDEBAR_COLLAPSED_STORAGE_KEY =
  "coding-interview-visualized:sidebar-collapsed:v1";

/** Stored token for the collapsed rail. Anything else means expanded. */
export const SIDEBAR_COLLAPSED_VALUE = "1";

/** Stored token for the expanded panel. */
export const SIDEBAR_EXPANDED_VALUE = "0";

/**
 * True only for the collapsed token. Null, empty, and garbage all mean
 * expanded so a bad write never traps the nav in the rail.
 */
export function parseSidebarCollapsed(raw: string | null): boolean {
  return raw === SIDEBAR_COLLAPSED_VALUE;
}

export function serializeSidebarCollapsed(collapsed: boolean): string {
  return collapsed ? SIDEBAR_COLLAPSED_VALUE : SIDEBAR_EXPANDED_VALUE;
}
