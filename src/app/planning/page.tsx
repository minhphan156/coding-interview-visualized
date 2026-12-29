import { DailyPlanningCard } from "@/components/daily-planning-card";

export default function Planning() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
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
      <DailyPlanningCard />
    </main>
  );
}
