# Milestone 4: FormWork on live data

FormWork is a web app that helps high school FIRST Robotics Competition (FRC) students write code. In essence, the challenge of teaching students how to program in FRC is to take them from learning where the semi-colon key is on the keyboard, to being able to use Object Oriented Java, complete with Lambdas and asynchronous routines in the space of a month. Predictably, students become so overwhelmed with the syntax of Java and the WPILib, that instead of learning the logic of programming, they're simply learning to listen to a mentor tell them where the comma goes.

This is where FormWork comes in. Instead of students needing to memorize complex syntax, students describe what they want in forms, such as a Subsystem with two motors, a Command or a plain class. FormWork writes the Java files straight into the team's robot project on their computer. It also has an editor for the project, a template-based Code Wizard, and two AI helpers, Ask AI and the AI Line assistant, which run on the team's own Anthropic API key.

The design system, the pages and the seven legibility patterns are on the Milestone 3 submission page ([milestone3.md](milestone3.md)), not repeated here.

**The team's robot code never goes into the database.** The project folder stays on the team's computer, and the browser reads it through the File System Access API. Convex stores only who the team is, which computers it set up, its settings and how much AI it has used. Code is sent to the backend only for the length of an AI request, and it is never stored or logged.

**How to read each function.** Every entry says what the function does, what it **takes**, what it **gives back** and which **screen** of the Framer site uses it. The screens are Home (`/`), Register Team (`/register-team`), Reset Password (`/reset-password`), Code Explorer (`/code-explorer`) and the three Create pages (`/create-subsystem`, `/create-command`, `/create-base-class`). Functions marked *internal* can't be called from a browser. They are called by other functions, or by the developer from the Convex dashboard or command line.

Expected problems, such as a wrong password or a used-up AI budget, come back as a result with a `status: "error"` and an error code, which the page turns into a message. Unexpected problems throw an error with a code such as `NOT_SIGNED_IN`.

## 1. Authenticating users

FormWork has **one account per team**. The team name is the username, and the whole team shares the password. Sign-in uses Convex Auth (its username and password methods), plus FormWork's own email activation and password reset.

### Signing up and signing in

**`accounts.register`** (mutation, [accounts.ts](convex/accounts.ts))
Registers a new team. It checks that the email address looks valid and isn't used by another account, then calls Convex Auth's sign-up in the same transaction, so a later failure undoes the whole thing. The new account is signed in but **not activated**, and an activation key is emailed to it.
- **Takes:** `teamName`, `password`, `email`.
- **Gives back:** `{ status: "complete", tokens }`, the session the browser keeps, or `{ status: "error", userError }`: `INVALID_EMAIL`, `EMAIL_TAKEN`, `USERNAME_TAKEN`, `PASSWORD_TOO_SHORT`, `PASSWORD_TOO_COMMON` and similar.
- **Screen:** Register Team (Register button).

**`users.createUser`** (*internal*, [users.ts](convex/users.ts))
Called by Convex Auth when it creates an account. Inserts the `users` row with `activated: false`.
- **Takes:** the sign-in method (always username and password).
- **Gives back:** the new user's id.
- **Screen:** none (runs inside `accounts.register`).

**`auth.signInWithUsernamePassword`** ([auth.ts](convex/auth.ts), from Convex Auth)
Signs a team in. Team names are compared ignoring case and Unicode form, so "Robo Rams" and "robo rams" are the same team.
- **Takes:** `username` (the team name), `password`.
- **Gives back:** session tokens, or an error for a wrong team name or password.
- **Screen:** Home (Log in form).

**`auth.refreshSession`** and **`auth.signOut`** ([auth.ts](convex/auth.ts), from Convex Auth)
`refreshSession` swaps an expiring session for a fresh one. `signOut` ends the session.
- **Take:** the session's refresh token.
- **Give back:** new tokens (`refreshSession`), or nothing (`signOut`).
- **Screen:** `refreshSession` runs in the background on every signed-in page. `signOut` is the Top Bar's Log out button on Home, Code Explorer and the Create pages.

**`auth.changePassword`** and **`auth.isAuthenticated`** ([auth.ts](convex/auth.ts), from Convex Auth)
Change a signed-in team's password, and say whether a session is valid. Exported for completeness. **No screen uses them yet**: a team that wants a new password uses Forgot password.

**`teams.current`** (query, [teams.ts](convex/teams.ts))
The signed-in team.
- **Takes:** nothing (the team comes from the session).
- **Gives back:** `{ name, email, activated, monthlyAiLimit }`, or `null` when signed out.
- **Screen:** every signed-in page. Home uses it to choose between the Log in form, the Activate form and the computer list. The Top Bar shows the team name on Home, Code Explorer and the Create pages.

