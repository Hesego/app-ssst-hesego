import type { Config } from 'tailwindcss';

/**
 * Brand tokens · Manual de Marca Hesego v1.1 (application palette).
 * Logo colors (#006C79, #008797, #00A3B3, #00AFBA) live only inside the logo file.
 *
 * Tailwind 3 (pure JavaScript) on purpose: Tailwind 4 needs a native scanner binary that the
 * endpoint protection blocks on development machines, which leaves the app without styles.
 * Colors are hex so opacity modifiers (bg-blanco/60) work; the same values are exposed as CSS
 * variables in globals.css for inline styles and arbitrary values.
 */
const colors = {
  ink: '#14313b',
  'teal-vivo': '#00aec6', // fills, bars, gradients only: never text on light (2.7:1)
  'teal-profundo': '#0a7d8c', // teal text only on white (4.9:1)
  naranja: '#ff6b1a', // CTAs, fills or large text
  'naranja-profundo': '#b45309', // orange for small text
  ambar: '#e0a00e', // only in gradients next to orange
  verde: '#12a594', // success: large figures or fills only
  navy: '#0e4a57',
  'navy-oscuro': '#0a343e',
  papel: '#f1f5f7',
  blanco: '#ffffff',
  linea: '#e2eaed',
  'texto-secundario': '#3b565f',
  metadatos: '#4e646e',
  // On navy
  'navy-kicker': '#6fd9e6',
  'navy-texto': '#eaf6f8',
  'navy-texto-suave': '#bfe3e9',
  'navy-cifra': '#ffb980',
  // TODO: por validar con Comunicaciones (from the "NO" badges of the manual). Errors and "NO" only.
  danger: '#c1392b',
};

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors,
      fontFamily: {
        titular: ['var(--font-anton)', '"Arial Black"', 'Arial', 'sans-serif'],
        cuerpo: ['"Glacial Indifference"', 'Arial', 'sans-serif'],
        etiqueta: ['var(--font-rajdhani)', '"Arial Black"', 'Arial', 'sans-serif'],
        cifra: ['var(--font-saira)', '"Arial Black"', 'Arial', 'sans-serif'],
      },
      borderRadius: { tarjeta: '16px' },
      boxShadow: {
        tarjeta: '0 1px 2px rgb(14 74 87 / 0.06), 0 8px 24px -12px rgb(14 74 87 / 0.18)',
      },
    },
  },
  plugins: [],
};

export default config;
