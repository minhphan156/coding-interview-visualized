import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";

// Gitignored: planning stays on this machine and is never pushed.
const PLANNING_FILE = path.join(process.cwd(), "planning.json");

/** Daily planning entry - sanitize and normalize the data */
interface PlanningEntry {
  date: string; // ISO date string (YYYY-MM-DD)
  leetcode: {
    problems: string[]; // problem slugs
    minutes: number;
    completed: boolean;
  };
  systemDesign: {
    topic: string; // system design topic
    notes: string[]; // note references
    completed: boolean;
  };
  backendProject: {
    project: string; // project name (AWS/APIs/SQL)
    tasks: string[];
    completed: boolean;
  };
  review: {
    completed: boolean;
    notes: string;
  };
}

/** Sanitize and validate planning entry */
function sanitize(value: unknown): PlanningEntry {
  const now = new Date();
  const today = now.toISOString().split("T")[0]; // YYYY-MM-DD

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return createDefaultEntry(today);
  }

  const entry = value as Partial<PlanningEntry>;

  return {
    date: entry.date || today,
    leetcode: {
      problems: Array.isArray(entry.leetcode?.problems) ? entry.leetcode.problems : [],
      minutes: typeof entry.leetcode?.minutes === "number" ? entry.leetcode.minutes : 30,
      completed: entry.leetcode?.completed || false,
    },
    systemDesign: {
      topic: entry.systemDesign?.topic || "System Design Basics",
      notes: Array.isArray(entry.systemDesign?.notes) ? entry.systemDesign.notes : [],
      completed: entry.systemDesign?.completed || false,
    },
    backendProject: {
      project: entry.backendProject?.project || "MUSE Project",
      tasks: Array.isArray(entry.backendProject?.tasks) ? entry.backendProject.tasks : [],
      completed: entry.backendProject?.completed || false,
    },
    review: {
      completed: entry.review?.completed || false,
      notes: entry.review?.notes || "",
    },
  };
}

/** Create a default planning entry */
function createDefaultEntry(date: string): PlanningEntry {
  return {
    date,
    leetcode: {
      problems: [],
      minutes: 30,
      completed: false,
    },
    systemDesign: {
      topic: "Review system design principles",
      notes: [],
      completed: false,
    },
    backendProject: {
      project: "MUSE Project",
      tasks: [],
      completed: false,
    },
    review: {
      completed: false,
      notes: "",
    },
  };
}

/** Get all planning entries */
export async function GET() {
  await connection();
  try {
    const data = JSON.parse(await readFile(PLANNING_FILE, "utf8"));
    return Response.json({ entries: Array.isArray(data) ? data : [sanitize(data)] });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") {
      const today = new Date().toISOString().split("T")[0];
      return Response.json({ entries: [createDefaultEntry(today)] });
    }
    return Response.json({ error: "Couldn't read planning.json." }, { status: 500 });
  }
}

/** Save planning entries */
export async function PUT(req: Request) {
  let entries: PlanningEntry[];
  try {
    const data = await req.json();
    if (!Array.isArray(data)) {
      return Response.json({ error: "Expected an array of planning entries." }, { status: 400 });
    }
    entries = data.map(sanitize);
  } catch {
    return Response.json({ error: "Expected a valid JSON array of planning entries." }, { status: 400 });
  }

  try {
    const tmp = `${PLANNING_FILE}.tmp`;
    const readable = entries.map(entry => ({
      date: entry.date,
      leetcode: {
        problems: entry.leetcode.problems,
        minutes: entry.leetcode.minutes,
        completed: entry.leetcode.completed,
      },
      systemDesign: {
        topic: entry.systemDesign.topic,
        notes: entry.systemDesign.notes,
        completed: entry.systemDesign.completed,
      },
      backendProject: {
        project: entry.backendProject.project,
        tasks: entry.backendProject.tasks,
        completed: entry.backendProject.completed,
      },
      review: {
        completed: entry.review.completed,
        notes: entry.review.notes,
      },
    }));
    await writeFile(tmp, `${JSON.stringify(readable, null, 2)}\n`, "utf8");
    await rename(tmp, PLANNING_FILE);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Couldn't write planning.json." }, { status: 500 });
  }
}
