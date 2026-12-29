/** @type {import('tailwindcss').Config} */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        paper: v("paper"),
        card: v("card"),
        sunk: v("sunk"),
        ink: v("ink"),
        ink2: v("ink-2"),
        ink3: v("ink-3"),
        line: v("line"),
        line2: v("line-2"),
        brand: v("brand"),
        onBrand: v("on-brand"),
        brandSoft: v("brand-soft"),
        accent: v("accent"),
        onAccent: v("on-accent"),
        accentInk: v("accent-ink"),
        accentSoft: v("accent-soft"),
        glow: v("glow"),
        signal: v("signal"),
        signalSoft: v("signal-soft"),
        free: v("free"),
        freeSoft: v("free-soft"),
        warn: v("warn"),
        warnSoft: v("warn-soft"),
        pine: v("pro-pine"),
        clay: v("pro-clay"),
        slate: v("pro-slate"),
        plum: v("pro-plum"),
        ochre: v("pro-ochre"),
      },
      fontFamily: {
        display: ["var(--font-display)"],
        sans: ["var(--font-body)"],
      },
      borderRadius: {
        ctl: "10px",
        card: "16px",
      },
    },
  },
  plugins: [],
};
