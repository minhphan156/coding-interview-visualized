import { redirect } from "next/navigation";

// S7: old route redirects to the consolidated /system-design/ session.
export default function FlashCardsRedirect() {
  redirect("/system-design/");
}