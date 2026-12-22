import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        "primary": "#830006",
        "primary-container": "#a61f1a",
        "on-primary": "#ffffff",
        "on-primary-container": "#ffbab1",
        "background": "#f8f9fa",
        "surface": "#f8f9fa",
        "surface-bright": "#f8f9fa",
        "surface-white": "#FFFFFF",
        "surface-container": "#edeeef",
        "surface-container-low": "#f3f4f5",
        "surface-container-high": "#e7e8e9",
        "surface-container-highest": "#e1e3e4",
        "surface-container-lowest": "#ffffff",
        "on-surface": "#191c1d",
        "on-surface-variant": "#5a413d",
        "text-primary": "#191c1d",
        "text-secondary": "#495057",
        "border-subtle": "#DEE2E6",
        "secondary": "#5b5f63",
        "secondary-container": "#dde0e5",
        "on-secondary": "#ffffff",
        "on-secondary-container": "#5f6368",
        "tertiary": "#00416d",
        "tertiary-container": "#005992",
        "error": "#ba1a1a",
        "error-container": "#ffdad6",
        "on-error": "#ffffff",
      },
      fontFamily: {
      sans: ["Inter Variable", "Inter", "sans-serif"],
      },
      borderRadius: {
        DEFAULT: "0.125rem",
        md: "0.25rem",
        lg: "0.375rem",
        xl: "0.5rem",
        full: "9999px",
      },
    },
  },
  plugins: [],
};

export default config;
