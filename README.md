# admin-frontend
Paname Spot back office (`admin.panamespot.fr`). Next.js 16, password + TOTP login, HMAC session cookie.

## Env (server-side)
| Var | Purpose |
|-----|---------|
| `SESSION_SECRET` | signs the session cookie, at least 32 bytes (startup fails otherwise) |
| `SESSION_GENERATION` | bump to revoke every session |
| `ADMIN_USERNAME` | actor name written to the audit log |
| `ADMIN_PASSWORD_HASH` | output of `scripts/hash-password.mjs` |
| `ADMIN_TOTP_SECRET` | base32 secret from `scripts/new-totp-secret.mjs` |
| `ADMIN_DB_URL` / `ADMIN_DB_PASSWORD` / `ADMIN_DB_CA` | `paname_admin` connection (TLS) |
| `GA_PROPERTY_ID` / `GA_SA_CREDENTIALS` | GA4 service account |
| `GSC_SITE_URL`, `PUBLIC_SITE_URL`, `GATEWAY_METRICS_URL` | checks and audience |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` | alerts and login notices |
| `ADMIN_ORIGIN` | allowed `Origin` for non-GET requests; defaults to `https://admin.panamespot.fr` (set `http://localhost:3000` in dev) |

## Owner secrets
```bash
read -rs P && printf %s "$P" | node scripts/hash-password.mjs   # ADMIN_PASSWORD_HASH
node scripts/new-totp-secret.mjs                                # ADMIN_TOTP_SECRET + otpauth URI
```

## Commands
```bash
npm install && npm run dev
npx vitest run && npm run lint && npm run build
```
