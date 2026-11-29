import type { Config } from "tailwindcss";

/** Design tokens taken from phia.com (see /design.txt). Legacy token names are kept so every page re-skins together. */
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ivory: "#fbf8fc",      // page background
        surface: "#f5f0fa",    // soft panels
        cocoa: "#2b2433",      // primary text / headings (Phia charcoal)
        clay: "#8a7f99",
        caramel: "#b3a9c2",
        ink: "#2b2433",
        muted: "#6e6479",
        blush: "#efe8fa",      // pale blue wash
        line: "#e9e2f2",
        brand: "#7b5cc4",      // Kivana violet: primary pills
        "brand-deep": "#4a3490",
        night: "#1c1526",      // deep plum feature band
        lilac: "#b9a2e6",      // Kivana lavender (jars, overlays)
        rose: "#e4608f",       // orchid pink
        gold: "#d9a86c",       // peach / gold
        teal: "#3f8fa8",       // blue butter
      },
      fontFamily: {
        serif: ["var(--font-serif)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        shallow: "0 4px 24px rgba(0,0,0,0.08)",
        float: "0 16px 54px rgba(0,0,0,0.14)",
      },
      transitionTimingFunction: { phia: "cubic-bezier(.215,.61,.355,1)" },
      keyframes: {
        fadeUp: { from: { opacity: "0", transform: "translateY(10px)" }, to: { opacity: "1", transform: "none" } },
        shimmer: { "100%": { transform: "translateX(100%)" } },
        shake: { "0%,100%": { transform: "translateX(0)" }, "25%": { transform: "translateX(-8px)" }, "75%": { transform: "translateX(8px)" } },
        slideInR: { from: { transform: "translateX(100%)" }, to: { transform: "none" } },
        slideInL: { from: { transform: "translateX(-100%)" }, to: { transform: "none" } },
        fadeIn: { from: { opacity: "0" }, to: { opacity: "1" } },
        confetti: { "0%": { opacity: "1", transform: "translate3d(0,-10vh,0) rotate(0deg)" }, "100%": { opacity: "0", transform: "translate3d(var(--drift,0px),110vh,0) rotate(720deg)" } },
        pop: { "0%": { transform: "scale(.7)" }, "60%": { transform: "scale(1.15)" }, "100%": { transform: "scale(1)" } },
        wordUp: { from: { transform: "translateY(110%)" }, to: { transform: "none" } },
        scaleIn: { from: { opacity: "0", transform: "scale(.94) translateY(24px)" }, to: { opacity: "1", transform: "none" } },
        ticker: { from: { transform: "translateX(0)" }, to: { transform: "translateX(-50%)" } },
      },
      animation: { "fade-up": "fadeUp .6s cubic-bezier(.215,.61,.355,1) both", ticker: "ticker 26s linear infinite", "slide-in-r": "slideInR .45s cubic-bezier(.215,.61,.355,1) both", "slide-in-l": "slideInL .45s cubic-bezier(.215,.61,.355,1) both", "fade-in": "fadeIn .3s ease-out both", "confetti": "confetti 3s cubic-bezier(.25,.6,.4,1) forwards", "pop": "pop .4s cubic-bezier(.215,.61,.355,1) both", "word-up": "wordUp 1s cubic-bezier(.215,.61,.355,1) both", "scale-in": "scaleIn 1.2s cubic-bezier(.215,.61,.355,1) both" },
    },
  },
  plugins: [],
} satisfies Config;
