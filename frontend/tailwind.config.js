/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        ink: 'var(--ink)',
        paper: 'var(--paper)',
        stub: 'var(--stub)',
        mist: 'var(--mist)',
        ultra: 'var(--ultra)',
        marigold: 'var(--marigold)',
        granted: 'var(--granted)',
        used: 'var(--used)',
        invalid: 'var(--invalid)',
        muted: 'var(--muted)',
        surface: 'var(--surface)',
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
