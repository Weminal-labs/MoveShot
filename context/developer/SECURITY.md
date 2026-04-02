# Security

> Claude reads this file before writing any code that touches auth, user data,
> payments, file uploads, external APIs, or environment variables.
> Security violations are always Must Fix — they block commits regardless of anything else.

---

## Secrets and Credentials

Never hardcode any secret, key, token, or password in source code — ever.
This includes placeholder values, test values, and "temporary" values.

- All secrets live in environment variables
- Environment variables are documented in `context/technical/ENVIRONMENT.md`
- `.env` files are always in `.gitignore` — verify this before every commit
- If a secret is accidentally committed, treat it as compromised immediately

Forbidden in code:
- API keys of any kind
- Database connection strings with credentials
- JWT secrets or signing keys
- OAuth client secrets
- Private keys or certificates
- Passwords, even hashed ones

---

## Authentication and Authorisation

Every route, endpoint, and action that requires a logged-in user must check
authentication before doing anything else. No exceptions.

Rules:
- Auth checks happen server-side — never trust the client to enforce access
- Verify the user owns the resource before returning or modifying it
  (a user requesting `/invoices/123` should only see it if invoice 123 belongs to them)
- Admin-only routes must verify the admin role explicitly, not just authentication
- Session tokens must expire — never create tokens with no expiry
- Logout must invalidate the session server-side, not just clear the cookie
- Failed auth attempts must not reveal whether the email exists

---

## User Input

Treat all user input as untrusted. Validate and sanitise everything before
using it in a query, rendering it to the page, or passing it to an external service.

Rules:
- Validate input type, length, and format on the server — client validation is UX only
- Never interpolate user input directly into database queries — always use parameterised queries
- Sanitise any user-generated content before rendering it as HTML
- Reject unexpected fields in form submissions — only accept what you expect
- File uploads: validate file type by content (not just extension), enforce size limits,
  never serve uploaded files from the same origin as the app

---

## Sensitive Data

Define what counts as sensitive for this project and handle it accordingly.

Sensitive data in most web apps includes:
- Passwords (must be hashed with bcrypt or argon2 — never md5 or sha1)
- Email addresses
- Payment information (never store raw card numbers — use Stripe or equivalent)
- Personal identification details
- Private messages or documents

Rules:
- Sensitive data is never logged — not in error logs, not in analytics
- Sensitive data is never included in URLs or query parameters
- Responses must not include sensitive fields the current user doesn't need
  (e.g. a user list endpoint should never return password hashes)
- Use HTTPS everywhere — never serve sensitive operations over HTTP

---

## Rate Limiting and Abuse Prevention

Protect endpoints that can be abused:
- Login and signup endpoints must be rate limited
- Password reset must be rate limited
- Any endpoint that sends emails or SMS must be rate limited
- Search endpoints that are computationally expensive should be rate limited

---

## Dependencies

- Never install a package without checking it is actively maintained
- Pin dependency versions in production — avoid `latest` or loose ranges
- Run `npm audit` after adding dependencies — flag high severity issues immediately

---

## What Claude Must Do

When writing code that touches any of the above areas, Claude must:

1. Read this file first
2. Check the feature spec for any stated security requirements
3. Implement the security measure — never defer it as "to do later"
4. Flag in the code review if any area was not addressed

Security is not a feature to add later. It is built in from the first line.

---

## Project-Specific Rules — MoveShot

### Server Attestation Security
- The server's ed25519 signing key (SIGNER_MNEMONIC) is the most critical secret in the system
- It MUST be stored in environment variables, never in code or config files
- The corresponding public key is registered on-chain in the GameConfig module
- If the key is compromised, all match results become untrustworthy — rotate immediately by updating the on-chain GameConfig
- Server signs match results only after the authoritative sim completes — never sign based on client-reported data

### Move Contract Security
- All `entry` functions that modify state must verify the caller has appropriate authority
- `record_match()` must verify the server signature before recording — never trust unsigned data
- NFT transfer functions must verify the sender is the current owner
- Use `signer` type in Move functions to enforce caller identity
- Never use `acquires` on resources you don't need — minimize attack surface
- Test all contract functions with invalid inputs (wrong signer, bad signature, overflow values)

### Wallet / Auto-Signing Security
- Auto-signing permissions must be scoped to specific message types (`/initia.move.v1.MsgExecute` only)
- Never request broader permissions than needed (don't auto-sign token transfers)
- Ghost Wallet is derived per-origin — each domain gets a separate ghost wallet
- Display clear UI when auto-signing is active so users know
- Provide easy disable mechanism

### Game Server Authority
- The server runs the canonical simulation — clients only send inputs
- Never trust client-reported positions, health values, or kill events
- Validate all client inputs: reject impossible input combinations, rate-limit input frequency
- Server determines match outcomes — clients display results but don't decide them
- Log suspicious input patterns (impossibly fast direction changes, inhuman aim precision)

### Anti-Cheat (MVP level)
- Server-side validation of all game actions (movement speed, weapon cooldowns, damage)
- Reject inputs that would cause illegal state (negative HP, out-of-bounds position)
- Rate limit: max 1 input message per tick (60/sec) per client
- Post-hackathon: replay analysis, behavioral detection, penalty system

### What Must Never Be Exposed
- Server signing key / mnemonic
- Gas station mnemonic (from ~/.weave/config.json)
- Cloudflare API tokens
- Raw blockchain addresses in error messages to users
- Full wallet addresses in public UI (always truncate: init1abc...xyz)
- Match replay data should not expose internal server state
