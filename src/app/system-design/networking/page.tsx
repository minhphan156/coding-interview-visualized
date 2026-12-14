import type { Metadata } from "next";
import { NetworkingStudy } from "@/components/networking-study";

export const metadata: Metadata = {
  title: "Networking: SSE vs WebSocket — Coding Interview Visualized",
  description:
    "A bite-size study path relearning Server-Sent Events vs WebSocket, HTTPS/TLS/WSS, TCP SYN/ACK, OSI layers, and heartbeat — built from Minh's Dec 14, 2026 conversation.",
};

export default function NetworkingStudyPage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
      <NetworkingStudy />
    </main>
  );
}
