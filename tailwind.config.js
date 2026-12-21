/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        darkBg: '#0B0D10',
        darkCard: '#13161C',
        darkInput: '#0E1116',
        darkBorder: '#232832',
        darkText: '#F3F4F6',
        darkMuted: '#9CA3AF',
        brandGreen: '#10B981',
        brandGreenHover: '#059669',
      },
      fontFamily: {
        sans: ['"IBM Plex Sans Arabic"', 'Cairo', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
