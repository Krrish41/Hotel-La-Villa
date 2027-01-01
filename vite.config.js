import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const { headers } = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'));
const everywhere = headers.find(({ source }) => source === '/(.*)');

// The preview answers with the security headers of the live site, so the browser tests run under them. The live demo has
// no server. A build with one may also talk to it.
const withApi = (value) => value.replace("connect-src 'self'", `$& ${process.env.VITE_API_URL ?? ''}`.trim());

export default defineConfig({
  plugins: [react()],
  preview: { headers: Object.fromEntries(everywhere.headers.map(({ key, value }) => [key, withApi(value)])) },
});
