import Image from "next/image";
import { cn } from "@/lib/utils";

/** Product photo, or an on-brand tonal placeholder until the admin uploads real photography. */
export function ProductImage({ src, alt, name, sizes, priority, className }: { src?: string | null; alt?: string | null; name: string; sizes: string; priority?: boolean; className?: string }) {
  if (!src) {
    return (
      <div role="img" aria-label={alt ?? name} className={cn("flex h-full w-full items-center justify-center bg-gradient-to-br from-surface to-blush/60 p-6 text-center", className)}>
        <span className="font-serif text-lg leading-snug text-clay/80">{name}</span>
      </div>
    );
  }
  return <Image src={src} alt={alt ?? name} fill sizes={sizes} priority={priority} className={cn("object-cover", className)} />;
}
