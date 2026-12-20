import { defineConfig } from 'vitest/config';

// Les tests de parité rejouent des milliers de tours : on leur laisse le temps.
export default defineConfig({ test: { testTimeout: 60000 } });
