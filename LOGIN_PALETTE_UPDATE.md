# Login palette update

Login and invitation signup now follow the existing landing page palette: powder blue #8DB9F0, lavender #E9E8F8, peach #F5B69E, navy #182645. The Replay button and its state were removed. Automatic three-second phone intro, robot, chat bubbles, signup and existing authentication are retained. Landing and backend source are unchanged.

Windows: from frontend run `npm ci` and `npm run dev`. Existing backend and Python setup is documented in SETUP_WINDOWS.md. Run `npm run build` to verify the frontend.

Verification: animation JavaScript syntax check passed. Offline npm install failed because Three.js 0.128.0 was not cached; browser and production build remain unverified. No dependency changes were made.
