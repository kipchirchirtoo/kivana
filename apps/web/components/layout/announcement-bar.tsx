"use client";
import { useEffect, useState } from "react";

export function AnnouncementBar({ messages }: { messages: string[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (messages.length < 2) return;
    const t = setInterval(() => setI((n) => (n + 1) % messages.length), 5000);
    return () => clearInterval(t);
  }, [messages.length]);
  if (!messages.length) return null;
  return (
    <div className="bg-night px-4 py-2.5 text-center font-sans text-[12px] font-medium tracking-[0.24px] text-white" role="status">
      <span key={i} className="inline-block animate-fade-up">{messages[i]}</span>
    </div>
  );
}
