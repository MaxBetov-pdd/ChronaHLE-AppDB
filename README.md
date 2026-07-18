# ChronaHLE AppDB

The public compatibility database for [ChronaHLE](https://chronahle.xyz),
designed for `appdb.chronahle.xyz`.

The AppDB tracks apps, individual iOS app versions, hardware-specific test
reports, screenshots, and moderation state. It never hosts IPA files.

## Stack

- React and Vite for the web interface
- Cloudflare Workers and Hono for the API
- Cloudflare D1 for structured data and sessions
- Cloudflare D1 binary storage for app icons and report screenshots
- GitHub OAuth for contributor identity

## Local development

```powershell
npm install
npm run db:migrate:local
npm run dev
```

Open `http://localhost:5173`. Localhost exposes a `Dev admin` sign-in button
for testing. This route is disabled on non-local hosts.

## Production setup

1. Authenticate Wrangler:

   ```powershell
   npx wrangler login
   ```

2. Create the database:

   ```powershell
   npx wrangler d1 create chronahle-appdb
   ```

3. Put the returned D1 ID in `wrangler.jsonc`, replacing `local`.

4. Register a GitHub OAuth app at
   `https://github.com/settings/applications/new` with:

   - Homepage URL: `https://appdb.chronahle.xyz`
   - Callback URL: `https://appdb.chronahle.xyz/api/auth/github/callback`

5. Add the OAuth credentials as encrypted Worker secrets:

   ```powershell
   npx wrangler secret put GITHUB_CLIENT_ID
   npx wrangler secret put GITHUB_CLIENT_SECRET
   ```

6. Apply the database migration and deploy:

   ```powershell
   npm run db:migrate:remote
   npm run deploy
   ```

The custom-domain route in `wrangler.jsonc` creates the
`appdb.chronahle.xyz` hostname when `chronahle.xyz` is managed in the same
Cloudflare account.

For automatic deployments, add `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` to the GitHub repository's Actions secrets. The
included workflow checks the build, applies pending D1 migrations, and deploys
on every push to `main`.

## Administrator

Administrator authorization is checked server-side against the immutable
GitHub user ID `202429860`, currently belonging to `MaxBetov-pdd`. The login is
stored as display metadata only; renaming the GitHub account does not remove
administrator access.

Only the administrator can create and edit app records, create versions, and
moderate reports. Signed-in contributors can submit up to three pending
reports. Public ratings use approved reports only.

## Content license

Database contributions are published under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Uploaded screenshots
remain the property of their respective copyright holders.

The application code is licensed under MPL-2.0. The project was informed by
the public data model and moderation workflow of
[`hikari-no-yume/app-compatibility-db`](https://github.com/hikari-no-yume/app-compatibility-db),
but this implementation and interface are independent.
