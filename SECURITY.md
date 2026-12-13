# Security Policy

## Supported Versions

| Version | Supported |
| ------- | --------- |
| `main`  | Yes       |

## Security Architecture

Folio is designed as a **local-first, zero-dependency** application with defense-in-depth protections:

- **Strict Content Security Policy (CSP)**: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'none'` (plus `frame-ancestors 'none'` on HTTP responses).
- **XSS-Safe Markdown Rendering**: All user-authored HTML is escaped prior to inline Markdown formatting, and link URLs are restricted to `http:`, `https:`, `mailto:`, and relative/fragment paths (`javascript:`, `data:`, and `vbscript:` schemes are neutralized).
- **Hardened Import Handling**: `.json` workspace imports enforce a 10 MB file size cap, note count limits, ID format validation, and prototype-pollution key filtering (`__proto__`, `constructor`, `prototype`).
- **Local Dev Server Hardening (`serve.mjs`)**: Binds exclusively to `127.0.0.1`, restricts HTTP methods to `GET`/`HEAD`, blocks dotfiles, resolves symlinks via `fs.realpath`, and enforces path-boundary checks alongside `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy: same-origin`, and `Permissions-Policy`.

## Reporting a Vulnerability

Please do **not** open public issues for sensitive security vulnerabilities.
Use GitHub's **Private Vulnerability Reporting** (Security tab -> *Report a vulnerability*) or contact the repository maintainer directly with reproduction steps.
