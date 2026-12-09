# Deploying FormWork to production

Everything so far runs on the Convex **dev** deployment (`elated-goldfinch-528`) and the Framer branch preview of `convex-integration`. These steps put it on production. Each one changes something live, so do them in order.

## 1. Convex production deployment

```bash
npx convex deploy                                   # creates/updates the production deployment; prints its URL
npx convex env set TEAM_API_KEY_SECRET "$(openssl rand -base64 32)" --prod   # encrypts the API keys teams save for themselves
npx convex env set GMAIL_ADDRESS <you@gmail.com> --prod          # the Gmail account activation keys are sent from
npx convex env set GMAIL_APP_PASSWORD "<app password>" --prod    # an app password for it (see below), not its real password
npx convex run accounts:backfillExistingAccounts --prod   # gives accounts made before emails existed their address, activated
npm run seed:catalog -- --prod                      # load the Hardware Device / Device Parameter / Common Class catalog
```

- Run the backfill right after the deploy that adds account emails (on dev too: `npx convex run accounts:backfillExistingAccounts`). Until it runs, accounts made before then count as not activated and can't use FormWork. Running it again changes nothing.
- Activation keys are sent from a Gmail account through Gmail's mail server. Create its app password at https://myaccount.google.com/apppasswords (the account needs 2-Step Verification on); revoking it there stops FormWork's emails. Gmail sends at most about 500 emails a day, and every team that registers sees the address. Set the same two variables without `--prod` to email keys from dev too.
- Without `GMAIL_ADDRESS` and `GMAIL_APP_PASSWORD` (as on dev), activation keys aren't emailed: each one is written to the deployment's logs instead (Convex dashboard → Logs).
- Convex Auth needs no keys or site URL for the username-password method: the deployment signs its own tokens, and there are no sign-in redirects to restrict.
- Ask AI and the AI Line assistant run on each Team's own Anthropic API key, saved on Home. A Team without one has no AI: the Line assistant button is hidden, the Ask AI panel stays collapsed, and the server refuses the requests. There's no shared FormWork key (`ANTHROPIC_API_KEY` is no longer used). Requests still count toward the Team's monthly AI limit. The key is checked with Anthropic before it's saved, stored encrypted with `TEAM_API_KEY_SECRET`, and never returned to the page or logged. Set the secret once per deployment (dev too) and keep it: changing it makes the saved keys unreadable, and teams have to enter them again.
- Re-run `npm run seed:catalog -- --prod` after changing the catalog in the Framer CMS (export with `scripts/framer-export-cms.js`, then `node scripts/build-catalog-seed.mjs <export>` first).
- A Team's monthly AI limit: `npx convex run teams:setMonthlyAiLimit '{"teamName": "…", "limit": 300}' --prod`, or edit `monthlyAiLimit` in the dashboard's `teams` table.

## 2. Point the live site at production

In the Framer code file `convexClient.tsx`, set:

```ts
const PRODUCTION_URL: string | null = "https://<your-production-deployment>.convex.cloud"
const PRODUCTION_HOSTS = ["curious-portion-713182.framer.app" /* , "your-custom-domain.org" */]
```

Only those hostnames use production; branch previews and the editor keep using dev. Sessions are stored per deployment, so teams sign in again on the live site (and register their Team there: dev and production have separate data).

## 3. Framer

Review the `convex-integration` branch, merge it into main, and publish.

After a merge Framer can fail to render a page until the files that import a changed code file are saved again (open and save `CreateForm.tsx`, `CreateFormParts.tsx` and `createStore.tsx` if a Create page is blank).

## Commands v2 and v3 (Framer branch `commands-v2-v3`)

- Convex: deploy as usual. `projects.commandsStyle` and `commonClasses.commandsStyle` are optional, so there's no backfill: a project without one detects its style, and a class without one counts as "both".
- Reseed the catalog after the deploy (`npm run seed:catalog`, and `-- --prod`): the seed adds the Commands Style of each Common Class and the v3 classes (Command, Mechanism, Trigger, Coroutine). Until then the Type Picker shows the v2 classes in v3 projects too.
- Framer: the branch is based on `frc-2027-catalog`; merge that first (or together).
- Check the guesses marked "check at WPILib 2027 Beta 1" in `javaImports.tsx` and `commandTemplates.tsx` (Coroutine's package, the v3 controller class and its button names, the v2 2027 Trigger and controller packages), then run `scripts/check-recipes.mjs` and compile its output (`fixtures/README.md`).

## 4. Check

On the live site in Chrome or Edge: register a Team with an email address, enter the activation key from the email, add a Computer (choose its folder), open Code Explorer, save a File, create a Subsystem, and ask one AI question. The Team AI budget meter should show 1 request.

## Account emails and activation

Every account has an email address, and can use FormWork only once it's activated with the key emailed to that address (`convex/accounts.ts`). On the Framer side (branch `account-activation`), Register Team has an Email field and Home has an Activation View; `convexClient.tsx`, `homeStore.tsx`, `teamOverrides.tsx` and `TextField.tsx` call these functions:

- **Register:** `accounts.register({ teamName, password, email })` instead of Convex Auth's `signUpWithUsernamePassword`. It refuses an address another account has (`EMAIL_TAKEN`, any case) or that isn't an address (`INVALID_EMAIL`), then passes on the team name and password errors as before. On `status: "complete"`, pass `result.tokens` to the auth client's `setSession`: the Team is signed in but not activated, and the key is on its way.
- **Activate:** while `teams.current` returns `activated: false`, show an activation form instead of the signed-in pages. `accounts.activate({ key })` takes the key as typed (case, spaces and dashes don't matter). Errors: `INCORRECT_KEY` (with `attemptsLeft`), `TOO_MANY_ATTEMPTS` and `KEY_EXPIRED` (send a new key), `NO_KEY` (no address yet: use Change email).
- **Send a new key:** `accounts.resendActivationKey({})`. **Change email** (for a typo, before activation only): `accounts.changeEmail({ email })`. Both share a limit of 3 emails per account at once, then about one every 20 minutes (`RATE_LIMITED` with `retryAfterMs`).

How it behaves:

- A key works for 24 hours and for 5 wrong tries. Only its SHA-256 is stored.
- Until activated, every other function treats the Team as signed out: queries return null, mutations throw `NOT_ACTIVATED`, and the AI answers "Activate your account to use AI." Signing in still works, so a Team can come back later to enter its key.
- **Forgot password** (`convex/passwordReset.ts`, page `/reset-password`): `passwordReset.requestCode({ teamName })` emails a code to the account's address and always answers `sent`, so the page can't be used to find out which team names exist (limited to 3 emails per team name at once, then about one every 20 minutes, and 60 an hour across all teams). `passwordReset.resetPassword({ teamName, code, newPassword })` sets the password, logs out every session of the account, and activates the account if it wasn't yet. A wrong code, an expired one (30 minutes), one past 5 wrong tries, or an unknown team name all give `INVALID_CODE`. The page then logs in with the new password.
- Accounts made before emails existed all have erik.orlowski@gmail.com, so their reset codes go there.
- An address waiting for activation is taken too, so nobody else can register with it meanwhile.
- The accounts made before emails existed share the address erik.orlowski@gmail.com. That address is taken for new accounts.
