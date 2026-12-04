/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      colors: {
        medical: {
          50: '#EEF6FC',
          100: '#D9EBF8',
          200: '#B5D7F1',
          500: '#1D74BD',
          600: '#0B5FA5',
          700: '#084B84',
          800: '#063B68',
        },
      },
    },
  },
  plugins: [],
};
