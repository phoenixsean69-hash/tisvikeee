# Tisvike v3.5 development relay
Run `node relay/server.cjs` on a host, behind HTTPS. Default PORT=8787. Configure EXPO_PUBLIC_TISVIKE_RELAY_URL in your local .env or enter the HTTPS origin in the app. Do not expose the raw HTTP service to the internet. Use a private supervised test deployment, rate limiting and a reviewed TLS reverse proxy; this is not production infrastructure.

In Location sharing, start remote sharing, send the private link to a consenting contact, return to the screen and observe updates. Updates pause outside the foreground; exiting the screen attempts revocation. Stop remote sharing revokes the link; failed revocation is visible and the link expires after 30 minutes. Only the most recent point is kept in RAM, with stale marking after 60 seconds. In Driver details select a saved driver and create a link; send it directly to them. Their browser can accept or decline once. The app polls the reply while that screen is open. This is not driver identity verification or dispatch. Sessions are in memory, not durable across restarts; leaving the screen revokes them. No personal names or numbers are preloaded.

Before real use: deploy HTTPS, add authenticated/rate-limited session creation, perform privacy and security review, test two physical devices, network loss and expiry. Never use as sole emergency support.

Native voice recognition remains out of scope for this batch; keyboard dictation remains available.
