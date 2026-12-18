/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          1000: '#08111f',
          950: '#071528',
          900: '#0b1f3a',
          800: '#122b4d',
          700: '#1b3a63',
        },
        cream: '#f5f3ee',
        lime: {
          400: '#c6f24e',
          500: '#b3e635',
          600: '#9ccc1f',
        },
        champagne: '#d7c4a3',
        ivory: '#f8f4ec',
        graphite: '#111a25',
        canvas: '#f6f8fb',
        ink: {
          DEFAULT: '#0b1f3a',
          muted: '#475569',
          soft: '#64748b',
        },
        line: '#e2e8f0',
      },
      fontFamily: {
        sans: ['TikTok Sans Variable', 'TikTok Sans', 'Inter', 'system-ui', 'Segoe UI', 'sans-serif'],
        display: ['TikTok Sans Variable', 'TikTok Sans', 'Inter', 'system-ui', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(7, 21, 40, 0.04), 0 12px 28px -22px rgba(7, 21, 40, 0.24)',
        pop: '0 24px 60px -24px rgba(7, 21, 40, 0.42)',
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'scale-in': {
          from: { opacity: '0', transform: 'translateY(12px) scale(0.98)' },
          to: { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'slide-in-left': {
          from: { transform: 'translateX(-100%)' },
          to: { transform: 'translateX(0)' },
        },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 180ms ease-out both',
        'fade-up': 'fade-up 240ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'scale-in': 'scale-in 280ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'slide-in-left': 'slide-in-left 280ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'slide-up': 'slide-up 220ms cubic-bezier(0.22, 1, 0.36, 1) both',
      },
    },
  },
  plugins: [],
};
