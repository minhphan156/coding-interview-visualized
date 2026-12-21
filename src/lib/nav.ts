// Curriculum model for the app shell (sidebar, breadcrumbs, prev/next).
//
// One source of truth for where pages live in the course order, so the
// sidebar, the breadcrumb trail, and the prev/next footer can never
// disagree with each other.
//
// Note on routes that deliberately do NOT appear here:
// /system-design/networking and /system-design/flash-cards are legacy
// redirects into the consolidated /system-design quiz session (see their
// page.tsx files), so listing them would duplicate the quiz item.

export type NavItem = {
  id: string;
  label: string;
  href: string;
  /** One-line description shown under the label in the sidebar. */
  blurb: string;
};

export type NavGroup = {
  id: string;
  label: string;
  items: NavItem[];
};

export const NAV_GROUPS: NavGroup[] = [
  {
    id: "coding",
    label: "Coding",
    items: [
      {
        id: "problems",
        label: "Problem library",
        href: "/",
        blurb: "Animated solution walkthroughs",
      },
      {
        id: "planning",
        label: "Daily planning",
        href: "/planning",
        blurb: "Today's study plan and review",
      },
    ],
  },
  {
    id: "system-design",
    label: "System Design",
    items: [
      {
        id: "quiz",
        label: "Quiz & learning path",
        href: "/system-design",
        blurb: "Networking lessons + flash cards",
      },
      {
        id: "api-design",
        label: "API Design study notes",
        href: "/system-design/api-design",
        blurb: "17 topics, diagrams, self-checks",
      },
      {
        id: "data-modeling",
        label: "Data Modeling study notes",
        href: "/system-design/data-modeling",
        blurb: "12 topics, visuals, self-checks",
      },
      {
        id: "db-indexing",
        label: "Database Indexing study notes",
        href: "/system-design/db-indexing",
        blurb: "12 topics, visuals, self-checks",
      },
      {
        id: "db-indexing-simulator",
        label: "DB Indexing simulator",
        href: "/system-design/db-indexing/simulator",
        blurb: "Run queries, count page reads",
      },
      {
        id: "sharding",
        label: "Sharding study notes",
        href: "/system-design/sharding",
        blurb: "12 topics, visuals, self-checks",
      },
      {
        id: "sharding-simulator",
        label: "Sharding simulator",
        href: "/system-design/sharding/simulator",
        blurb: "Tap a request, watch router + shards",
      },
      {
        id: "caching",
        label: "Caching study notes",
        href: "/system-design/caching",
        blurb: "13 topics, visuals, self-checks",
      },
      {
        id: "caching-simulator",
        label: "Caching simulator",
        href: "/system-design/caching/simulator",
        blurb: "Miss/hit, stampede, eviction, hot keys",
      },
      {
        id: "api-simulator",
        label: "API simulator",
        href: "/system-design/api-design/simulator",
        blurb: "Tap a phone, watch the wire + DB",
      },
      {
        id: "infographics",
        label: "Infographics",
        href: "/system-design/infographics",
        blurb: "Visual explanations to flip through",
      },
    ],
  },
];

/** Flat curriculum order — drives the prev/next footer. */
export const NAV_ORDER: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

/** Trailing-slash-insensitive pathname (Pages export uses trailingSlash). */
export function normalizePath(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

/**
 * Which sidebar item is active for a pathname. Problem detail pages belong
 * to the Problem library; unknown routes highlight nothing.
 */
export function activeNavId(pathname: string): string | null {
  const path = normalizePath(pathname);
  if (path.startsWith("/problems/")) return "problems";
  return NAV_ORDER.find((item) => item.href === path)?.id ?? null;
}

export type Crumb = { label: string; href?: string };

function prettifySlug(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** Breadcrumb trail with real links; the last crumb is the current page. */
export function breadcrumbsFor(pathname: string): Crumb[] {
  const path = normalizePath(pathname);
  const home: Crumb = { label: "Home", href: "/" };

  if (path === "/") return [{ label: "Home" }];
  if (path === "/planning") return [home, { label: "Daily planning" }];
  if (path.startsWith("/problems/")) {
    const slug = path.slice("/problems/".length).split("/")[0];
    return [home, { label: "Problem library", href: "/" }, { label: prettifySlug(slug) || "Problem" }];
  }
  if (path === "/system-design") return [home, { label: "System Design" }];
  if (path === "/system-design/api-design") {
    return [home, { label: "System Design", href: "/system-design" }, { label: "API Design" }];
  }
  if (path === "/system-design/data-modeling") {
    return [home, { label: "System Design", href: "/system-design" }, { label: "Data Modeling" }];
  }
  if (path === "/system-design/db-indexing") {
    return [home, { label: "System Design", href: "/system-design" }, { label: "Database Indexing" }];
  }
  if (path === "/system-design/db-indexing/simulator") {
    return [
      home,
      { label: "System Design", href: "/system-design" },
      { label: "Database Indexing", href: "/system-design/db-indexing" },
      { label: "Simulator" },
    ];
  }
  if (path === "/system-design/sharding") {
    return [home, { label: "System Design", href: "/system-design" }, { label: "Sharding" }];
  }
  if (path === "/system-design/sharding/simulator") {
    return [
      home,
      { label: "System Design", href: "/system-design" },
      { label: "Sharding", href: "/system-design/sharding" },
      { label: "Simulator" },
    ];
  }
  if (path === "/system-design/caching") {
    return [home, { label: "System Design", href: "/system-design" }, { label: "Caching" }];
  }
  if (path === "/system-design/caching/simulator") {
    return [
      home,
      { label: "System Design", href: "/system-design" },
      { label: "Caching", href: "/system-design/caching" },
      { label: "Simulator" },
    ];
  }
  if (path === "/system-design/api-design/simulator") {
    return [
      home,
      { label: "System Design", href: "/system-design" },
      { label: "API Design", href: "/system-design/api-design" },
      { label: "Simulator" },
    ];
  }
  if (path === "/system-design/infographics") {
    return [home, { label: "System Design", href: "/system-design" }, { label: "Infographics" }];
  }
  // Unknown route (404): Home alone as aria-current would claim the
  // visitor is on Home; name the miss instead.
  return [home, { label: "Not found" }];
}

/**
 * Previous/next sibling in curriculum order. Only the curriculum
 * pages get a footer; problem detail pages (and anything unknown) get
 * neither, so the footer never points somewhere misleading.
 */
export function prevNextFor(pathname: string): { prev?: NavItem; next?: NavItem } {
  const path = normalizePath(pathname);
  const index = NAV_ORDER.findIndex((item) => item.href === path);
  if (index === -1) return {};
  return {
    prev: index > 0 ? NAV_ORDER[index - 1] : undefined,
    next: index < NAV_ORDER.length - 1 ? NAV_ORDER[index + 1] : undefined,
  };
}
