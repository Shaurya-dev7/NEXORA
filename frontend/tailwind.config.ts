import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"]
      },
      colors: {
        obsidian: {
          950: "#02050d",
          900: "#050a18",
          850: "#081024",
          800: "#0c1732",
          700: "#132247"
        },
        chain: {
          400: "#60a5fa",
          500: "#3b82f6",
          600: "#2563eb",
          700: "#1d4ed8"
        }
      },
      keyframes: {
        "float-slow": {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-8px)" }
        },
        "pulse-node": {
          "0%, 100%": { opacity: "0.55", transform: "scale(1)" },
          "50%": { opacity: "1", transform: "scale(1.18)" }
        },
        "shimmer-beam": {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(200%)" }
        },
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" }
        },
        "orbit-slow": {
          "0%": { transform: "rotate3d(1, 1, 0, 0deg)" },
          "50%": { transform: "rotate3d(1, 1, 0, 10deg)" },
          "100%": { transform: "rotate3d(1, 1, 0, 0deg)" }
        }
      },
      animation: {
        "float-slow": "float-slow 6s ease-in-out infinite",
        "pulse-node": "pulse-node 2.8s ease-in-out infinite",
        "shimmer-beam": "shimmer-beam 3.5s ease-in-out infinite",
        "fade-up": "fade-up 0.55s cubic-bezier(0.16, 1, 0.3, 1) both",
        "orbit-slow": "orbit-slow 9s ease-in-out infinite"
      },
      boxShadow: {
        "blue-glow": "0 0 32px -6px rgba(37, 99, 235, 0.45)",
        "blue-card": "0 16px 40px -16px rgba(2, 6, 23, 0.55), 0 0 0 1px rgba(59, 130, 246, 0.18)",
        "light-card": "0 14px 34px -18px rgba(15, 23, 42, 0.16), 0 0 0 1px rgba(37, 99, 235, 0.12)"
      }
    }
  },
  plugins: []
};

export default config;
