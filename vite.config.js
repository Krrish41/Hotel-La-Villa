import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const { headers } = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'));
const everywhere = headers.find(({ source }) => source === '/(.*)');

// The preview answers with the security headers of the live site, so the browser tests run under them. The live demo has
// no server. A build with one may also talk to it.
const withApi = (value) => value.replace("connect-src 'self'", `$& ${process.env.VITE_API_URL ?? ''}`.trim());

// In Hind the capitals stand 0.09 em above the middle of their line, so every button looks as if its words were too high.
// These two numbers put them into the middle. At 17 px they give 20 + 8 whole pixels, and with the line of 26 px in
// styles.css nothing is left for the browser to round.
const centredHind = {
  name: 'centred-hind',
  enforce: 'pre',
  transform(code, id) {
    if (/@fontsource\/hind\/.*\.css/.test(id)) return code.replaceAll("font-family: 'Hind';", '$& ascent-override: 118%; descent-override: 47%;');
  },
};

export default defineConfig({
  plugins: [react(), centredHind],
  preview: { headers: Object.fromEntries(everywhere.headers.map(({ key, value }) => [key, withApi(value)])) },
});
