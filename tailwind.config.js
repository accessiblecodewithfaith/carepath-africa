/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        cream: "#FAF6EE",
        ink: "#1A1A1A",
        ochre: "#F2B705",
        ochreDeep: "#D98E04",
        leaf: "#3E8E41",
        clay: "#C2552D",
        sand: "#EDE6D9",
      },
      fontFamily: {
        serif: ["var(--font-dm-serif)", "Georgia", "serif"],
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        soft: "0 10px 30px rgba(26, 26, 26, 0.06)",
      },
    },
  },
  plugins: [],
};
