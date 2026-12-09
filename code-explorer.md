# Code Explorer: page plan

Where a team member browses their Robot Code Project, reads and edits a File, and uses the two AI features. It covers Workflows 5 (Switch Computer), 7 (Browse and open a File), 11 (AI Line assistant), 12 (Ask AI), 14 (Edit and save a File) and 15 (See the Team's AI budget), and is the starting point for the three Create pages.

Status: **built with Convex** on the Framer branch `convex-integration` (not merged into main yet). It reads and writes the real project folder on disk, the AI answers come from Convex actions, and the AI budget is live. The section **"Built with Convex"** at the end summarizes how.

**Code files in Framer:** `FileTree.tsx`, `CodeView.tsx` and `AskAIPanel.tsx` (components), plus `explorerStore.tsx` (shared store), `robotProject.tsx` (the project folder on disk), `aiContext.tsx` (which Files go with an AI request), `aiBudget.tsx` (the Team AI budget meter, live from Convex), `workspace.tsx` (the selected Computer), `convexClient.tsx` (Convex and sign-in), `formworkTheme.tsx` (colors, fonts, icons), `formworkUI.tsx` (code versions of Message, Button, Spinner…) and `sampleProject.tsx` (sample Files, shown only on the Framer canvas).

---

## Layout

```
┌──────────────────────────────────────────────────────────────────────────┐
│ Top Bar (Workspace): FormWork · Team · Computer · code path              │
│                      Switch Computer · Log out                           │
├───────────────┬──────────────────────────────────────┬───────────────────┤
│ File Tree     │ Code View                            │ Ask AI Panel      │
│               │  Intake.java                         │                   │
│ ▾ src         │   12  private final TalonFX roller…  │  Question         │
│   ▾ subsys…   │   13  ┌ AI Suggestion ───────────┐   │  Answer           │
│     Intake    │       │ code · Accept Edit Reject│   │   Location Link   │
│     Elevator  │       └──────────────────────────┘   │                   │
│   ▸ commands  │                                      │  [ Ask about … ]  │
│               │                                      │                   │
│ New: Subsystem · Command · Class                     │                   │
└───────────────┴──────────────────────────────────────┴───────────────────┘
```

- **Left column (File Tree):** about 280px wide. Below the tree are three Buttons that open the Create pages in a new tab: **New Subsystem**, **New Command**, **New Class**.
- **Middle (Code View):** fills the remaining width.
- **Right column (Ask AI Panel):** about 360px wide. It can be collapsed so the Code View gets the space.
- **Page height:** the page fills the window. Each column scrolls on its own; the page itself doesn't scroll.

---

## Components

| Component | Kind | Status | Notes |
|---|---|---|---|
| Top Bar: **Workspace** variant | Framer component | To do | Adds the Computer name, the code path, and **Switch Computer** to the existing Top Bar |
| **File Tree** | Code component (react-arborist) | To do | Read-only; see "File Tree" below |
| **Code View** | Code component (CodeMirror 6) | To do | Java highlighting, live syntax errors, dark theme; see "Code View" below |
| **AI Suggestion** | Shown inside the Code View | To do | Drawn by CodeMirror under the chosen line; see "AI Suggestion inside the editor" |
| **Ask AI Panel** | Code component | To do | Includes Chat Message and Location Link |
| Button | Framer component | Built | New Subsystem / Command / Class, Switch Computer, Log out |
| Empty State | Framer component | Built | "No file open", "Ask a question about your robot code" |
| Message | Framer component | Built | "The project could not be found at this location" and similar |
| Code Block, Badge, Spinner | — | To do | Used inside the AI Suggestion and Ask AI answers |

The Code View, AI Suggestion and Ask AI Panel need to be code components because they read the shared store (below).

---

## File Tree (react-arborist)

### Settings

- **Read-only.** Turn off drag and drop with `disableDrag` and `disableDrop`, and inline renaming with `disableEdit`.
- **One selection at a time** (`disableMultiSelection`).
- **Opening a File:** `onActivate` fires on click, or on Enter from the keyboard. It writes the File to the shared store, which reads it from disk.
- **Lazy:** a folder's contents are read from disk the first time it's opened. `src` down to `subsystems` and `commands` open on load.
- **Kept from react-arborist:** keyboard navigation (arrow keys, Enter), expand and collapse, ARIA roles for screen readers, and the `searchTerm` filter for a later "find file" box.
- **Size:** react-arborist needs a fixed height and width so it stays fast. The component measures its own container and passes those sizes in.
- **Look:** a custom row renderer draws each row in FormWork's style:
  - Phosphor folder and file icons
  - Mono text style for names
  - Raised fill on hover; Accent Tint fill with Text Primary on the selected File
  - Long names cut off with "…", with the full name on hover

### Data shape

Each tree item carries what the other components need:

```ts
type TreeItem = {
  id: string            // path inside the project, e.g. "src/main/java/frc/robot/subsystems/Intake.java"
  name: string          // e.g. "Intake.java"
  path: string          // the folder it's in, e.g. "src/main/java/frc/robot/subsystems"
  kind: "folder" | "file"
  children?: TreeItem[] // folders only
  loaded?: boolean      // folders: whether their contents have been read from disk
}
```

### Where the data comes from

| Where | Source |
|---|---|
| **Live site** | The folder chosen with the Folder Picker, read directly from disk through the browser's file access (Workflow 7). **Nothing about Folders or Files is stored in Convex.** The disk is the only copy, so there's nothing to sync when files change in VS Code. Skipped: `build`, `bin`, `out`, `node_modules`, `simgui`, `ctre_sim` and hidden folders (`.gradle`, `.git`, `.idea`, `.vscode`, `.wpilib`…). |
| **Framer canvas** | The sample project in `sampleProject.tsx`, because the canvas has no folder on disk. It's for designing the layout only. |

### Out of scope: renaming, moving, deleting

The tree doesn't change anything on disk. react-arborist only updates the screen, so supporting these later would need FormWork's own code to:
1. **Change the files on disk.** Browser support for renaming and moving files is uneven, and folders have to be copied and then deleted.
2. ~~Update the Folders and Files records.~~ (No longer needed: nothing about Files is stored.)
3. **Update the Java code.** That means class names, `package` lines, and the `import`s in other files.
4. **Notice changes made in other editors.** Browsers have no dependable way to watch a folder yet.

If this is wanted, it should become a new workflow, "Rename or move a File". Until then, team members rename and move files in VS Code.

---

## Code View (CodeMirror 6)

The middle column is a CodeMirror 6 editor. CodeMirror is a widely used open-source code editor for the web. It's built from small packages, so we only load what we need.

### Packages

| Package | Gives us |
|---|---|
| `@codemirror/state`, `@codemirror/view` | The editor itself |
| `@codemirror/language` | Highlighting, code folding, bracket matching |
| `@codemirror/lang-java` | The Java language: its grammar, highlighting and indentation |
| `@codemirror/lint` | Error underlines, the gutter markers, and hover messages |
| `@codemirror/commands`, `@codemirror/search` | Undo and redo, standard keys, Ctrl/Cmd+F search |

### What the editor shows

- **Header bar:** the File's name and folder path above the editor, e.g. `subsystems / Intake.java`, plus the number of syntax errors.
- **Line numbers**, with the chosen line highlighted.
- **Java syntax highlighting** in FormWork's Syntax colors (below).
- **Code folding** for classes and methods, **bracket matching**, and **auto-indent**.
- **Search** in the File with Ctrl/Cmd+F.
- **Large Files stay fast.** CodeMirror only draws what's on screen.

### Live syntax errors

- **How errors are found:** the Java grammar keeps reading past mistakes and marks each spot it couldn't understand. A small checker of ours, written with `@codemirror/lint`, walks those marks and turns each one into an error.
- **When errors update:** the check runs automatically about half a second after typing stops, so it doesn't fight the person typing.
- **How errors look:**
  - a red wavy underline (Status/Error) under the problem
  - a red dot in the gutter beside the line
  - a hover message in a dark popup, e.g. "Syntax error: missing `;`"
  - the error count in the header; clicking it jumps to the first error
- **Messages:** the grammar only says *where* it got lost. We'd write friendly messages for the common cases: a missing `;`, an unclosed `{` `(` or `"`, an extra `}`, or a stray character.

**What this can't catch.** Grammar checking finds mistakes in how the code is *written*. It can't tell whether the code *makes sense*. These need the Java compiler, which runs when the team builds the robot code (WPILib's Gradle build), or a Java language server:
- a misspelled class or method name, e.g. `TalonFx` instead of `TalonFX`
- a missing `import`
- passing the wrong type, e.g. a `String` where a number is expected
- calling a method that doesn't exist

That deeper checking is out of scope for the prototype. Pasting the build's error output into Ask AI is one way to help with it.

### Dark theme

A FormWork theme built with CodeMirror's `EditorView.theme(…, { dark: true })` and `HighlightStyle`, using the project's color styles as CSS variables with the hex values as backups (the same approach as Text Field and Folder Picker).

**Editor colors**

| Part | Color style |
|---|---|
| Editor background | Neutral/Surface `#12151C` |
| Gutter (line numbers) background | Neutral/Surface, with a Border/Default line on its right |
| Line numbers | Text/Muted `#6B7280`; the current line number in Text/Secondary |
| Code text | Text/Primary `#E6E8EE` |
| Current line | Neutral/Raised `#1A1E27` |
| Selected text | Accent/Tint `#172340` |
| Cursor | Accent/Link `#7AA2FF` |
| Matching brackets | Border/Strong outline |
| Search matches | Accent/Tint, with an Accent/Link outline on the current match |
| Error underline and gutter dot | Status/Error `#F87171` |
| Hover popups | Neutral/Raised background, Border/Strong edge, Text/Primary text |
| Font | JetBrains Mono, 13px, line height 1.6 |

**Java highlighting**

| Code | Example | Color style |
|---|---|---|
| Keywords | `public`, `class`, `new`, `return` | Syntax/Keyword `#C792EA` |
| Types and classes | `TalonFX`, `Rotation2d`, `int` | Syntax/Type `#2AC3DE` |
| Method calls and definitions | `getConfigurator()`, `periodic()` | Syntax/Method `#7AA2FF` |
| Strings and characters | `"canivore"` | Syntax/String `#9ECE6A` |
| Numbers | `12`, `0.12` | Syntax/Number `#FF9E64` |
| Comments | `// Intake roller` | Syntax/Comment `#5C6370`, italic |
| Annotations | `@Override` | Syntax/Keyword |
| Variables, fields, punctuation | `rollerMotor`, `;` | Text/Primary |

### AI Suggestion inside the editor

- **Where it's drawn:** CodeMirror can draw a block between lines without changing the File's text. The AI Suggestion (Workflow 11) is drawn that way, directly under the chosen line.
- **What it contains:** the suggested code, highlighted the same way as the editor, plus **Accept**, **Edit** and **Reject**.
- **Accept** applies the change through the editor, so a single Ctrl/Cmd+Z undoes it.
- **Ask AI** Location Links (Workflow 12) scroll the editor to the line and highlight it for a moment.

### Code Wizard inside the editor (built, commands-v3-plan.md §4)

- **What it is:** a second helper next to the AI Line assistant, for common code whose syntax is hard to get right: command factories, Triggers, button bindings, default commands, sequences, waits, an "is at target" check and a whole Command class. A short form fills in a fixed template, so it needs no API key and doesn't count against the AI budget.
- **Opening it:** the **Code Wizard** button in the header (Java Files only) or **Ctrl/Cmd+J**. It's drawn under the cursor line the same way as the AI Suggestion, and only one of the two is open at a time.
- **Recipes that fit:** it lists only the recipes that make sense at that line, from a small outline of the File (`javaOutline.tsx`): what kind of File it is (Subsystem / Mechanism, Command, RobotContainer…) and whether the line is in the class body, a constructor, a method or a command's coroutine. Drop-downs offer the File's own motors, sensors and boolean methods, and the project's Subsystems and their command factories (read from the subsystems folder).
- **Insert:** shows a preview, and **Also adds** for the imports and new fields it needs. **Insert** (or Ctrl/Cmd+Enter) makes one change through the editor, so a single Ctrl/Cmd+Z takes it back. **Edit** lets the team member change the code first. Empty fields don't block Insert: the code gets a `TODO` where each missing value would go (compiling placeholders such as `() -> false /* TODO: when it's done */`, or the whole line as a `// TODO:` comment when it can't work without the value), and empty names get a default that isn't already used in the class. Only values that would break the code, such as a Java keyword as a name or a non-number in a seconds field, stop Insert.
- **Hardware device** (existing-class-devices-plan.md): in a Subsystem / Mechanism, Create Subsystem's device form (device type, field name, settings, Follows another motor). Opened in the class body, the field goes at the line and its setup at the end of the constructor, before a last `setDefaultCommand(...)`; a class with no constructor gets one, and a one-line constructor is spread over several lines. With several constructors, **Set up in** picks one (never one that calls `this(...)`). Opened in a constructor or method, the setup goes at the line and the field after the class's last field; in a method no constructor calls, a warning says the setup won't run. In v3, a motor is also added to FormWork's `stop()`. Leaders are the class's motors of the same type that don't follow one themselves. A duplicate ID in the same class is a warning. The device always gets FormWork's field style and its own configuration object, beside however the class sets up its other devices.
- **Device method** (device-methods-plan.md): in a Subsystem / Mechanism, inside a method or a lambda in one (a command factory's `run(() -> …)`, a coroutine). Pick one of the class's devices, then a method: Drive (percent, voltage, position, velocity, Motion Magic, stop), Read, Reset or Other (solenoid, compressor, LED color), each with one sentence. Each argument is a dropdown of the method's own parameters of that type that you can also type a value into (Enter uses it), or a text box when there are none. A read goes into a variable or, in a method returning its type with no return yet, is returned. TalonFX calls reuse a control request field (`voltageRequest`…) or add one; an LED color adds an `AddressableLEDBuffer`. Motors that follow another are offered no Drive methods. Position or velocity control with no PID gains in the File gets a warning. The methods are in `deviceMethods.tsx`, which **Is at target** uses for its position reads too.
- **New fields:** recipes that add fields (a new controller, a Trigger, a device) put them after the class's last field, or at the top of the class body when it has none.
- **Code:** recipes in `codeRecipes.tsx`, the panel in `codeWizard.tsx` (a CodeMirror block widget that Code View fills with a React portal). Both use the shared templates in `commandTemplates.tsx`. `scripts/check-recipes.mjs` in this repo renders every recipe for v2 and v3 and checks the result (see `fixtures/README.md`).

### Commands v2 or v3

The header shows which command library FormWork writes for, e.g. **Commands v3 · 2027** (`CommandsStyleBadge` in `projectProfile.tsx`). It's detected from the project (`build.gradle`'s WPILib year, `vendordeps`, and the imports in its Java Files); the menu can set it for the Team's project instead (saved in Convex as `projects.commandsStyle`), and **Why?** lists the evidence. It decides the Code Wizard's code, the Create pages' code, and the style the AI tools are told to use. Mixed projects and projects older than 2027 get a warning.

### Editing and saving

**Decision: option A, editable with Save.** This is Workflow 14, "Edit and save a File". **Built:** Save (Ctrl/Cmd+S) writes the File to disk. Before writing, it checks whether the File changed on disk since it was opened (its last-modified time and text); if it did, a bar under the header asks: **Overwrite**, **Reload** (lose the changes here) or **Cancel**. The two options that were considered:

| Option | What it means |
|---|---|
| **A. Editable, with Save** (recommended) | Team members can type, and see syntax errors as they go. **Save** (Ctrl/Cmd+S) writes the File to disk and updates its Content. Needs a new workflow, "Edit and save a File", including what happens when the File changed on disk since it was opened. |
| **B. Read-only for now** | No typing. Syntax errors still show for Files that already have mistakes, and AI Suggestions are checked before they're accepted. Editing stays in VS Code. |

Live syntax errors matter most with option A, since that's when people make new mistakes.

### Loading CodeMirror in Framer

- **Load it as one bundle.** CodeMirror breaks if two copies of its core package end up on the page, which can happen when each package is loaded from a web address separately. So it should come in as one bundle, e.g. a single esm.sh address with all the packages and pinned versions.
- **Test it alongside react-arborist** (open question 1), on both the canvas and Preview.
- **On the canvas** the editor can show a still, read-only version of a sample File, so the layout can be designed without running it.

---

## Shared store: how the parts talk to each other

Framer interactions can't pass a value such as "this File" from one component to another. So the code components share a small store file, `explorerStore.ts`, of about 30 lines and with no outside library.

| Part | Writes | Reads |
|---|---|---|
| File Tree | the open File | the open File (to highlight it) |
| Code View | the chosen line, the edited text (option A), the syntax error count | the open File and its Content, the AI Suggestion to show, the line to jump to |
| AI Suggestion (inside the Code View) | the accepted change | the open File, the chosen line |
| Ask AI Panel | the File to open from a Location Link | the open File, and the list of all Files for search |

- **Changing trees later:** this isn't tied to react-arborist. Replacing the tree would change one line in it.
- **Built:** the open File's path is in the page address, e.g. `?file=src/main/java/frc/robot/subsystems/Intake.java`, so a refresh reopens it.

---

## States (built)

Messages use the code versions of the Message and Button components (`formworkUI.tsx`).

- **No File open:** Empty State in the Code View, "Open a file from the tree".
- **Opening the project / a File:** Spinner, "Opening the project…" / "Opening Intake.java…".
- **Project not found at the code path:** Error Message "The project could not be found at this location" with **Edit Code Path** (goes to Home) and **Switch Computer**.
- **Folder access not granted** (the browser asks again after it's been closed): Warning Message "Allow FormWork to open {folder}" with **Allow access** and **Choose folder**.
- **This browser hasn't opened the folder yet:** Info Message with **Choose folder** and **Switch Computer**.
- **Browser without folder access, or Framer's preview:** "Use Chrome or Edge…" / "Open the published site to choose a folder".
- **Empty project or no Java files:** the tree shows what's there, with an Info Message.
- **File can't be shown** (binary, over 2 MB, or deleted): Message in the Code View.
- **File changed on disk before Save:** the Overwrite / Reload / Cancel bar.
- **AI working, answered, failed, missing context, budget used up:** see Workflows 11, 12 and 15.

---

## Open questions

1. ~~**react-arborist and CodeMirror in Framer.**~~ **Tested 2026-11-11: both work.**
   - **In Framer:** temporary test components loaded both from esm.sh, passed type-checking, and rendered on the Framer canvas.
     - react-arborist showed the full tree.
     - CodeMirror showed Java highlighting and line numbers, with no "two copies of @codemirror/state" error.
     - The tests were deleted afterwards.
   - **In a real browser:** a standalone page using the same imports showed that:
     - clicking `Intake.java` in the tree fired `onActivate` with that File
     - the error checker flagged a missing `;`, and typing the `;` cleared it within a second (1 error to 0)
     - the read-only settings (`disableDrag`, `disableDrop`, `disableEdit`) were accepted
   - **Imports that worked:**
     - `https://esm.sh/react-arborist@3?external=react,react-dom`
     - `https://esm.sh/codemirror@6`
     - `https://esm.sh/@codemirror/lang-java@6`, `.../@codemirror/lint@6`, `.../@codemirror/language@6`
   - **Pin versions before building.** Pin exact versions instead of `@3` and `@6`, so an update can't quietly load two different copies of CodeMirror's core.
   - **Error position:** the grammar reports a missing `;` where it *noticed* the problem, which is the start of the next statement (line 6 in the test), not the line missing the `;` (line 4). The friendly-message checker should move "missing `;`" errors back to the end of the previous line.
   - **Not tested:** Framer's own Preview, since that needs a preview publish. It runs the same browser code as the standalone test.
2. ~~**Editing in the Code View.**~~ **Decided: option A.** The Code View is editable, with Save (Workflow 14).
3. **Ask AI Panel width.** *Built as:* fixed at 360px, with a collapse button that shrinks it to a 48px strip. Resizing can come later.
4. ~~**Prototype AI answers.**~~ *Built:* real answers from Convex actions (`ai.askAI`, `ai.lineAssist`); the sample answers are removed.
5. **Breakpoints.** *Built as:* desktop only (1200px). Three columns don’t fit a phone. The Code View switches to compact header buttons when it’s narrow.

---

## Team AI budget (built, live from Convex)

Both AI tools show how much of the Team's monthly AI budget has been used (Workflow 15).

- **Where:** in the Ask AI Panel, above the question box; in the AI Line assistant, at the bottom of the suggestion box.
- **Shows:** "Team AI budget" with a bar and "124 of 200 requests this month". The bar is AI purple, turns Status/Warning at 80% ("AI budget almost used up") and Status/Error at 100% ("AI budget used up").
- **Counting:** one request per Ask AI question or AI Line assistant request.
- **Code:** `aiBudget.tsx` watches `aiUsage.current` in Convex and exports `AIBudgetMeter` (React, for the Ask AI Panel) and `budgetMeterElement()` (plain DOM, for the AI Line assistant, which CodeMirror draws; it updates live too).
- **Enforced on the server:** the count and the limit live in Convex per Team per calendar month (UTC). Each request is checked and counted before the model is called and refused at the limit; a failed call gives it back. At 100% both AI tools turn off and say when the budget starts again. The limit is the Team's `monthlyAiLimit` (default 200).

---

## Built with Convex

| Part | How it works |
|---|---|
| Sign-in | Convex Auth username-password sign-in, one account per Team. Shared by every code component and tab through `convexClient.tsx`. |
| Teams, Computers, Projects | Convex tables, only visible to the signed-in Team |
| Project folder | The real folder on disk, through the browser's file access. The folder permission is remembered per Computer in the browser's IndexedDB (`folderAccess.tsx`). |
| Folders and Files | Read from disk only (`robotProject.tsx`). **Not stored in Convex.** |
| Save and Create | Written to disk. Save checks whether the File changed on disk since it was opened. Create checks the folder for the name, writes the File and tells an open Code Explorer tab (`BroadcastChannel`). |
| Ask AI, AI Line assistant | Convex actions call the AI model. Files are sent only with a request and never stored or logged. |
| Team AI budget | Counted and enforced in Convex, shown live |

**Browser support:** reading and writing the folder on disk needs the File System Access API, which works in Chrome and Edge on the published site. Other browsers, and Framer's editor preview, get a clear message instead of a broken page.