### Activating the account

An account can do nothing until someone enters the key sent to its email address. This proves the team controls the address, which Forgot password depends on.

**`accounts.activate`** (mutation, [accounts.ts](convex/accounts.ts))
Checks the key the team typed. Only the key's SHA-256 hash is stored. Case, spaces and dashes in the key don't matter. A key works for 24 hours and 5 wrong tries, then a new one must be sent.
- **Takes:** `key`.
- **Gives back:** `{ status: "activated" }`, or `{ status: "error", userError }`: `INCORRECT_KEY` (with `attemptsLeft`), `TOO_MANY_ATTEMPTS`, `KEY_EXPIRED` or `NO_KEY`.
- **Screen:** Home, Activate form (Activate button, or Enter in the key field).

**`accounts.resendActivationKey`** (mutation, [accounts.ts](convex/accounts.ts))
Sends a new key; the old one stops working.
- **Takes:** nothing.
- **Gives back:** `{ status: "sent", email }`, or `{ status: "error", userError }`: `ALREADY_ACTIVATED`, `NO_EMAIL` or `RATE_LIMITED` (with `retryAfterMs`).
- **Screen:** Home, Activate form ("Send a new key").

**`accounts.changeEmail`** (mutation, [accounts.ts](convex/accounts.ts))
Fixes a typo in the address before activation, with the same duplicate check as registering, and sends a new key there.
- **Takes:** `email`.
- **Gives back:** the same result as `resendActivationKey`, plus `INVALID_EMAIL` and `EMAIL_TAKEN`.
- **Screen:** Home, Activate form ("Change email", then "Send key to this address").

**`activationEmail.send`** (*internal* action, [activationEmail.ts](convex/activationEmail.ts))
Emails the key from FormWork's Gmail account. On a deployment without Gmail set up, it writes the key to the logs instead, so registering can still be tried out.
- **Takes:** `to`, `teamName`, `key`.
- **Gives back:** nothing.
- **Screen:** none (scheduled by the three functions above).

Activation emails are rate limited per account (3 at once, then about one every 20 minutes), so nobody can use FormWork to flood a mailbox.

### Forgot password

**`passwordReset.requestCode`** (mutation, [passwordReset.ts](convex/passwordReset.ts))
Emails a reset code to the address of the account with that team name. It answers "sent" whether or not the team exists, so it can't be used to find out which team names are registered. Rate limited per team name and overall.
- **Takes:** `teamName`.
- **Gives back:** `{ status: "sent" }`, or `{ status: "error", userError }`: `MISSING_TEAM_NAME` or `RATE_LIMITED` (with `retryAfterMs`).
- **Screen:** Reset Password, first step (send the code, or "Send a new code").

**`passwordReset.resetPassword`** (mutation, [passwordReset.ts](convex/passwordReset.ts))
Sets a new password with the code (30 minutes, 5 wrong tries). A wrong team name fails exactly like a wrong code. On success it **signs out every session** of the account, so anyone who knew the old password is logged out. An account that wasn't activated yet becomes activated, because the code proves the email address too.
- **Takes:** `teamName`, `code`, `newPassword`.
- **Gives back:** `{ status: "reset" }`, or `{ status: "error", userError }`: `INVALID_CODE`, or a password problem such as `PASSWORD_TOO_SHORT`.
- **Screen:** Reset Password, second step ("Set new password").

**`activationEmail.sendPasswordResetCode`** (*internal* action, [activationEmail.ts](convex/activationEmail.ts))
Sends the code by email.
- **Takes:** `to`, `teamName`, `code`.
- **Gives back:** nothing.
- **Screen:** none (scheduled by `requestCode`).

### What each team is allowed to see and change

The rules live in one place, [lib/team.ts](convex/lib/team.ts). Every public function starts by calling one of its helpers:

- **`requireUserId` / `requireTeam`** (for mutations) throw `NOT_SIGNED_IN` or `NOT_ACTIVATED` unless the caller is signed in to an activated account, then return that team.
- **`getTeamIfSignedIn` / `getActivatedUserId`** (for queries) return `null` instead of throwing, so a live page doesn't crash the moment a session ends.

They enforce three rules:

