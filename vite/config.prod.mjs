import { defineConfig } from 'vite';

// version : commit publié par GitHub et date de construction
const BUILD = (process.env.GITHUB_SHA || 'dev').slice(0, 7);
const BUILD_DATE = new Date().toISOString();

const phasermsg = () => {
    return {
        name: 'phasermsg',
        buildStart() {
            process.stdout.write(`Building for production...\n`);
        },
        buildEnd() {
            const line = "---------------------------------------------------------";
            const msg = `❤️❤️❤️ Tell us about your game! - games@phaser.io ❤️❤️❤️`;
            process.stdout.write(`${line}\n${msg}\n${line}\n`);
            
            process.stdout.write(`✨ Done ✨\n`);
        }
    }
}   

export default defineConfig({
    // version affichée dans les rapports de bug (commit publié par GitHub)
    define: { __BUILD__: JSON.stringify(BUILD), __BUILD_DATE__: JSON.stringify(BUILD_DATE) },
    base: './',
    logLevel: 'warning',
    build: {
        rollupOptions: {
            // deux pages : le jeu, et l'éditeur de carte
            input: { main: 'index.html', editeur: 'editeur.html' },
            output: {
                manualChunks: {
                    phaser: ['phaser']
                }
            }
        },
        minify: 'terser',
        terserOptions: {
            compress: {
                passes: 2
            },
            mangle: true,
            format: {
                comments: false
            }
        }
    },
    server: {
        port: 8080
    },
    plugins: [
        phasermsg(),
        // version.json : lu par le jeu pour savoir si une version plus récente est en ligne
        { name: 'version-json', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD, date: BUILD_DATE }) }); } }
    ]
});
