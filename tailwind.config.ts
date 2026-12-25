import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // 60%: calm neutral. 30%: white surfaces, ink and pine. 10%: emerald, for actions
        // and progress only. Structure borrowed from ConnecTable.
        canvas: "#F5F5F7",
        inset: "#EDEDF1",
        ink: "#1D1D1F",
        pine: "#0B2A20",
        muted: "#606066",
        line: "#DEDEE3",
        dot: "#A3A3AB",
        disabled: "#C9C9D0",
        action: { DEFAULT: "#087F5B", dark: "#06664A" },
        brand: { DEFAULT: "#10B981", tint: "#E3F5EE" },
        streak: { DEFAULT: "#F59E0B", dark: "#B45309", tint: "#FFFBEB" },
      },
      fontFamily: { sans: ["var(--font-dm)", "system-ui", "sans-serif"] },
      borderRadius: { card: "26px", control: "16px", sheet: "28px" },
      boxShadow: {
        card: "0 8px 24px -12px rgba(29,29,31,0.10), 0 2px 5px rgba(29,29,31,0.02)",
        phone: "0 40px 80px -24px rgba(11,42,32,0.45)",
        soft: "inset 0 1px 1px #fff, inset 0 -1px 2px rgba(29,29,31,0.04), 0 3px 10px rgba(29,29,31,0.03)",
        nav: "0 5px 20px rgba(29,29,31,0.11), inset 0 1px 1px #fff",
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
