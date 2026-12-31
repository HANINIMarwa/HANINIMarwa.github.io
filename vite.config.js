import { defineConfig } from 'vite';

// Relative paths, so the build works both at a domain root and under
// https://<user>.github.io/<repo>/.
export default defineConfig({ base: './' });
