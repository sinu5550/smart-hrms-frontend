import type { Config } from "tailwindcss";
import defaultTheme from "tailwindcss/defaultTheme";

// Brand system: Emerald (primary actions) + Navy (secondary / structure).
// Purple & indigo are remapped to navy so the whole app uses one calm, professional two-colour palette.
const navy = {
  50: "#f2f6fa",
  100: "#e1e9f2",
  200: "#c4d3e4",
  300: "#97b2cf",
  400: "#6489b3",
  500: "#436c98",
  600: "#33567d",
  700: "#2a4666",
  800: "#233a55",
  900: "#1c2f45",
  950: "#111e2e",
};

const config: Config = {
  content: ["./pages/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}", "./app/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      // "Noto Sans Bengali" is loaded only for the ৳ glyph (unicode-range U+09F3); everything else falls through to the default stack
      fontFamily: {
        sans: ['"Noto Sans Bengali"', ...defaultTheme.fontFamily.sans],
      },
      colors: {
        navy,
        purple: navy,
        indigo: navy,
        violet: navy,
      },
      // Tighter, more corporate corner radii (rounded-full is unchanged for avatars/badges)
      borderRadius: {
        md: "0.3125rem",
        lg: "0.375rem",
        xl: "0.5rem",
        "2xl": "0.625rem",
        "3xl": "0.75rem",
      },
      boxShadow: {
        xs: "0 1px 2px 0 rgb(15 23 42 / 0.04)",
        "2xl": "0 20px 40px -12px rgb(15 23 42 / 0.22)",
      },
    },
  },
  plugins: [],
};

export default config;
