import { DailyNotepad } from "@/components/daily-notepad";
import { LearningDashboard } from "@/components/learning-dashboard";
import { ProblemLibrary } from "@/components/problem-library";
import { problems } from "@/problems";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="max-w-2xl">
        <p className="font-mono text-xs tracking-widest text-violet-300 uppercase">Coding Interview Visualized</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Watch each solution run, one line at a time.
        </h1>
        <p className="mt-3 text-muted-foreground text-pretty">
          Step through animated walkthroughs that sync the data structures with the code. Then turn on recall
          mode and try to write the next line from memory.
        </p>
        <p className="mt-4 text-sm text-muted-foreground">
          {problems.length} problem{problems.length === 1 ? "" : "s"} visualized
        </p>
      </div>
      <a
        href={`${process.env.NEXT_PUBLIC_GALLERY_BASE_PATH}/stride.html`}
        className="my-6 flex items-center justify-between gap-4 rounded-xl border border-violet-400/30 bg-violet-400/10 px-5 py-4 transition hover:bg-violet-400/20"
      >
        <span>
          <strong className="block text-violet-200">Stride · Daily study tracker</strong>
          <span className="text-sm text-muted-foreground">Focus timer, recall reviews and weekly progress</span>
        </span>
        <span aria-hidden="true">→</span>
      </a>
      <LearningDashboard />
      <DailyNotepad />
      <div className="mt-10">
        <ProblemLibrary />
      </div>
    </main>
  );
}
