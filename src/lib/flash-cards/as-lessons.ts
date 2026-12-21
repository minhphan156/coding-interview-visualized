// S7: flash-card deck converted into the same lesson/question format the
// networking study path uses, so all 146 cards live inside ONE session.
// prompt=question, correct+distractors=options, hints→explain feedback,
// worked=explanatory feedback. Grouped by deck round (topics url/pay/rtc/http/net).
import type { Lesson, QuestionStep } from "@/lib/networking-study/lessons";
import { flashRounds } from "@/lib/flash-cards/deck";
import { choices } from "@/lib/flash-cards/quiz";

const TOPIC_LABEL: Record<string, string> = {
  url: "URL shortener",
  pay: "Payments",
  rtc: "Realtime calls",
  http: "HTTP state",
  net: "Networking layers",
  api: "API design",
};

function topicOf(id: string): string {
  const prefix = id.split("-")[0];
  return TOPIC_LABEL[prefix] ?? "System design";
}

export const flashLessons: Lesson[] = flashRounds.map((round) => {
  const questions: QuestionStep[] = round.items.map((card, cardIndex) => {
    const opts = choices(card, cardIndex);
    const correctIdx = opts.indexOf(card.correct);
    return {
      kind: "question",
      id: `fc-${card.id}-r${round.round}`,
      tag: topicOf(card.id),
      prompt: card.prompt,
      choices: opts,
      correct: correctIdx,
      explain: card.worked,
    };
  });
  return {
    id: `flash-round-${round.round}`,
    unit: round.unit ?? `Flash cards · Round ${round.round}`,
    title: round.title ?? `Round ${round.round}${round.reviewOnly ? " · Review" : ""}`,
    subtitle: `${round.items.length} cards · ${questions.map((q) => q.tag).filter((v, i, a) => a.indexOf(v) === i).join(", ")}`,
    recap: [],
    steps: questions,
  };
});

export const flashCardCount = flashRounds.reduce((n, r) => n + r.items.length, 0);