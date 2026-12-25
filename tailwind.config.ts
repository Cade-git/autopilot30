import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#F8FAFC",
        desk: "#F1F5F9",
        ink: "#0F172A",
        muted: "#64748B",
        line: "#E2E8F0",
        dot: "#94A3B8",
        disabled: "#CBD5E1",
        brand: { DEFAULT: "#10B981", dark: "#059669", tint: "#ECFDF5" },
        streak: { DEFAULT: "#F59E0B", dark: "#B45309", tint: "#FFFBEB" },
      },
      fontFamily: { sans: ["var(--font-inter)", "system-ui", "sans-serif"] },
      borderRadius: { card: "16px", control: "12px", sheet: "20px" },
      boxShadow: {
        card: "0 1px 2px rgba(15,23,42,0.06), 0 4px 12px rgba(15,23,42,0.04)",
        phone: "0 10px 40px rgba(15,23,42,0.10)",
      },
      keyframes: {
        fade: { from: { opacity: "0" }, to: { opacity: "1" } },
        pop: { "0%": { transform: "scale(0.6)" }, "70%": { transform: "scale(1.15)" }, "100%": { transform: "scale(1)" } },
        slideup: { from: { transform: "translateY(100%)" }, to: { transform: "translateY(0)" } },
      },
      animation: {
        fade: "fade 200ms ease",
        pop: "pop 180ms ease",
        slideup: "slideup 200ms ease",
      },
    },
  },
  plugins: [],
};

export default config;
