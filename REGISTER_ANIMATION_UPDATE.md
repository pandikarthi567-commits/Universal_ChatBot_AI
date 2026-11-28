# Login and registration animation

Both authentication modes use the same React Three.js stage and landing page palette. Selecting Sign Up or Sign In resets the animation timeline and hides the form until the three-second reveal. The existing five-second fallback and reduced-motion behavior are retained. No Replay button is added. Registration still requires a valid workspace invitation and an active project configured on the backend. Existing APIs and other screens are unchanged.

From frontend: `npm ci` then `npm run dev`. See SETUP_WINDOWS.md for backend and Python setup.

Manual acceptance: open login, observe the phone-only intro and form reveal; select Sign Up and observe the same sequence; switch back and repeat. Check mobile scrolling, reduced motion, and invalid/valid invitations. Browser and live API tests have not been run in this environment.