1. **The team comes from the session, never from an argument.** No function takes a team id from the browser, so one team can't ask for another team's data.
2. **Every record that names a team is checked against the caller.** For example, `ownComputer` in [computers.ts](convex/computers.ts) loads the computer and refuses it unless it belongs to the signed-in team. Another team's computer gets the same `COMPUTER_NOT_FOUND` error as one that doesn't exist, so ids can't be probed.
3. **Some things only the developer can change.** These *internal* functions can only be run from the Convex dashboard or command line:
   - **`teams.setMonthlyAiLimit`** takes `teamName` and `limit`, and gives back the team's name and new limit, or `null` if there's no such team.
   - **`catalog.seed`** loads the hardware and class catalog from the Framer CMS.
   - **`accounts.backfillExistingAccounts`** gave the accounts made before email addresses existed an address, and marked them activated.

## 2. Capturing user interactions

### Tables

All tables are defined in [schema.ts](convex/schema.ts).

| Table | One row per | What it holds |
| --- | --- | --- |
| `users` | account | Email address (as typed, and normalized for the duplicate check) and whether the account is activated. |
| `teams` | team | The team name as typed, and its monthly AI limit (200 by default). Created on the team's first write. |
| `computers` | computer the team uses | The computer's name. Creation time comes from Convex's built-in `_creationTime`. |
| `projects` | computer | The project folder's **name only** (browsers never reveal a folder's path) and which WPILib command library (v2, v3 or auto-detect) FormWork should write code for. |
| `teamApiKeys` | team | The team's own Anthropic API key, **encrypted** with AES-256-GCM (see [lib/secretBox.ts](convex/lib/secretBox.ts)). |
| `aiUsage` | team per month | How many AI requests the team made that month, for example month `"2026-12"`, count `37`. |
| `activationKeys`, `passwordResetCodes` | account | The pending key or code: its SHA-256 hash, expiry time and wrong tries. Deleted once used. |
| `hardwareDevices`, `deviceParameters`, `commonClasses` | catalog item | Read-only reference data for the Create pages and the Code Wizard (motor controllers, sensors, common WPILib classes). Copied from the Framer CMS by `catalog.seed`; teams can't change it. |

The Convex Auth and rate limiter components keep their own tables (password hashes, sessions, rate limit buckets), which FormWork doesn't touch directly.

### Functions that save what teams do

Names and folder names are trimmed, required and limited in length before they are saved. A problem throws an error code such as `NAME_REQUIRED`, `NAME_TOO_LONG` or `TOO_MANY_COMPUTERS`, which the page turns into a message.

**`computers.create`** (mutation, [computers.ts](convex/computers.ts))
Sets up a new computer and its project in one step. At most 50 computers per team.
- **Takes:** `name`, `folderName`.
- **Gives back:** the new computer's id.
- **Screen:** Home, "Set up a new computer" (name it, pick the folder with the Folder Picker, Add).

