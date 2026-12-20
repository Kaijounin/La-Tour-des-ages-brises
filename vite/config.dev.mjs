import { defineConfig } from 'vite';

export default defineConfig({
    // version affichée dans les rapports de bug (commit publié par GitHub)
    define: { __BUILD__: JSON.stringify((process.env.GITHUB_SHA || 'dev').slice(0, 7)) },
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
