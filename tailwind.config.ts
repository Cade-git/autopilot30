import type { Config } from "tailwindcss";

const rgb = (token: string) => `rgb(var(${token}) / <alpha-value>)`;

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: rgb("--canvas"),
        page: rgb("--page"),
        surface: rgb("--surface"),
        inset: rgb("--inset"),
        ink: rgb("--ink"),
        pine: rgb("--pine"),
        muted: rgb("--muted"),
        detail: rgb("--detail"),
        line: rgb("--line"),
        dot: rgb("--dot"),
        disabled: rgb("--disabled"),
        accent: rgb("--accent"),
        link: rgb("--link"),
        pale: rgb("--pale"),
        action: { DEFAULT: rgb("--action"), dark: rgb("--action-dark") },
        brand: { DEFAULT: rgb("--brand"), tint: rgb("--brand-tint"), bright: rgb("--brand-bright") },
        danger: rgb("--danger"),
        streak: { DEFAULT: rgb("--streak"), dark: rgb("--streak-dark"), tint: rgb("--streak-tint") },
      },
      fontFamily: {
        sans: ["var(--font-dm)", "Arial", "sans-serif"],
        serif: ["var(--font-fraunces)", "Georgia", "serif"],
      },
      // Named sizes carry their own line height. An arbitrary size such as text-[13px] inherits the body's 24px.
      fontSize: {
        micro: ["12px", "16px"],
        caption: ["13px", "18px"],
        "body-sm": ["15px", "22px"],
        callout: ["17px", "24px"],
      },
      borderRadius: { xs: "var(--radius-xs)", control: "var(--radius-control)", inner: "var(--radius-inner)", card: "var(--radius-card)", sheet: "var(--radius-sheet)" },
      transitionDuration: { press: "120ms", fast: "180ms", base: "240ms", sheet: "320ms" },
      zIndex: { topbar: "20", nav: "30", toast: "40", banner: "45" },
      boxShadow: {
        card: "var(--card-shadow)",
        phone: "0 40px 80px -24px rgb(var(--ink) / 0.28)",
        soft: "inset 0 1px 1px #ffffffae, inset 0 -1px 2px #1d1d1f0a, 0 3px 10px #1d1d1f08",
        nav: "0 5px 20px #1d1d1f1c",
        control: "var(--elev-control)",
        float: "var(--elev-float)",
        sheet: "var(--elev-sheet)",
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
