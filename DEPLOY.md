# Deployment Guide — NUKE EM 3D

This guide outlines hosting instructions for all three deployment variants of **NUKE EM 3D**.

---

## Variant A: Cloudflare Pages (Recommended for Static Hosting)
1. Push your repository to GitHub.
2. In the Cloudflare Dashboard, create a new **Pages** project linked to your repository.
3. Configure build settings:
   - **Framework preset**: Vite
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. Cloudflare will automatically pick up `public/_redirects` for SPA routing and `public/_headers` for caching and security headers.

---

## Variant B: Docker with Nginx (Portainer & Linux Servers)
1. Ensure Docker and Docker Compose (or Portainer Stack) are installed.
2. Build and run via Docker Compose:
   ```bash
   docker compose up -d --build
   ```
3. The game will be available on port `3000` (or configure a reverse proxy like Nginx Proxy Manager or Cloudflare Tunnel to map your domain).
4. Includes built-in healthchecks and gzip compression.

---

## Variant C: Plesk / Apache Static Upload
1. Run a production build locally:
   ```bash
   npm run build
   ```
2. In your Plesk control panel, create a domain/subdomain and open the File Manager for `httpdocs`.
3. Upload all contents of the `dist/` folder (including `.htaccess` for SPA fallback and caching rules).
4. Ensure Apache allows `.htaccess` overrides in the domain hosting settings.
