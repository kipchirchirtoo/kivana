import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const buttonStyles = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-sans text-[12px] font-medium leading-4 tracking-[0.24px] transition-[opacity,background-color,color,border-color] duration-200 ease-phia disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-brand text-white hover:opacity-85",
        dark: "bg-cocoa text-white hover:opacity-85",
        outline: "border border-cocoa/30 text-cocoa hover:border-cocoa",
        ghost: "text-cocoa hover:bg-black/5",
        soft: "bg-white text-cocoa hover:bg-surface",
        danger: "bg-red-800 text-white hover:opacity-85",
        link: "rounded-none px-0 text-cocoa underline decoration-line underline-offset-4 hover:opacity-70",
      },
      size: { sm: "h-9 px-4", md: "h-11 px-[18px]", lg: "h-[52px] px-7 text-[14px]", icon: "h-10 w-10" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export const buttonClass = ({ className, ...o }: VariantProps<typeof buttonStyles> & { className?: string } = {}) => cn(buttonStyles(o), className);
