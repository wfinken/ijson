import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
    plugins: [react()],
    // The security policy in public/_headers allows files from this site but not data: URLs.
    build: { assetsInlineLimit: 0 },
});
