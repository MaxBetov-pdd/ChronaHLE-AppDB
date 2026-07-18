# Security

Please report security issues privately through GitHub's security advisory
feature rather than opening a public issue.

GitHub OAuth secrets must be stored with `wrangler secret put`; never commit
them to the repository. Administrator access is enforced by the Worker using
the immutable GitHub user ID. Interface visibility is not treated as an
authorization boundary.

All state-changing API calls require a same-origin request. Session cookies are
HTTP-only, SameSite=Lax, and Secure in production. Uploaded media is restricted
to image MIME types and bounded file sizes.
