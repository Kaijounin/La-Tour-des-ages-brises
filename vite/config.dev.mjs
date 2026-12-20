import { defineConfig } from 'vite';

// version : commit publié par GitHub et date de construction
const BUILD = (process.env.GITHUB_SHA || 'dev').slice(0, 7);
const BUILD_DATE = new Date().toISOString();

export default defineConfig({
    // version affichée dans les rapports de bug (commit publié par GitHub)
    define: { __BUILD__: JSON.stringify(BUILD), __BUILD_DATE__: JSON.stringify(BUILD_DATE) },
    base: './',
    build: {
        rollupOptions: {
            output: {
                manualChunks: {
                    phaser: ['phaser']
                }
            }
        },
    },
    server: {
        port: 8080
    }
});
