"use client";
import { Button } from "@/components/ui/primitives";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="container-page flex min-h-[60vh] flex-col items-center justify-center text-center">
      <h1 className="text-5xl">Something went wrong</h1>
      <p className="mt-4 text-muted">We hit an unexpected problem. Please try again.</p>
      <Button className="mt-8" onClick={reset}>Try again</Button>
    </div>
  );
}