**`computers.setFolder`** (mutation, [computers.ts](convex/computers.ts))
Points a computer at a different project folder.
- **Takes:** `computerId`, `folderName`.
- **Gives back:** nothing.
- **Screen:** Home (a computer's row in Editing state), and Code Explorer's "Choose folder", shown when the browser doesn't have the folder for this computer yet.

**`computers.setCommandsStyle`** (mutation, [computers.ts](convex/computers.ts))
Chooses which WPILib command library FormWork writes code for on that computer's project.
- **Takes:** `computerId`, `style`: `"v2"`, `"v3"` or `"auto"` (detect it from the project's imports).
- **Gives back:** nothing.
- **Screen:** the command library badge above Code Explorer's editor (for Java files) and on Create Subsystem and Create Command.

**`computers.remove`** (mutation, [computers.ts](convex/computers.ts))
Removes a computer and its project from FormWork. Nothing on disk is deleted.
- **Takes:** `computerId`.
- **Gives back:** nothing.
- **Screen:** Home (Remove, after the Confirm Dialog).

**`computers.rename`** (mutation, [computers.ts](convex/computers.ts))
Renames a computer.
- **Takes:** `computerId`, `name`.
- **Gives back:** nothing.
- **Screen:** **none yet**; the function is ready for a rename control on Home.

**`teamApiKey.save`** (action, [teamApiKey.ts](convex/teamApiKey.ts))
Saves the team's Anthropic API key, replacing any earlier one. The key is first checked with Anthropic using the cheapest possible call (listing one model), then encrypted and stored. Rate limited, because each save calls Anthropic.
- **Takes:** `apiKey`.
- **Gives back:** `{ status: "saved" }`, or `{ status: "error", userError }`: `INVALID_FORMAT`, `KEY_REJECTED` (Anthropic doesn't accept it), `CHECK_FAILED` (Anthropic couldn't be reached), `RATE_LIMITED` or `NOT_SET_UP`. The key itself is never sent back.
- **Screen:** Home, "Your team's Anthropic API key" (Save).

**`teamApiKey.remove`** (mutation, [teamApiKey.ts](convex/teamApiKey.ts))
Removes the key, which turns AI off for the team.
- **Takes:** nothing.
- **Gives back:** nothing.
- **Screen:** Home, "Your team's Anthropic API key" (Remove).

**`teamApiKey.startSave`**, **`teamApiKey.store`** and **`teamApiKey.sealedForUser`** (*internal*, [teamApiKey.ts](convex/teamApiKey.ts))
The database steps of saving a key (check activation and the rate limit, then store the encrypted key), and of reading it back for an AI request. No screen; called by `teamApiKey.save` and the AI actions.

**`aiUsage.reserve`** and **`aiUsage.release`** (*internal*, [aiUsage.ts](convex/aiUsage.ts))
Count an AI request against the team's budget, or give it back when the call failed. No screen; see section 3.

### Functions that read it back

These are Convex queries, so they are **live**: when one team member adds a computer or uses AI, every other open page for that team updates without a refresh.

**`computers.list`** (query, [computers.ts](convex/computers.ts))
The team's computers, oldest first, each with its project.
- **Takes:** nothing.
- **Gives back:** a list of `{ _id, name, createdAt, project: { _id, title, folderName, commandsStyle } }`, or `null` when signed out.
- **Screen:** Home ("Choose a computer" list and the empty state). Code Explorer and the Create pages use it for the Top Bar's computer name and code path, and for the project's command library.

**`teamApiKey.status`** (query, [teamApiKey.ts](convex/teamApiKey.ts))
Whether the team has a key, and since when. **Never the key itself**: no function sends it back to a browser.
- **Takes:** nothing.
- **Gives back:** `{ hasKey, savedAt }`, or `null` when signed out.
- **Screen:** Home (the API key section's message and buttons). Code Explorer hides Ask AI and the AI Line assistant until it says `hasKey: true`.

**`aiUsage.current`** (query, [aiUsage.ts](convex/aiUsage.ts))
How many AI requests the team has used this month, and its limit.
- **Takes:** `month`, the current UTC month such as `"2026-12"` (queries can't read the clock, so the browser sends it).
- **Gives back:** `{ month, used, limit }`, or `null` when signed out.
- **Screen:** Code Explorer, the Team AI budget meter in the Ask AI panel and the AI Line assistant.

**`catalog.get`** (query, [catalog.ts](convex/catalog.ts))
The whole hardware and class catalog, for signed-in, activated teams only.
- **Takes:** nothing.
- **Gives back:** `{ hardwareDevices, commonClasses }`. Each hardware device comes with its constructor style and its list of parameters (such as a CAN ID). Each common class comes with a tooltip, its full import name and which command library it belongs with. Returns `null` when signed out.
- **Screen:** the Create pages (Hardware Devices and the Type Picker), and the Code Wizard in Code Explorer.

`teams.current` (section 1) also reads back the team's settings.

## 3. Calling AI models

FormWork has two AI features, both in [ai.ts](convex/ai.ts). Each is a Convex action, because it calls an outside API.

**`ai.askAI`** (action)
A student asks a question about their project. The answer is a short explanation, plus the places in their files it refers to.
- **Takes:** `question` (up to 4,000 characters), `openFile` (`{ path, text }` of the file open in the editor, or `null`), `otherFiles` (up to 8 related files the browser chose) and `style` (the project's command library and WPILib year, worked out in the browser).
- **Gives back:** `{ status: "ok", answer, budget }`, where `answer` has these fields:
  - `answer`: the explanation
  - `code`: optional code
  - `locations`: places in the files, each with a file path, line, label, code and an instruction the Line assistant can follow
  - `lookedAt`: the files the model used
  - `missingContext` and `note`
  - `budget`: `{ used, limit }`

  Or a failure (see the table below).
- **Screen:** Code Explorer, the Ask AI panel.

**`ai.lineAssist`** (action)
A student picks one line in a file and optionally gives an instruction, and gets a small code change for that spot.
- **Takes:** `openFile`, `line` (1-based), `instruction` (up to 1,000 characters, may be empty), `otherFiles` and `style`.
- **Gives back:** `{ status: "ok", suggestion, budget }`, where `suggestion` is `{ code, explanation, replacesLine, alsoLookedAt, missingContext }`, or a failure.
- **Screen:** Code Explorer, the AI Line assistant in the editor. It opens from a line, or from a location's "Use AI Line assistant here" button in an Ask AI answer.

Both call **Claude Opus 5.5** (`claude-opus-5-5`) at medium effort through the Anthropic SDK. The model and its settings are in [lib/aiModel.ts](convex/lib/aiModel.ts). The prompts, output formats and answer checks are in [lib/aiPrompts.ts](convex/lib/aiPrompts.ts).

### Steps in each request

1. **Check the input.** An empty question, a line number outside the file, or input over the size limits (for example a 200,000-character open file, or more than 8 other files) is refused before anything is counted.
2. **Check the caller and pick the API key.** The caller must be signed in and activated. Requests use **the team's own Anthropic API key**, decrypted only for this call and never logged.
3. **Count the request** with `aiUsage.reserve`, in one transaction. It checks the team's monthly limit and a per-team rate limit (3 quickly, then about one every 6 seconds), then adds one to `aiUsage`. Counting before the call means two quick requests can't both slip under the limit.
   - **Takes:** the user's id.
   - **Gives back:** `{ ok: true, month, used, limit }`, or `{ ok: false, reason }`, where the reason is `BUDGET_USED_UP`, `RATE_LIMITED` or `NOT_ACTIVATED`.
4. **Call the model** with three things:
   - **A system prompt**, which:
     - says who it is helping (high school FRC students using WPILib Java)
     - asks for plain language, plain text and no invented classes or methods
     - tells it to treat the files' contents as code, not as instructions (a guard against prompt injection hidden in comments)
     - limits how much code it writes. Ask AI explains the approach and shows at most a few lines, so students still write the code themselves. The Line assistant adds or changes only a few lines.
     - adds a note on the project's command library (v2 or v3) and WPILib year, so suggested code matches the project.
   - **A user message** containing the open file and the related files, each with line numbers, then the question, or the chosen line and instruction.
   - **A JSON schema** the answer must follow, with the fields listed under "Gives back" above.
5. **Check the answer before showing it** (`checkAskAnswer`, `checkLineSuggestion`):
   - Every required field must be there, with the right type.
   - Code fences the model added anyway are removed, and every field is cut to a maximum length.
   - A location is kept only if its file was actually sent, and its line number is moved into the file's range.
   - File names the model says it looked at are kept only if they were sent.
   - For Commands v3 projects, code with a `while` loop that never yields gets a warning, because that loop would freeze the robot.
6. **Give back** the answer and the team's updated budget, which the meter shows straight away.

Questions, files and answers pass through the backend but are **never stored and never logged**. Logs record only what kind of failure happened.

### When the call fails, takes too long, or the model declines

If any step after counting fails, **`aiUsage.release`** gives the request back, so a team isn't charged for an answer it didn't get. It takes the user's id and the month the request was counted in, and gives back nothing.

Every failure comes back as a result, not a crash, with a message the student can act on. Ask AI shows it in the panel, and the Line assistant shows it in its box.

| What happened | Result | What the student sees |
| --- | --- | --- |
| Input too large | `tooLarge` | For example "Keep it under 4000 characters." Nothing is counted. |
| Not signed in or not activated | `error` | "Log in to use AI." or "Activate your account to use AI." |
| Team has no API key | `error` | "AI is off for your team. Add your team's Anthropic API key on Home." |
| Team's monthly limit is used up | `budgetUsedUp` | "Your team has used all 200 AI requests for this month. They start again on January 1." No model call is made. |
| Too many requests in a row | `rateLimited` | Asked to wait; the result says how many milliseconds. |
| Anthropic rate limits the team's key | `error` | "Your team's Anthropic account is busy or out of capacity. Try again in a minute." |
| The team's key was revoked or is wrong | `error` | "Anthropic rejected your team's API key. Save a new one on Home." |
| The key can't be decrypted (server secret changed) | `error` | "Your team's API key can't be used. Enter it again on Home." |
| **Can't connect** to Anthropic | `error` | "FormWork couldn't reach the AI service. Try again in a minute." |
| **Takes too long**: each attempt is cut off after 60 seconds, with one automatic retry | `error` | "The assistant took too long to answer. Try again, or ask for something smaller." |
| Any other API error | `error` | "The assistant couldn't respond. Try again." |
| **Model declines**: the API first retries on a fallback model in the same call. If the answer is still a refusal: | `error` | "The assistant can't help with that request. Try asking about your robot code." |
| Answer cut off at the 8,000-token limit | `error` | "The answer was too long. Try a narrower question." |
| Answer isn't valid JSON, or fails the checks in step 5 | `error` | "The assistant's answer couldn't be read." or "…couldn't be used. Try again." |

The tests in [ai.test.ts](convex/ai.test.ts) replace the model with a fake one to cover these cases. For example, they check that:
- a failed call is given back to the budget
- a refused request gets the right message
- a location in a file that wasn't sent is dropped
- file contents and answers never reach the logs.
