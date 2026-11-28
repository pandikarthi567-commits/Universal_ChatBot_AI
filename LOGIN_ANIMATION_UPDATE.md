# Login animation correction

The existing project is retained. Login uses React, Vite, Tailwind, Framer Motion and npm Three.js r128. No iframe or CDN script is used for the scene. The original geometry, textures, lights, robot and portal timeline were extracted from the supplied HTML. The dashboard backdrop is disabled on the auth screen. The scene starts alone, reveals the React form at 3 seconds, and keeps playing; Replay remounts the scene and hides the form. Reduced motion skips the animation; a fallback timer prevents a blocked login if WebGL fails. On mobile, the phone moves up and the form scrolls below it; decorative chat bubbles are hidden on mobile to avoid overlap. Existing JWT and invitation signup are preserved. Google OAuth and email reset are not implemented; no fake controls are added. The existing admin/contact reset guidance remains.

From the extracted project root on Windows PowerShell:

```powershell
cd frontend
npm ci
npm run dev
```

Use `npm run build` to verify the frontend build. For backend and Python setup, see SETUP_WINDOWS.md. Existing configured `.env` values must be retained locally; do not copy secrets into source archives.

Verification: JavaScript/JSX transpilation syntax checks completed for modified files. Full npm installation and browser rendering could not be tested because dependencies were not available in the offline npm cache. The Three.js dependency and its lockfile entry were added at the pinned version 0.128.0. Verify the visual sequence, login and signup against the configured backend on your machine.
