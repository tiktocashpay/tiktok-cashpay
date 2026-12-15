/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#071528',
          900: '#0b1f3a',
          800: '#122b4d',
          700: '#1b3a63',
        },
        lime: {
          400: '#c6f24e',
          500: '#b3e635',
          600: '#9ccc1f',
        },
        canvas: '#f6f8fb',
        ink: {
          DEFAULT: '#0b1f3a',
          muted: '#475569',
          soft: '#64748b',
        },
        line: '#e2e8f0',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(7, 21, 40, 0.04), 0 12px 28px -22px rgba(7, 21, 40, 0.24)',
        pop: '0 24px 60px -24px rgba(7, 21, 40, 0.42)',
      },
    },
  },
  plugins: [],
};
