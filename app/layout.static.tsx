// Root layout for the static web preview (`npm run build:pages`). The static
// build only picks up *.static.tsx route files, so the server-only pages and
// API routes are left out. It renders the same layout as the server edition.
export { default, metadata, viewport } from "./layout";
