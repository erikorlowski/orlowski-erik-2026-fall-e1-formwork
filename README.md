# FormWork

FormWork is a web app that helps high school FIRST Robotics Competition (FRC) students write code. In essence, the challenge of teaching students how to program in FRC is to take them from learning where the semi-colon key is on the keyboard, to being able to use Object Oriented Java, complete with Lambdas and asynchronous routines in the space of a month. Predictably, students become so overwhelmed with the syntax of Java and the WPILib, that instead of learning the logic of programming, they're simply learning to listen to a mentor tell them where the comma goes.

 This is where FormWork comes in. Instead of students needing to memorize complex syntax, students describe what they want in forms, such as a Subsystem with two motors, a Command or a plain class. FormWork writes the Java files straight into the team's robot project on their computer. It also has an editor for the project, a template-based Code Wizard, and two AI helpers, Ask AI and the AI Line assistant, which run on the team's own Anthropic API key.

- **Front end:** a Framer site ("O Erik – FormWork"). It is built from canvas components and React code components, with code overrides that connect the canvas to data.
- **Back end:** [Convex](https://convex.dev), in [convex/](convex/) in this repository. It holds accounts, computers, settings, the catalog and the AI calls.
- **Robot code:** never leaves the team's computer, except during an AI request. The browser reads and writes it directly through the File System Access API.

---

## 1. Handoff specification

This section is for a development team that has never seen FormWork. It covers what to build, the states each part can be in, the data it needs, and the edge cases we already ran into. The details of every backend function, including what it takes, what it gives back and which screen calls it, are in the Milestone 4 submission. The design system (colors, type, spacing, motion) and the reasons behind the design choices are in the Milestone 3 submission.

### 1.1 Who uses it, and the main flow

The users are students on an FRC team, working on a school or team laptop, often in a hurry during a build session. One team shares one account. The team name is the username, and everyone on the team uses the same password.

1. A team registers with a team name, an email address and a password, then activates the account with a key emailed to that address.
2. On Home, the team sets up a Computer: it names the laptop it's using and picks the robot project folder on it.
3. Choosing that Computer opens Code Explorer: a file tree, a Java editor and the Ask AI panel.
4. From Code Explorer, New Subsystem, New Command and New Class open a Create page in a new tab. The student fills in a form, watches the Java preview, and presses Create. The file is written to disk, the tab closes, and Code Explorer opens the new file.

### 1.2 Site map

| Path | Page | Reached from | Notes |
| --- | --- | --- | --- |
| `/` | **Home** | Entry point; Log out from any page | Shows one of three views: **Log in**, **Activate your team** (registered but not yet activated) or **Choose a computer**. |
| `/register-team` | **Register Team** | "Register your team" link on Home | Form, then a "Team created" card that links back to Home. |
| `/reset-password` | **Reset Password** | "Forgot password?" on Home's Log in form | Three steps on one page: team name, then code and new password, then done. |
| `/code-explorer` | **Code Explorer** | Choosing a computer on Home | Keeps the open file in the address (`?file=…`), so a reload reopens it. Without a signed-in team or a selected computer, it goes to Home. |
| `/create-subsystem` | **Create Subsystem** (titled "New Mechanism" in a Commands v3 project) | Button in Code Explorer, in a new tab | Uses the **Create Page** layout template. Cancel and Create close the tab. |
| `/create-command` | **Create Command** | Button in Code Explorer, in a new tab | Same template. |
| `/create-base-class` | **Create Base Class** | Button in Code Explorer, in a new tab | Same template. |

The site is flat: every page is one level below the root. There are no CMS detail pages.

### 1.3 Data model

FormWork stores data in three places. Developers should know which is which before writing any code.

| Where | What lives there | Who can change it |
| --- | --- | --- |
| **Convex tables** | Accounts, teams, computers, projects, the encrypted API key, AI usage, and a copy of the catalog | The app (through Convex functions); the catalog only by re-seeding |
| **Framer CMS collections** | The catalog's source: Hardware Device, Device Parameter, Common Class | The designer, in Framer |
| **The browser** | Each Computer's folder access, the selected computer, recent Code Wizard recipes | The browser only; never synced |

The robot code itself (folders, files, file contents) is **not stored anywhere** by FormWork. It stays on disk.

#### Convex tables ([convex/schema.ts](convex/schema.ts))

```
users ──1:1── teams ──1:N── computers ──1:1── projects
  │             │
  │             ├──1:1── teamApiKeys      (encrypted Anthropic key)
  │             └──1:N── aiUsage          (one row per team per month)
  ├──1:1── activationKeys                 (pending key, hash only)
  └──1:1── passwordResetCodes             (pending code, hash only)

hardwareDevices ──1:N── deviceParameters  (catalog)
commonClasses                             (catalog)
```

| Table | Key fields | Refers to |
| --- | --- | --- |
| `users` | `email`, `normalizedEmail`, `activated` | (Convex Auth keeps the username and password hash in its own component tables) |
| `teams` | `name`, `monthlyAiLimit` (default 200) | `userId` → `users` |
| `computers` | `name`, `_creationTime` | `teamId` → `teams` |
| `projects` | `title`, `folderName`, `commandsStyle` (`"v2"`, `"v3"` or missing for auto) | `computerId` → `computers` |
| `teamApiKeys` | `ciphertext`, `iv`, `savedAt` | `teamId` → `teams` |
| `aiUsage` | `month` (`"2026-12"`), `count` | `teamId` → `teams` |
| `activationKeys` | `keyHash`, `expiresAt`, `failedAttempts` | `userId` → `users` |
| `passwordResetCodes` | `codeHash`, `expiresAt`, `failedAttempts` | `userId` → `users` |
| `hardwareDevices` | `slug`, `title`, `shortTitle`, `tooltip`, `constructorStyle`, `sortOrder` | none |
| `deviceParameters` | `slug`, `title`, `configuredInInitialConstructor`, `configurationStyle`, `sortOrder` | `hardwareDeviceId` → `hardwareDevices` |
| `commonClasses` | `slug`, `title`, `tooltip`, `qualifiedName`, `commandsStyle` (`v2`, `v3`, `both`) | none |

#### Framer CMS collections

| Collection | Fields | Refers to | Becomes Convex table |
| --- | --- | --- | --- |
| **Hardware Device** (11 items) | Title, Slug, Tooltip, Constructor Style, Device Parameters | Device Parameters → Device Parameter (many) | `hardwareDevices` |
| **Device Parameter** (38 items) | Title, Slug, Configured in Initial Constructor, Configuration Style | Hardware Device → Hardware Device (one) | `deviceParameters` |
| **Common Class** (20 items) | Title, Slug, Tooltip (rich text), Commands Style | none | `commonClasses` |

**How the CMS and Convex connect.** Framer code components can't read the CMS at runtime, so the catalog is copied into Convex. The script `scripts/framer-export-cms.js` exports the collections, `scripts/build-catalog-seed.mjs` builds `seed/catalog.json`, and `npm run seed:catalog` loads it with `catalog:seed`. The CMS slug is the shared key, so seeding can run again safely. The two-way link between Hardware Device and Device Parameter in the CMS becomes one foreign key, `deviceParameters.hardwareDeviceId`, ordered by `sortOrder`. A Common Class's `qualifiedName` (its import line) is taken from the code in its tooltip. **After editing the catalog in Framer, it must be re-seeded, or the app won't see the change.**

**Old collections, not to build.** The CMS also holds **Team**, **Computers**, **Projects**, **Folders** and **Files**, the sample data from the clickable prototype. Nothing reads them any more: they were replaced by the Convex tables and by reading files from disk. The Team collection has a "Password Hash" field from that prototype. Don't build on these collections. They should be deleted.

#### In the browser

| What | Where | Why it isn't in Convex |
| --- | --- | --- |
| Each Computer's folder access (a `FileSystemDirectoryHandle`), keyed by computer id | IndexedDB (`folderAccess.tsx` in Framer) | It's a browser permission, not data, and it only works in the browser that made it. |
| The selected computer id | localStorage | A Create page in a new tab needs to know which computer it is writing to. |
| The 3 most recently used Code Wizard recipes | localStorage | Convenience only. |
| The Ask AI conversation and AI suggestions | Memory only | Cleared on reload, by design. Nothing the AI says is stored. |

### 1.4 The central entity: Computer (with its Project)

**The Computer is what everything else hangs on, and it lives in Convex tables** (`computers`, plus its one `projects` row). It's not in a CMS collection.

- **It connects** the **Team**, the cloud account, to **the robot code on a particular laptop**, which only that laptop's browser can reach through the folder access stored under the Computer's id in IndexedDB.
- **It carries the state** every working screen depends on: the computer's name, the project folder's name, and the team's choice of command library (Commands v2, v3 or auto-detect). The folder and command library are stored on the Project row.
- **Everything after Home is scoped to one Computer.** Code Explorer, the Create pages, the Code Wizard and both AI tools all start from "the selected Computer", and the Top Bar shows it.

Each Computer has exactly one Project. They are two tables so a Project can later hold more per-project settings, but they are created and removed together (`computers.create`, `computers.remove`), and a developer can treat them as one record.

The Team is the owner and security boundary: every function gets the team from the session, never from an argument. But the Team is not where the working state is. A team can have up to 50 Computers.

### 1.5 Components

**How components are built.** Framer canvas components (C) hold the look. React code components (Code) are used wherever runtime logic is needed: typing values that other components read, lists that grow, files, the editor, AI. **Code overrides** in `teamOverrides.tsx` attach data and actions from Convex to canvas components without changing their design. Code components can't contain canvas components, so the code components use a small code UI kit (`formworkUI.tsx`) built to match the canvas Button, Message, Badge and Text Input exactly. Keep them in step.

Each component below lists:
- **Context:** when a person meets it and what they want at that moment.
- **States:** the states it can be in.
- **Data:** the data it expects.
- **Edge cases:** the known ones.

#### Shared primitives

**Button** (C, and a matching Button in Code)
What it is: the one button used everywhere.
- **Context:** students meet it whenever they want to act, such as Log in, Create or Accept, and want to know at a glance which action is the main one and which is risky.
- **States:** variants Primary, Secondary, Ghost, Destructive and Disabled. Primary, Secondary, Destructive and Ghost each have a hover state. While waiting, the label changes ("Activating…", "Sending…").
- **Data:** Label, Link or On Click, optional Icon (Show Icon), Open In New Tab.
- **Edge cases:** Create pages keep their Create button clickable when the form has a problem: clicking it scrolls to and marks the first problem, instead of a silently disabled button.

**Text Input** (C) and **Text Field** (Code, `TextField.tsx`)
What it is: a labelled text box.
- **Context:** students meet it when typing a team name, password, key, computer name or class name, and want to know right away if what they typed is wrong.
- **States:** Text Input has Default, Code (monospace) and Error. Text Field has text or password type, optional monospace, and an error state with error text.
- **Data:** Label, Placeholder, Helper Text, Error Text, and **Field**. The Field setting names the shared store slot the value goes into (team name, email, password, confirm password, activation key, computer name, API key, reset code, new password), so buttons and overrides can read it. Pressing Enter fires On Submit.
- **Edge cases:** code can't read a canvas Text Input's value, so every field whose value is used is a Text Field. The API key field is always a password field, and the key is never shown again after saving.

**Message** (C, and a matching Message in Code)
What it is: an inline notice.
- **Context:** students meet it right next to the thing that went wrong or right. They want to know what happened and what to do next.
- **States:** Error, Warning, Info and Success, each with its own icon, so the meaning doesn't depend on color alone.
- **Data:** Title, Body, Show Body.
- **Edge cases:** server errors arrive as codes (for example `EMAIL_TAKEN` or `RATE_LIMITED` with `retryAfterMs`), and the page turns each into a message. Every code a function can return needs its own message.

**Spinner, Badge, InfoTip, Checkbox, PlaceholderHint, IconButton** (Code, `formworkUI.tsx`)
What they are: small code-only pieces.
- **Context:** students meet them inside forms and panels. Spinner tells them work is happening. Badge labels a state ("Preview · read-only"). InfoTip explains a field in place. PlaceholderHint offers a suggested value that the right-arrow key fills in.
- **States and data:** PlaceholderHint shows a suggestion until the field has a value. The others take only their content.

#### Shared building blocks

**Top Bar** (C)
What it is: the bar across the top of every page.
- **Context:** students meet it on every page, and want to know which team, computer and project they're working in, and how to log out.
- **States:** Logged out (product name only), Logged in (team name and Log out), Workspace (team, computer, code path, Switch Computer and Log out; on Code Explorer), and Create tab (page title; on the Create pages).
- **Data:** Team Name, Computer Name, Code Path, Page Title, On Log Out. These are filled in by the overrides `withTeamTopBar`, `withActivationTopBar` and `withWorkspaceTopBar`.
- **Edge cases:**
  - Log out must end the session first and then go Home. A plain link would leave the page before the session ends.
  - On Code Explorer and the Create pages, the bar sends the student Home if nobody is signed in or no computer is selected.
  - In a Commands v3 project, the page title says "Mechanism" instead of "Subsystem".

**List Row** (C), repeated by **Computer List** (Code, `ComputerList.tsx`)
What it is: one Computer on Home.
- **Context:** students meet it on Home right after logging in, and want to pick the laptop they're sitting at, or fix its folder.
- **States:** Default (the whole row opens Code Explorer), hover, and Editing (the code path becomes a Folder Picker with Save and Cancel). Computer List adds an empty state (Empty State) and a remove confirmation (Confirm Dialog).
- **Data:** for each computer from `computers.list`: Title (name), Subtitle (folder name), Icon, and the events On Remove, On Edit Folder and On Save Folder. Computer List takes the List Row, Empty State and Confirm Dialog through slots and fills in their controls.
- **Edge cases:**
  - The list is live: another teammate adding or removing a computer changes it in place.
  - Opening a computer checks this browser still has access to its folder. If the browser never opened it, the student is asked to choose the folder. If permission lapsed, they're asked to allow access again.

**Empty State** (C)
What it is: what an empty list shows.
- **Context:** a new team meets it on Home with no computers yet, and wants to know what to do first.
- **States:** one.
- **Data:** Icon, Title, Body.

**Confirm Dialog** (C)
What it is: a dialog over a dimmed page.
- **Context:** students meet it before something hard to undo, such as removing a computer, and want to be sure what will and won't happen.
- **States:** Destructive (red confirm button) and Neutral.
- **Data:** Title, Body, Confirm Label, Cancel Label, On Confirm, On Cancel.
- **Edge cases:** the dimmed backdrop stops the page from scrolling, and clicking it cancels. Removing a computer never touches the files on disk, and the dialog says so.

**Folder Picker** (Code, `FolderPicker.tsx`)
What it is: a "Choose folder" button that opens the computer's folder chooser and shows the chosen folder's name.
- **Context:** students meet it when setting up a computer or changing its folder, and want to point FormWork at their robot project without typing a path.
- **States:** nothing chosen (shows the empty text), folder chosen (shows its name), unsupported browser, inside Framer's preview, and error.
- **Data:** Label, Button Label, Empty Text, and **Target** (new computer or edit computer), which says which form the chosen folder goes to.
- **Edge cases:**
  - **Browsers never reveal a folder's full path**, only its name. FormWork stores the name for display and keeps the real access as a handle in IndexedDB.
  - Folder access only works in Chrome and Edge, and not inside Framer's editor preview, which runs the page in a frame. Both cases get a clear message.

#### Home, Register Team and Reset Password

These pages are mostly canvas layouts (cards, Text Fields, Buttons, Messages) wired up by overrides in `teamOverrides.tsx`, with state and actions in `homeStore.tsx`. The parts that behave like components are:

**Log in form** (Home, signed out)
- **Context:** a student meets it opening FormWork for the session, and wants to get into the team's account quickly.
- **States:** idle, logging in, error ("Incorrect team name or password").
- **Data:** team name and password.
- **Edge cases:** team names are compared ignoring case and Unicode form, so "Robo Rams" and "robo rams" are the same team. Enter in the password field logs in.

**Activation card** (Home, signed in but not activated)
- **Context:** a student meets it right after registering. They want to enter the key from the email, or get it again if it never arrived.
- **States:**
  - "Check your email" (names the address)
  - wrong key (shows the tries left)
  - too many tries, or expired (send a new key)
  - sending
  - Change email row open
  - no address on file
- **Data:** the account's email from `teams.current`, plus the results of `accounts.activate`, `resendActivationKey` and `changeEmail`.
- **Edge cases:**
  - Every other function treats a non-activated account as signed out: queries return null, mutations throw `NOT_ACTIVATED`.
  - Key emails are rate limited (3 at once, then about one every 20 minutes).
  - On a development deployment without Gmail set up, the key is written to the Convex logs instead of emailed.

**Computer setup card and API key card** (Home, activated)
- **Context:** students meet these on Home once activated. The setup card is for adding the laptop they're using. The API key card is used once, when a team turns AI on.
- **States:**
  - Setup card: idle, adding, error (name missing or too long, folder missing, 50-computer limit).
  - API key card: no key, key saved (with date), saving, rejected by Anthropic, couldn't check, rate limited.
- **Data:** computer name and folder (`computers.create`); API key (`teamApiKey.save` and `remove`, `teamApiKey.status`).
- **Edge cases:**
  - The key is checked with Anthropic before saving, and stored encrypted with the `TEAM_API_KEY_SECRET` environment variable. **Changing that secret makes every saved key unreadable**, and teams must enter their keys again.
  - No function ever returns the key.

**Register Team form**
- **Context:** a team captain meets it once, setting up the team's account.
- **States:** form, registering, error (one message per server error), "Team created".
- **Data:** team name, email, password, confirm password (`accounts.register`).
- **Edge cases:** passwords need at least 10 characters, and common passwords are refused. An email address can only belong to one team.

**Reset Password steps**
- **Context:** a student meets these when the team's shared password is lost, and wants back in without contacting anyone.
- **States:** request (team name), code (code and new password twice, with "Send a new code" and "Different team name"), and done ("Password changed").
- **Data:** `passwordReset.requestCode` and `resetPassword`.
- **Edge cases:**
  - The request step never says whether the team exists, and a wrong team name fails exactly like a wrong code.
  - A successful reset logs the team out on every computer, and activates an account that wasn't activated yet.

#### Code Explorer

**File Tree** (Code, `FileTree.tsx`)
What it is: the project's folders and files, read from disk.
- **Context:** students meet it on arriving in Code Explorer, and want to find and open the file they're working on.
- **States:**
  - starting
  - ready
  - empty project
  - no folder in this browser ("Choose folder")
  - needs permission ("Allow access")
  - folder not found (moved or deleted)
  - unsupported browser
  - inside Framer's preview
  - error
- **Data:** the folder tree from `robotProject.tsx`, loaded one folder at a time as folders open. Title is the folder name.
- **Edge cases:**
  - Build output and hidden folders are skipped.
  - The robot package folder is found by looking for the shallowest folder under `src/main/java` with `Robot.java` (or `Main.java`), and `frc/robot` is the fallback. Subsystems go in its `subsystems` folder, or `mechanisms` if that's the only one there.
  - Files are read-only in the tree: no drag, rename or delete, so FormWork never has to keep a file move in step with disk.
  - When a Create page makes a new folder (the first command creates `commands/`), the tree must reload the parent folder, or the new folder doesn't appear until a page reload.
  - On the canvas there is no disk, so a sample project (`sampleProject.tsx`) is shown.

**Code View** (Code, `CodeView.tsx`, CodeMirror 6)
What it is: the Java editor, with tabs, line numbers, syntax colors and syntax error underlines.
- **Context:** students meet it after opening a file, and want to read and change their code, then save it.
- **States:**
  - per file: loading, ready, binary (not shown), too large (open it in VS Code instead), missing, error
  - unsaved changes
  - saving
  - changed on disk
  - "Created" notice
- **Data:** the open file's text from disk, the cursor line, and `?file=` in the address.
- **Edge cases:**
  - **If the file changed on disk since it was opened** (for example in VS Code), saving asks whether to overwrite it or reload first.
  - Ctrl/Cmd+S saves.
  - The command library badge and the AI Line assistant button appear only for Java files, and the assistant only with an API key.
  - A Create page in another tab announces each new file with a `BroadcastChannel` message; Code View then opens it.

**AI Line assistant** (inside Code View)
What it is: a suggestion box drawn under a chosen line.
- **Context:** students meet it when stuck on one spot in a file, and want a small, correct change they can check before accepting.
- **States:**
  - asking (instruction box)
  - working
  - ready (code, a one-sentence explanation, "Also looked at" files, Accept / Edit / Reject)
  - editing the suggestion
  - missing context (yellow message)
  - error (with Try again, except when the input was too large)
  - budget used up
- **Data:** `ai.lineAssist` takes the file, line, instruction, related files and command library; it gives back `{ code, explanation, replacesLine, alsoLookedAt, missingContext }` and the budget.
- **Edge cases:**
  - It only adds or changes a few lines. Asked for a whole method, it gives a few lines and points to Ask AI.
  - Nothing is applied without Accept.
  - The suggestion is never saved.
  - Opening the Code Wizard closes it, and the other way round.

**Code Wizard** (inside Code View, `codeWizard.tsx`)
What it is: inserts common code from a short form, using fixed templates (no AI).
- **Context:** students meet it when they want to add something common at the cursor, such as a device, a method or a device call, without remembering the exact syntax.
- **States:**
  - choosing a recipe (search, recipes that fit this line, recent first)
  - no recipes fit (says where to put the cursor)
  - filling in (fields and a live preview)
  - editing the preview
  - needs fixing
- **Data:** the recipes in `codeRecipes.tsx`, the catalog from `catalog.get`, the project's classes read from disk, and the command library.
- **Edge cases:** it reads every Java file under `src/main/java` and recognizes Subsystems, Mechanisms and Commands by what they extend or implement, not by folder. Each insert, including its imports and fields, is one change that one Undo takes back. Opens with Ctrl/Cmd+J.

**Command library badge** (Code, `CommandsStyleBadge`)
What it is: shows "Commands v2" or "Commands v3" and the WPILib year; its menu chooses Auto, v2 or v3.
- **Context:** students meet it above the editor and on two of the Create pages, and want to be sure FormWork writes code that matches their project.
- **States:** detected, team's choice, default (no commands yet: v2), mixed (both libraries in use), older project warning.
- **Data:** detection from `build.gradle`, the vendor library files and the imports in the Java files; the team's choice from `computers.list`, saved with `computers.setCommandsStyle`.
- **Edge cases:** Create pages, the Code Wizard and both AI tools all follow this setting. In v3, WPILib calls Subsystems "Mechanisms", and the pages use that word.

**Ask AI Panel** (Code, `AskAIPanel.tsx`)
What it is: the side panel for questions about the project.
- **Context:** students meet it when they don't know how to do something in their code, and want an explanation that points them to the right place without doing the work for them.
- **States:**
  - collapsed or open
  - empty
  - conversation
  - working
  - answer, which can include:
    - code
    - Location links, each with Open and "Use AI Line assistant here" (shown only when the location has an instruction)
    - "Looked at:"
    - a note
    - missing context
  - error
  - budget used up (input turned off)
  - no API key (stays collapsed)
- **Data:** `ai.askAI` takes the question, the open file, up to 8 related files chosen in the browser (`aiContext.tsx`: files named in the question, files the open file uses, `RobotContainer.java`, `Constants.java`) and the command library. It gives back `{ answer, code, locations, lookedAt, missingContext, note }` and the budget.
- **Edge cases:**
  - Locations in files that weren't sent are dropped, and line numbers are moved into the file's range.
  - It won't write full methods to copy and paste.
  - The conversation is cleared on reload.
  - Setting: Start Collapsed.

**Team AI budget meter** (Code, `aiBudget.tsx`)
What it is: a bar and a count, such as "124 of 200 requests this month", in both AI tools.
- **Context:** students meet it before asking the AI, and want to know whether the team can afford another request.
- **States:** normal (purple), almost used up at 80% (yellow), used up at 100% (red, with the date it starts again).
- **Data:** `aiUsage.current`, live for the whole team. The browser sends the current UTC month, because Convex queries can't read the clock.
- **Edge cases:**
  - The server enforces the limit, not the meter.
  - Failed requests are given back to the budget, but still count toward the short-term rate limit, so a failing loop is stopped too.

#### Create pages

All three use the **Create Page** layout template (Top Bar in Create tab state) and one **Create Form** code component, set by its **Kind** setting (Subsystem, Command or Base Class).

**Create Form** (Code, `CreateForm.tsx`)
What it is: the form on the left, the Java Preview on the right, and the footer below.
- **Context:** students meet it after pressing New Subsystem, New Command or New Class, and want the new class's code written correctly without typing it from scratch.
- **States:** project opening or not available (same states as the File Tree), ready, creating, error, created (the tab closes).
- **Data:** the catalog (`catalog.get`), the command library, the selected computer (from localStorage), and the files in the target folder (for duplicate names and the Subsystem Picker).
- **Edge cases:**
  - The page is a separate tab, so it opens the folder itself using the access stored in IndexedDB.
  - It checks the target folder for a duplicate name while the student types and again on Create, because the folder can change in between.
  - Create writes the folder too if it doesn't exist yet.

**Class Name Field**
What it is: the new class's name, which is also its file name and path.
- **Context:** students meet it first on every Create page, and want a valid name that doesn't clash with an existing file.
- **States:** empty, valid, invalid Java name, Java keyword, warning (not starting with a capital letter), already exists.
- **Data:** the name, and the target folder's file names.

**Form Section**
What it is: a titled group with a count and an Add button.
- **Context:** students meet it when adding devices or methods, and want to see what's already there.
- **States:** empty ("No methods yet. Methods are optional."), has items.

**Hardware Device Editor** and **Device Parameter Field** (Create Subsystem; reused by the Code Wizard)
What they are: one motor or sensor, and its settings.
- **Context:** students meet them when adding a motor or sensor to a subsystem, and want the right constructor and setup code without looking up the vendor's documentation.
- **States:** collapsed (for example "TalonFX · rollerMotor") or expanded; error (missing name, duplicate name, required value missing, number expected). A motor can be set to follow another motor, with a Leader choice and "Spins opposite".
- **Data:** a Hardware Device and its Device Parameters from the catalog. Constructor parameters are required (Configured in Initial Constructor). Configuration parameters are optional, and left out of the code when empty.
- **Edge cases:**
  - Only motors of the same type that don't follow another motor can be leaders.
  - A TalonFX follower on a different CAN bus than its leader gets a warning.
  - A follower's Inverted setting is hidden, because the leader and "Spins opposite" decide it.

**Method Editor** and **Typed Parameter Row** (Create Subsystem, Create Base Class; reused by the Code Wizard)
What they are: one method (name, return type, access, parameters), and one of its parameters.
- **Context:** students meet them when planning what a class can do, and want a correct method signature with an empty body to fill in later.
- **States:** collapsed (the signature) or expanded; error (invalid name, duplicate signature, duplicate parameter). A Subsystem method can be a command factory, or (if it returns boolean) get a Trigger field.
- **Data:** Java built-in types and the Common Class list.

**Type Picker** (Code, `TypePicker.tsx`)
What it is: a searchable dropdown that also accepts a typed value.
- **Context:** students meet it when choosing a type, and want to find the right WPILib class without knowing its exact name.
- **States:** closed, open (filtered list with tooltips), error, disabled.
- **Data:** Java type mode (built-in types plus Common Classes, filtered to the project's command library) or Hardware Device mode (catalog only, no typed values).
- **Edge cases:** choosing a class adds its import to the preview.

**Subsystem Picker** (Create Command)
What it is: a checklist of the project's subsystems.
- **Context:** students meet it when making a command, and want to say which mechanisms the command uses.
- **States:** empty ("No subsystems found…"), list.
- **Data:** the `.java` files in the subsystems (or mechanisms) folder on disk, sorted by name.
- **Edge cases:** a command can't share a name with a subsystem it uses. In v3 there are extra choices for the command's shape, and it can be added to a Mechanism as a method instead of a new file.

**Java Preview** (Code, `JavaPreview.tsx`)
What it is: the read-only Java file that Create will write.
- **Context:** students meet it beside the form as they fill it in, and want to see what each field does to the code before anything is written.
- **States:** one; changed lines flash for 1.4 seconds (not while loading, and not when most of the file changes at once).
- **Data:** generated from the form by `javaGenerator.tsx`.
- **Edge cases:** strictly read-only. It is rebuilt from the form on every change, so there are never hand edits to lose. Copy works.

**Create Form Footer**
What it is: Cancel and Create, with a message area.
- **Context:** students meet it when done, and want to create the file, or understand why they can't yet.
- **States:** ready, something's missing (clicking Create scrolls to the first problem), creating, error ("A file named Intake.java already exists"), created.
- **Data:** the form's validation result. Ctrl/Cmd+Enter creates.

### 1.6 Edge cases that span the whole product

- **Browser support.** Folder access needs the File System Access API: Chrome or Edge on a computer. It doesn't work in Safari or Firefox, on phones, or inside Framer's editor preview. Each case shows a message instead of failing silently. FormWork is desktop only.
- **Permission is per browser and can lapse.** Folder access is remembered per browser and per Computer. After the browser restarts, it may ask again ("Allow access"). A different browser on the same laptop has to choose the folder again.
- **Two tabs, one project.** Create pages write to disk from their own tab, then tell Code Explorer with `BroadcastChannel`. Code Explorer must reload the folder that changed, including a folder that didn't exist before.
- **Dev and production backends.** `convexClient.tsx` picks the Convex deployment by hostname: the published site uses production, and Framer branch previews use the dev deployment. Deploy Convex changes to both, and test on a branch preview before publishing.
- **The team row is created lazily.** A `teams` row is made on the team's first write, because Convex Auth saves the username only after its create-user step. Reads have to handle a missing row (`teams.current` falls back to the defaults).
- **Older accounts share one email address.** Accounts made before email addresses existed were given one shared address and marked activated. New accounts can't share an address. That's why the duplicate check uses `first()`, not `unique()`.
- **AI requests run on the team's own key.** A team without a saved key has no AI, and both tools are hidden. The budget (default 200 a month, UTC) is counted before the model call and given back if it fails. The full list of AI failures and their messages is in [milestone4.md](milestone4.md), section 3.
- **Prompt injection.** Students' files are sent to the model. The system prompt tells it to treat file contents as code, not instructions, and the answer is checked before it is shown.
- **Nothing private is logged.** Questions, files, answers, API keys, activation keys and reset codes never go into logs. Keep it that way.

---

## 2. Working on the code

### Backend (this repository)

Read [convex/_generated/ai/guidelines.md](convex/_generated/ai/guidelines.md) before changing anything in `convex/`.

```sh
npm install
npx convex dev          # runs the dev deployment and pushes changes
npm test                # convex-test + Vitest
npm run typecheck
npm run seed:catalog    # loads seed/catalog.json into the catalog tables
```

On Windows, run the tests from `C:\…`, with a capital drive letter: Vitest fails to load the test files from a path that starts with a lowercase `c:`.

Environment variables on the Convex deployment:
- `TEAM_API_KEY_SECRET`: encrypts the teams' API keys. Never change it once set.
- `GMAIL_ADDRESS` and `GMAIL_APP_PASSWORD`: send activation and reset emails. Without them, the key is written to the logs.

How to deploy is in [deploying.md](deploying.md).

### Front end (Framer)

The code components, overrides and their shared files are in the Framer project, not in this repository. `scripts/framer-export-code.js` exports them. Edit on a Framer branch, test on the branch preview (which uses the dev Convex deployment), then merge and publish.

### More documents

- [milestone4.md](milestone4.md): every Convex function, with what it takes, what it gives back and which screen uses it.
- [milestone3.md](milestone3.md): design system, pages and legibility patterns.
- [components.md](components.md): the component plan in more detail.
- [code-explorer.md](code-explorer.md): Code Explorer.
- [commands-v3-plan.md](commands-v3-plan.md): Commands v2 and v3.
- [workflows.txt](workflows.txt): the user workflows.

## 3. AI Usage
Throughout this project, I found that AI was an incredibly helpful tool for implementation, and less so for decision making. I'll divide the project into three phases: definition, UX design and adding functionality.

In the definition phase, AI accelerated a number of reseach tasks. One important early question was how FormWork was going to interact with the teams' code. Initially, my thought process was around automating interactions through Git or through manual and error prone file downloading and copying. As I was using AI as a research tool for this problem, it suggested having the application directly interface with the computer's file system. I did not know that this was even an option (and in fact it's only an option on Chrome and Edge), but this decision removed a large chunk of complexity and potential friction points from me as a developer and from teams using the application. What I refused to delegate in this phase was the definition of the workflows teams would interact with. To do this, I made precise documentation for each major workflow, and used that as an input to AI throughout the project. What AI got wrong was the FRC programming landscape. Mainly, during the idea generation phase, AI proposed several projects that were already fairly mature tools in the FRC ecosystem, where I would not be adding any significant value.

AI was incredibly useful during the UX design portion of the project. During this phase, what AI accelerated for me was nearly all interactions of manually changing components. My workflow was first to ask the AI to create a color scheme for the application. After approving this, I asked AI to create a list of components needed to implement my workflows document, and then implement these components. Finally, I was able to go page by page and AI did a remarkably good job of creating the front end. What I didn't delegate were decisions on critical components for the user's experience. One large decision was using CodeMirror as the main editor and enabling basic Java syntax checking. Most of what the AI got wrong were minor details, some of which, if I were handling manually, I likely wouldn't have had the ability to fix. An example is in the Create Subsystem page, it had default values entered into textboxes, but there was no way to actually use that default value. To fix this, I simply asked it to enter the default value if the user pressed the right arrow on the keyboard. On the homepage, AI also made some mistakes, adding labels that didn't match my intentions to the list of computers for a team.

The third and final phase of the project was adding functionality. In this phase, what AI accelerated for me was most of the manual typescript editing. It also greatly accelerated the process of creating and populating the Convex database to support the project. There were a few things I didn't delegate. First of all was security issues. The most critical secure piece of data that this application handles is the user's Anthropic API key. For this, I worked with AI to specify that the API key must never be echoed and must be stored in an encrypted fashion in the database. This comes after, during the frontend development, the AI created a password field that echoed the user's password in plain text. Another item I didn't delegate was how to handle the WPILib introduction of Commands V3. For this, I specified where the product could find the Commands version, what interfaces needed to change based on the command framework in use and how code generated by the product would differ. In this phase, one item the AI got wrong was around the forgotten password workflow. This was mostly a case of missing context, where the AI recommended a fairly expensive, professional grade tool to send confirmation emails, until I corrected it and settled on emails coming from my personal Gmail account for the size of this product's potential audience. Interestingly, during the implementation of the Code Wizard feature, another thing that the AI got wrong was creating a separate scheme for handling cases where a user might select from a dropdown or type something in. This case was already handled well in the Create Subsystem/Class pages. However, the AI did not initially use this component and instead used a dropdown and a separate text field in a way that would be confusing to users.

In general, the AI accelerated a large percentage of the manual work involved in the project. What I refused to delegate were the important, user facing decisions, that could either make the product easy to use or add friction. Throughout the process, AI got a lot write, but there were still a number of things for me to catch or improve, to create a production ready product.