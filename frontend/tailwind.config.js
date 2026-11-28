/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "rgb(var(--studio-ink) / <alpha-value>)",
        charcoal: {
          950: "rgb(var(--studio-charcoal-950) / <alpha-value>)", 900: "rgb(var(--studio-charcoal-900) / <alpha-value>)", 850: "rgb(var(--studio-charcoal-850) / <alpha-value>)",
          800: "rgb(var(--studio-charcoal-800) / <alpha-value>)", 750: "rgb(var(--studio-charcoal-750) / <alpha-value>)", 700: "rgb(var(--studio-charcoal-700) / <alpha-value>)",
        },
        steel: { 200: "rgb(var(--studio-steel-200) / <alpha-value>)", 300: "rgb(var(--studio-steel-300) / <alpha-value>)", 400: "rgb(var(--studio-steel-400) / <alpha-value>)", 500: "rgb(var(--studio-steel-500) / <alpha-value>)", 600: "rgb(var(--studio-steel-600) / <alpha-value>)" },
        coral: { 300: "rgb(var(--studio-coral-300) / <alpha-value>)", 400: "rgb(var(--studio-coral-400) / <alpha-value>)", 500: "rgb(var(--studio-coral-500) / <alpha-value>)", 600: "rgb(var(--studio-coral-600) / <alpha-value>)", 700: "rgb(var(--studio-coral-700) / <alpha-value>)" },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ["Manrope", "Inter", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
      animation: {
        "pulse-slow": "pulse 6s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        float: "float 8s ease-in-out infinite",
      },
      keyframes: {
        float: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-14px)" },
        },
      },
    },
  },
  plugins: [],
};
