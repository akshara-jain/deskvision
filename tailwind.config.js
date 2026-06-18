/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx}",
    "./components/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        darkBg: "#09090b",
        cardBg: "rgba(255, 255, 255, 0.03)",
        borderColor: "rgba(255, 255, 255, 0.08)",
        neonTeal: "#22D3EE",
        neonPurple: "#7C5CFF",
        neonRed: "#EF4444",
        neonGreen: "#10B981",
        neonYellow: "#F59E0B",
        // Redesigned mockup theme colors
        brandPrimary: "#083CA7", // dark blue
        brandLight: "#E8EEFA", // light blue tint
        brandText: "#0F172A", // Slate-900
        brandMuted: "#64748B", // Slate-500
        brandSuccess: "#10B981",
        brandDanger: "#EF4444",
        brandWarning: "#F59E0B",
      },
      animation: {
        glowPulse: "glowPulse 2s infinite ease-in-out",
        float: "float 6s infinite ease-in-out",
      },
      keyframes: {
        glowPulse: {
          "0%, 100%": { opacity: 1, filter: "drop-shadow(0 0 8px rgba(34, 211, 238, 0.8))" },
          "50%": { opacity: 0.4, filter: "drop-shadow(0 0 2px rgba(34, 211, 238, 0.2))" }
        },
        float: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-8px)" }
        }
      }
    },
  },
  plugins: [],
}
