/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          50: '#f7f7f8',
          100: '#eaeaec',
          200: '#cfd0d5',
          300: '#a8aab2',
          400: '#7d8089',
          500: '#5b5e67',
          600: '#444651',
          700: '#33353d',
          800: '#222329',
          900: '#15161a'
        },
        brand: {
          50: '#eef6ff',
          100: '#d8eaff',
          200: '#b3d5ff',
          300: '#84b7ff',
          400: '#5495ff',
          500: '#3072ff',
          600: '#1e54e6',
          700: '#193fb4',
          800: '#17358d',
          900: '#152d6f'
        }
      },
      fontFamily: {
        sans: ['"PingFang SC"', '"Helvetica Neue"', 'system-ui', 'sans-serif']
      }
    }
  },
  plugins: []
}
