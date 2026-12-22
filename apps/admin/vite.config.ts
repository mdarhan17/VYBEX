import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
/** /api and /media go to the server, so the panel needs no address of its own in development. */
const target = process.env.VYBEX_API ?? 'http://localhost:4000';
const proxy = { '/api': target, '/media': target };
export default defineConfig({ plugins: [react()], server: { port: 5173, proxy }, preview: { port: 5173, proxy } });
