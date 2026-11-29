/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        ink: 'rgb(var(--ink-rgb) / <alpha-value>)',
        paper: 'rgb(var(--paper-rgb) / <alpha-value>)',
        stub: 'rgb(var(--stub-rgb) / <alpha-value>)',
        mist: 'rgb(var(--mist-rgb) / <alpha-value>)',
        ultra: 'rgb(var(--ultra-rgb) / <alpha-value>)',
        marigold: 'rgb(var(--marigold-rgb) / <alpha-value>)',
        granted: 'rgb(var(--granted-rgb) / <alpha-value>)',
        used: 'rgb(var(--used-rgb) / <alpha-value>)',
        invalid: 'rgb(var(--invalid-rgb) / <alpha-value>)',
        muted: 'rgb(var(--muted-rgb) / <alpha-value>)',
        surface: 'rgb(var(--surface-rgb) / <alpha-value>)',
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', '"IBM Plex Sans Arabic"', 'sans-serif'],
        body: ['"Plus Jakarta Sans"', '"IBM Plex Sans Arabic"', 'sans-serif'],
      },
      borderRadius: {
        ticket: '14px',
        control: '10px',
      },
      maxWidth: {
        page: '1240px',
      },
      boxShadow: {
        overlay: '0 18px 60px -24px rgba(21, 23, 59, 0.45)',
        lift: '0 12px 32px -18px rgba(21, 23, 59, 0.35)',
      },
    },
  },
  plugins: [],
};
