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
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'Segoe UI', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
