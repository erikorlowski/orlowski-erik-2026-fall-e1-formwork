# Components

The components the prototype needs, built from your six pages (Home, Register Team, Code Explorer, Create Subsystem, Create Command, Create Base Java Class) and the 13 workflows.

The goal is to build a small set of shared pieces once and reuse them everywhere. Larger components are built out of smaller ones, so a change to a Button or an Input shows up on every page.

**Build in this order:** Primitives → Shared building blocks → Page-specific components. Each layer only uses components from the layers before it.

**Framer component vs. code component:** most of these are ordinary Framer components with variants. A few need typing, scrolling through long text, or reading files, which Framer's built-in components can't do; those are marked **Code component** and would be written in React.

**Status:** all six pages are built and connected to Convex on the Framer branch **`convex-integration`** (main still has the prototype): Teams, Computers and Projects in Convex; robot code read and written on disk only; AI through Convex actions with a Team AI budget; and the Hardware Device, Device Parameter and Common Class catalog in Convex tables, seeded from the Framer CMS. The canvas components keep their design; code overrides (`teamOverrides.tsx`) and code components supply the data and actions. See section 8 for how each page is wired.

---

## 1. Primitives

Small, generic pieces used on almost every page.

### Button — [x] Created in Framer
The one button used everywhere.
- **Variants:** Primary · Secondary · Destructive · Ghost (text only)
- **States:** Default · Hover · Disabled · Loading (spinner in place of the label)
- **Properties:** Label · Leading icon (optional) · Link or click action
- **Used for:** Log in, Register, Create, Accept / Edit / Reject, Remove, Switch Computer, Log out, Open, Add device, Add method, Add parameter
- **Workflows:** all
- **Built so far:**
  - Primary, Secondary, Destructive, Ghost and Disabled, with hover states on the first four
  - Controls: Label, Link, On Click, Icon, Show Icon
- **Not yet:** the Loading state, which needs the Spinner

### Icon Button
A square button with only an icon, for tight spaces.
- **Variants:** Default · Destructive
- **States:** Default · Hover · Disabled
- **Properties:** Icon · Accessible label
- **Used for:** removing a device, method or parameter row; copying code; closing a panel; the tooltip "?" trigger

### Text Input — [x] Created in Framer
A labelled text field with room for help or error text.
- **Variants:** Text · Password · Code (monospace, for paths, names and Java identifiers) · Multi-line (for questions)
- **States:** Default · Focused · Error · Disabled
- **Properties:** Label · Placeholder · Helper text · Error text · Required marker
- **Used for:** team name and password, Computer name, project path, Subsystem, Command and class names, device names, parameter values, method names, the Ask AI question, the AI Line assistant instruction
- **Workflows:** 1, 2, 3, 6, 8, 9, 10, 11, 12
- **Built so far:**
  - Default, Code (monospace) and Error
  - Controls: Label, Helper Text, Show Helper, Error Text
- **Also built:** **Text Field** (code component, `TextField.tsx`), the same field written in code.
  - Adds a Password type that hides what's typed, a Placeholder control, and an **On Submit** event that fires when Enter is pressed
  - A **Field** control (Team name, Password, Confirm password, Computer name) keeps the value in a shared store (`homeStore.tsx`), so buttons and overrides can read and clear it
  - Used for the log-in and Register Team fields, and Home's Computer name (which replaced the canvas Text Input there: code can't read a canvas Text Input's value)
- **Not yet:** Multi-line

### Folder Picker — [x] Created in Framer (code component, `FolderPicker.tsx`)
Replaces typing a path. A **Choose folder** button opens the computer's folder chooser and shows the chosen folder's name.
- **Controls:** Label, Button Label, Empty Text, On Choose
- **Used for:** the robot code folder when setting up a new Computer, and **Edit Code Path** on a List Row
- **Workflows:** 3, 6
- **Limit:** browsers only reveal the folder's name, never its full path on disk. The real product will need to keep the browser's access to the folder rather than store a path string.
- **Built:** the folder access (a `FileSystemDirectoryHandle`) is remembered in the browser's IndexedDB for each Computer (`folderAccess.tsx`). Convex only stores the folder's name for display.
- **Target** control (New computer, Change a computer's folder) hands the chosen folder to the Home page to save.
- The folder-upload fallback is removed (it couldn't be remembered or written to). Where the picker can't open (other browsers, Framer's preview), it says why.

### Type Picker — see section 4.4 for the current plan
A dropdown that lists options from the CMS and also accepts a typed-in value. **Code component** (Framer's built-in dropdown doesn't allow typing your own value).
- **Variants:** Hardware Device (lists Hardware Device Titles) · Java Type (lists Common Class Titles)
- **States:** Closed · Open · Error · Disabled
- **Properties:** Label · Options (from a CMS collection) · Allow custom value (on/off)
- **Shows:** each option's Tooltip when hovered
- **Used for:** a device's type, a method's return type, a parameter's type
- **Workflows:** 8, 10

### Checkbox — planned in code (formworkUI.tsx, section 4.5) for the Subsystem Picker
- **States:** Unchecked · Checked · Disabled
- **Properties:** Label
- **Used for:** choosing which Subsystems a Command uses
- **Workflow:** 9

### Tooltip — planned in code (formworkUI.tsx, section 4.5)
A small explanation shown on hover.
- **Variants:** Top · Bottom · Right (where it appears)
- **Properties:** Text (plain or formatted)
- **Data:** Hardware Device Tooltip, Device Parameter tooltip, Common Class Tooltip (Framer CMS)
- **Workflows:** 8, 10

### Badge
A small label.
- **Variants:** Neutral · Info · Warning · Success
- **Properties:** Text
- **Used for:** "Required", "Constructor" (a Device Parameter set in the constructor), "Live" / "Draft", and the File names in "Looked at: …" under AI answers
- **Workflows:** 8, 11, 12

### Message — [x] Created in Framer
An inline notice above or below a form or panel.
- **Variants:** Error · Warning · Info · Success
- **Properties:** Title · Body · Action button (optional, e.g. **Try again**, **Edit Code Path**)
- **Used for:**
  - "Incorrect team name or password"
  - "A file named Intake.java already exists"
  - "The project could not be found at this location"
  - "The assistant couldn't respond"
  - "Some context was missing"
  - "Team created"
- **Workflows:** all
- **Built so far:**
  - Error, Warning, Info and Success
  - Controls: Title, Body, Show Body
- **Not yet:** the optional action button

### Spinner
- **Variants:** Small (inside a Button) · Large (inside a panel)
- **Used for:** logging in, loading the project tree, waiting for the AI

---

## 2. Shared building blocks

Built from the primitives, and each used on more than one page.

### Top Bar — [x] Created in Framer (all four variants). Overrides `withTeamTopBar` (Home) and `withWorkspaceTopBar` (Code Explorer, Create Page layout) fill in the Team, Computer and folder from Convex and handle Log out; Code Explorer and the Create pages go to Home when no Team is signed in or no Computer is selected.
- **Built so far:**
  - Logged out and Logged in variants
  - Controls: Team Name, On Log Out
- **Not yet:** the Workspace and Create tab variants

The bar across the top of every page.
- **Variants:**
  - **Logged out:** product name only (Home, Register Team)
  - **Logged in:** product name, Team name, **Log out** (Home after login)
  - **Workspace:** product name, Team name, selected Computer, project Path, **Switch Computer**, **Log out** (Code Explorer)
  - **Create tab:** product name, page title, **Cancel** (the three Create pages, which close their tab)
- **Uses:** Button, Badge
- **Data:** Team Title; Computer Title; Project Path
- **Workflows:** 2, 4, 5, 7

### Card — [ ] Not a component yet
- **Current state:** on Home it's a consistently styled frame: Surface fill, Default border, 12px corners, 24px padding.
- **Why:** a component would need an open area that accepts any content. I couldn't set that up with the tools I'm using, so Card stays a page pattern for now.

A titled container that groups related fields and actions.
- **Variants:** Default · Highlighted (for the form currently in use)
- **Properties:** Title · Description (optional) · Body (slot) · Footer actions (slot)
- **Used for:** the login form, the Register Team form, the "Set up a new Computer" form, and each section on the Create pages (Name, Hardware Devices, Methods, Subsystems)
- **Workflows:** 1, 2, 3, 8, 9, 10

### List Row — [~] Partly created in Framer. Has **On Edit Folder** and **On Save Folder** events (from Edit Code Path and Save). On Home it's repeated once per Computer by the `ComputerList.tsx` code component, which takes the List Row, Empty State and Confirm Dialog through slots and fills in their controls.
- **Built so far:**
  - Default: selectable, with **Edit Code Path** and **Remove**
  - Editing: shows the path field with **Save** and **Cancel**
  - a hover state
  - Controls: Title, Subtitle, Link, Icon, On Remove
- **Not yet:** the With checkbox variant, for Create Command

One row in a list: a title, a subtitle, and actions on the right. One component covers every list in the app.
- **Variants:**
  - **Selectable:** the whole row is clickable (choosing a Computer)
  - **With actions:** buttons at the end (**Edit Code Path**, **Remove**)
  - **With checkbox:** a Checkbox in front (choosing Subsystems)
  - **Editing:** the subtitle becomes a Text Input (editing a Computer's path in place)
- **States:** Default · Hover · Selected · Disabled
- **Properties:** Title · Subtitle · Leading slot · Trailing slot
- **Data:**
  - Computers: Title, with Project Path as the subtitle (Home)
  - Files in the subsystems Folder: Title (Create Command)
- **Workflows:** 3, 4, 6, 9, 13

### Empty State — [x] Created in Framer
- **Built so far:** Controls: Icon, Title, Body
- **Not yet:** the optional action button

What a list or panel shows when there is nothing in it yet.
- **Properties:** Icon · Title · Body · Action button (optional)
- **Used for:**
  - "No computers set up yet"
  - "No subsystems found"
  - "No file open"
  - "Ask a question about your robot code"
- **Workflows:** 4, 7, 9, 12

### Confirm Dialog — [x] Created in Framer
- **Built so far:**
  - Destructive and Neutral variants
  - Controls: Title, Body, Confirm Label, Cancel Label, On Confirm, On Cancel

A pop-up that asks before doing something hard to undo.
- **Variants:** Default · Destructive
- **Properties:** Title · Body · Confirm label · Cancel label
- **Used for:**
  - "Remove Pit Laptop? The robot code on that computer will not be deleted."
  - "This file has changed since the suggestion was made. Apply it anyway?"
- **Workflows:** 11, 13

### Code Block
Read-only code in a monospace font, with a copy button.
- **Variants:** Snippet (a few lines) · With line numbers
- **Properties:** Code · File name (optional) · Highlighted line (optional)
- **Uses:** Icon Button (copy)
- **Used for:** code inside AI suggestions and Ask AI answers; constructor and configuration examples on Create Subsystem
- **Workflows:** 8, 11, 12

### Method Editor — see section 4.4 for the current plan (code component)
One method being defined: name, return type, and a list of parameters. Shared by both pages that define methods.
- **Variants:** Collapsed (shows the method signature, such as `Rotation2d getAngle()`) · Expanded (editable)
- **States:** Default · Error (missing name or return type, or two parameters with the same name)
- **Contains:**
  - Text Input (method name)
  - Type Picker (return type)
  - one **Typed Parameter Row** per parameter, plus an **Add parameter** Button
  - Icon Button (remove method)
- **Data:** Common Class (Framer CMS) for the type lists
- **Used on:** Create Subsystem, Create Base Java Class
- **Workflows:** 8, 10

### Typed Parameter Row — see section 4.4 for the current plan (code component)
One method parameter: a name and a type, side by side.
- **States:** Default · Error
- **Contains:** Text Input (name) · Type Picker (type) · Icon Button (remove)
- **Used inside:** Method Editor

### Create Form Footer — see section 4.3 for the current plan (code component)
The bottom of every Create page.
- **States:**
  - Ready
  - Disabled (something required is missing)
  - Creating (Button loading)
  - Error (shows a Message such as "A file named Intake.java already exists")
- **Contains:** Message · Button (**Create**) · Button (**Cancel**, Secondary)
- **Used on:** Create Subsystem, Create Command, Create Base Java Class
- **Workflows:** 8, 9, 10

---

## 3. Page-specific components

Used on one page, but still built from the shared pieces.

### Hardware Device Editor (Create Subsystem) — see section 4.4 for the current plan (code component)
One device being added to a Subsystem.
- **Variants:** Collapsed (shows "TalonFX · rollerMotor") · Expanded
- **States:** Default · Error (missing name or required parameter, or a duplicate name)
- **Contains:**
  - Type Picker (device type, with its Tooltip)
  - Text Input (device name)
  - one **Device Parameter Field** for each of that device's Device Parameters
  - for a motor (TalonFX, SparkMax, PWMSparkMax): **Follows another motor** (motor-followers-plan.md): a checkbox, then a **Leader** drop-down (motors of the same type on the form that don't follow one themselves) and **Spins opposite to the leader**. A follower's Inverted setting (and a TalonFX's Neutral Mode) is hidden, since the leader and Spins opposite decide it. The card title adds "follows leftMotor". A leader can have several followers. A TalonFX follower on a different CAN Bus than its leader gets a warning.
  - Icon Button (remove device)
- **Code:** the card (`HardwareDeviceEditor` in `CreateFormParts.tsx`) wraps **`DeviceFields`**, the form itself, which takes its actions, leader choices, errors and warnings as props. The Code Wizard's **Hardware device** recipe shows the same `DeviceFields` (existing-class-devices-plan.md), as **New method** shows `MethodFields`.
- **Data:** Hardware Device and Device Parameter (Framer CMS)
- **Workflow:** 8

### Device Parameter Field (Create Subsystem) — see section 4.4 for the current plan (code component)
One setting on a device: label, help, and value.
- **Variants:** Constructor (required, shows a "Constructor" Badge) · Configuration (optional)
- **States:** Default · Error
- **Contains:** Text Input (Code variant) · Tooltip · Badge
- **Data:** Device Parameter Title, tooltip, and Configured in Initial Constructor (Framer CMS)
- **Workflow:** 8

### File Tree (Code Explorer) — [x] Created (code component `FileTree.tsx`, react-arborist, read-only)
The project's Folders and Files down the side of Code Explorer. **Code component** (it has to nest to any depth and expand and collapse).
- **Contains:** one **File Tree Item** per Folder or File
- **States:** Loading · Loaded · Error (project not found) · Empty
- **Data:** Projects Root Folder → Folders → Files
- **Workflow:** 7

### File Tree Item (Code Explorer) — [x] Built into File Tree as its row renderer
One row in the File Tree.
- **Variants:** Folder (collapsed) · Folder (expanded) · File
- **States:** Default · Hover · Selected
- **Properties:** Name · Depth (indentation)
- **Data:** Folder Title or File Title

### Code View (Code Explorer) — [x] Created (code component `CodeView.tsx`, CodeMirror 6)
The open File's text, with line numbers, a cursor line, and room for an AI suggestion under any line. **Code component** (it needs editable text, line numbers and long-file scrolling).
- **States:** No file open (shows Empty State) · Loading · Loaded · Can't display (shows Message)
- **Contains:** an **AI Suggestion** inserted under the chosen line
- **Data:** File Title and Content
- **Workflows:** 7, 11

### Code Wizard (Code Explorer) — [x] Built into Code View (drawn under the chosen line; `codeWizard.tsx`)
Adds a line or block of common code from a short form instead of AI (code-explorer.md "Code Wizard inside the editor").
- **States:** Choosing a recipe (search, the recipes that fit this line, "recent" first) · No recipes fit (Message saying where to put the cursor) · Filling in (fields, live Preview, **Also adds**) · Editing the preview · Needs fixing (Message, field errors)
- **Contains:** Button · Text Input · drop-downs · a segmented choice · Checkbox · Code Block · Message · Commands style Badge
- **Opened by:** the **Code Wizard** header button or Ctrl/Cmd+J. Closes the AI Suggestion, and the AI Suggestion closes it.
- **Not saved anywhere** except the three recently used recipes (this browser's localStorage)

### Commands Style Badge (Code Explorer header, Create pages) — [x] Created (`CommandsStyleBadge` in `projectProfile.tsx`)
Shows **Commands v2** or **Commands v3** and the WPILib year; its menu chooses Auto / v2 / v3 for the Team's project and explains why.

### AI Suggestion (Code Explorer) — [x] Built into Code View (drawn under the chosen line)
The AI Line assistant's suggestion, shown under the line it applies to.
- **States:**
  - Working (Spinner, "Looking at Constants.java…")
  - Ready (Code Block, one-sentence explanation, "Also looked at" Badges, **Accept** / **Edit** / **Reject**)
  - Editing (the code becomes editable)
  - Missing context (Warning Message above the code)
  - Error (Message with **Try again**)
- **Contains:** Code Block · Badge · Button · Message · Spinner
- **Not saved anywhere;** it only exists on screen
- **Workflow:** 11

### Ask AI Panel (Code Explorer) — [x] Created (code component `AskAIPanel.tsx`)
The side panel for questions about the project.
- **States:** Empty (Empty State) · Has conversation · Working
- **Contains:** a list of **Chat Messages**, and a Text Input (Multi-line) with a **Send** Button
- **Not saved anywhere;** cleared when the page reloads
- **Workflow:** 12

### Chat Message (Code Explorer, inside Ask AI Panel) — [x] Built into Ask AI Panel
- **Variants:**
  - **Question:** the team member's text
  - **Answer:** text, Code Blocks, any number of **Location Links**, "Looked at" Badges
  - **Working:** Spinner, and which File or search is being looked at
  - **Error:** Message with **Try again**
- **Workflow:** 12

### Location Link (Code Explorer, inside an Answer) — [x] Built into Ask AI Panel
A pointer to a place in the code, from an Ask AI answer.
- **Shows:** File name and line, such as `RobotContainer.java · line 42 · configureBindings()`, a Code Block with the code to add, and two Buttons: **Open** and **Use AI Line assistant here**
- **States:** Default · Out of date (Warning Badge when the File has changed since the answer)
- **Workflows:** 11, 12

---

## 4. Create pages (Create Subsystem, Create Command, Create Base Java Class)

The three Create pages do the same job: name a new Java class, describe what goes in it, preview the code, and create the File. Only the middle of the form differs. So they're built from one shared set of pieces, and each page adds a small amount of its own.

Status: **all three Create pages built (prototype)** and merged into main: Create Subsystem, Create Command and Create Base Java Class. They share one layout, one Create Form and the same parts.

**Code files in Framer:**
- Components: `CreateForm.tsx`, `CreateFormParts.tsx`, `TypePicker.tsx`, `JavaPreview.tsx`, `formworkUI.tsx`
- Logic and data: `createStore.tsx`, `javaGenerator.tsx`, `javaCatalog.tsx`, `javaEditorSetup.tsx`, `projectBridge.tsx`
- Override: `closeTab.tsx` (for the Top Bar Cancel button)

### 4.1 Why these are code components

Three things learned while building Code Explorer shape these pages:
1. **The forms grow and shrink.** Team members add and remove Hardware Devices, methods and parameters. Framer's own components can't add or remove rows at runtime, so the forms are code components.
2. **Framer code can't read the CMS.** The Hardware Device, Device Parameter and Common Class lists are edited in the CMS and seeded into Convex (`scripts/build-catalog-seed.mjs`, `npm run seed:catalog` in the git repo); the Create pages load them from Convex (`catalog.tsx`).
3. **Code components can't contain Framer components.** So the form's buttons, badges and messages come from a small shared UI kit written in code (4.5), styled to match the Framer Button, Badge, Message and Text Field exactly.

### 4.2 How a Create page is laid out

```
┌──────────────────────────────────────────────────────────────────────┐
│ Top Bar (Create tab): FormWork · New Subsystem              Cancel   │
├───────────────────────────────────────┬──────────────────────────────┤
│ Class Name Field                      │ Java Preview                 │
│   Intake  →  …/subsystems/Intake.java │  package frc.robot.subsys…;  │
│                                       │  public class Intake …       │
│ Form Section: Hardware Devices  [+]   │    private final TalonFX …   │
│   Hardware Device Editor              │                              │
│ Form Section: Methods  [+]            │                              │
│   Method Editor                       │                              │
├───────────────────────────────────────┴──────────────────────────────┤
│ Create Form Footer:   ⚠ message            Cancel   Create Subsystem │
└──────────────────────────────────────────────────────────────────────┘
```

- **Left:** the form. It scrolls on its own.
- **Right:** a live preview of the Java File that will be created.
- **Bottom:** the footer, always visible.

### 4.3 Shared by all three Create pages

#### Create Page layout — Framer layout template — [x] Created ("Create Page"; has a Page Title setting)
The frame every Create page sits in.
- **Kind:** Framer layout template, so the three pages share one Top Bar and one page structure.
- **Contains:** Top Bar (Create tab variant) and the page's own content area.
- **Workflows:** 8, 9, 10

#### Top Bar — Create tab variant (Framer component, new variant of the existing Top Bar) — [x] Created
- **Shows:** FormWork, the page title (e.g. "New Subsystem"), the Computer and code path, and **Cancel**, which closes the tab.
- **Controls:** Page Title (new), plus the existing Computer Name and Code Path

#### Create Form — code component — [x] Created (`CreateForm.tsx`)
The page's main component. It holds the whole form's state and lays out the pieces below.
- **Variants (one control, "Kind"):**
  - **Subsystem:** Class Name Field, Hardware Devices section, Methods section
  - **Command:** Class Name Field, Subsystems section
  - **Base Class:** Class Name Field, Methods section
- **Shows:** the left form column, the Java Preview and the footer, per the layout above
- **Workflows:** 8, 9, 10

#### Class Name Field — code component (used inside Create Form) — [x] Created
The name of the new class, which is also the File name.
- **Shows:**
  - the name field
  - the File it will create, in the folder for the page's kind:
    - Subsystem: `src/main/java/frc/robot/subsystems/Intake.java`
    - Command: `src/main/java/frc/robot/commands/RunIntake.java`
    - Base Class: `src/main/java/frc/robot/FieldPositions.java`
  - the matching `package` line (`frc.robot.subsystems`, `frc.robot.commands` or `frc.robot`), which goes into the Java Preview
- **Checks as you type:**
  - must be a valid Java class name: no spaces, can't start with a number, not a Java keyword
  - a hint if it doesn't start with a capital letter (Java convention)
  - "A file named Intake.java already exists" if the project already has it
- **Built from:** Text Field (code), Message
- **Workflows:** 8, 9, 10

#### Form Section — code component (used inside Create Form) — [x] Created
A titled group in the form. This is the Card idea, in code.
- **Shows:** title, short description, how many items it has, and an **Add** button (e.g. **Add device**, **Add method**)
- **Empty state:** a short line such as "No methods yet. Methods are optional."
- **Used for:** Hardware Devices, Methods, Subsystems

#### Java Preview — code component (used inside Create Form) — [x] Created (`JavaPreview.tsx`)
A read-only view of the Java File that **Create** will write, updating as the form changes.
- **Strictly read-only.** The form is the only way to change the code. The preview is always rebuilt from the form, so there are never hand edits to merge when a form field changes. Editing happens in Code Explorer after the File is created.
  - **Blocking edits:** CodeMirror's `EditorState.readOnly.of(true)` and `EditorView.editable.of(false)`. No cursor, no typing, no paste, no undo history.
  - **Left out on purpose:** no Save, no Ctrl/Cmd+S, no AI Line assistant, no error underlines. The generated code is always valid.
  - **Still allowed:** selecting text with the mouse, and the **Copy** button
  - **Labelled:** the header says "Preview · read-only" so nobody tries to type in it
- **Shows:** the generated code in the Code View's dark theme and Java colors, with line numbers
- **Highlights:** the lines that just changed, briefly, so you can see what each field does
- **Copy** button
- **Built from:** the same editor setup as Code View (shared file, 4.5)
- **Workflows:** 8, 9, 10
- **Settles a "To decide" item:** the Create pages *do* show a preview.

#### Create Form Footer — code component (used inside Create Form) — [x] Created
The bottom bar with the main action. This replaces the earlier Framer-component plan, because it needs to know whether the form is valid.
- **States:**
  - **Ready:** **Create Subsystem** / **Create Command** / **Create Class**
  - **Something's missing:** the button stays clickable. Clicking it scrolls to and marks the first problem, instead of a silently disabled button.
  - **Creating:** Spinner in the button
  - **Error:** Message, e.g. "A file named Intake.java already exists"
  - **Created:** the tab closes, and the new File opens in Code Explorer (see "Talking to Code Explorer" in 4.5)
- **Contains:** Message, **Cancel** (Secondary), **Create** (Primary)
- **Keyboard:** Ctrl/Cmd+Enter creates
- **Workflows:** 8, 9, 10

### 4.4 Shared by two pages, or used by one

#### Method Editor — code component (Create Subsystem, Create Base Java Class) — [x] Created
One method being defined.
- **Variants:** Collapsed (shows the signature, e.g. `public Rotation2d getAngle()`) · Expanded
- **Fields:**
  - name, checked as a valid Java name, with no duplicate signatures in the same class
  - return type (Type Picker), including `void`
  - access: `public` / `private`
  - parameters (Typed Parameter Rows) and **Add parameter**
- **Remove:** Icon Button
- **Generates:** an empty method body, returning a sensible default where needed (e.g. `return null;` or `return 0;`)

#### Typed Parameter Row — code component (inside Method Editor) — [x] Created
- **Fields:** name (Text Field), type (Type Picker), remove (Icon Button)
- **Checks:** valid name, no duplicates within the method

#### Type Picker — code component (Method Editor, Typed Parameter Row, Hardware Device Editor) — [x] Created (`TypePicker.tsx`)
A searchable dropdown that also accepts a typed-in value.
- **Combobox:** the dropdown itself, exported from `TypePicker.tsx`. The Code Wizard uses it for every value that can be chosen from a list or typed (`combo` fields): a Wait or Coroutine method's **Until** condition, a Coroutine method's **Command**, **Is at target**'s **Position from**, and a Device method's arguments when the method has parameters of that type. Type to filter; Enter uses the highlighted option, or the typed text when nothing in the list matches.
- **Variants:**
  - **Java Type:** Java's built-in types (`int`, `double`, `boolean`, `String`, `void` for return types) plus the Common Class list
  - **Hardware Device:** the Hardware Device list; typed-in values aren't allowed
- **Shows:** each option's Tooltip on hover or keyboard focus, and the class's package in small text
- **Adds imports:** picking `Rotation2d` adds `import edu.wpi.first.math.geometry.Rotation2d;` to the preview

#### Hardware Device Editor — code component (Create Subsystem) — [x] Created
One device in the Subsystem.
- **Variants:** Collapsed (e.g. "TalonFX · rollerMotor") · Expanded
- **Fields:**
  - device type (Type Picker, Hardware Device variant), with its Tooltip
  - field name (e.g. `rollerMotor`), checked as a valid Java name, with no duplicates in the Subsystem
  - one **Device Parameter Field** per Device Parameter for that type
- **Remove:** Icon Button
- **Generates:**
  - the field declaration
  - the constructor call, from the device's Constructor Style
  - configuration lines in the Subsystem's constructor, from each Device Parameter's Configuration Style
  - the imports

#### Device Parameter Field — code component (inside Hardware Device Editor) — [x] Created. The CMS has no tooltip field for Device Parameters, so its tooltip shows the parameter’s Configuration Style ("In code: …").
- **Variants:**
  - **Constructor:** required, with a "Constructor" Badge
  - **Configuration:** optional; left empty, it's left out of the code
- **Shows:** the parameter's name, its Tooltip, and a Text Field (Code)
- **Checks:** required values filled in; numbers where a number is expected, e.g. Device ID

#### Subsystem Picker — code component (Create Command) — [x] Created (in `CreateFormParts.tsx`). Lists the real `.java` Files in the project's subsystems folder on disk, sorted by name. The Command can't share a name with a Subsystem it uses.
A checklist of the project's Subsystems. It replaces the earlier plan to use List Row's With checkbox variant, because it lives inside the Create Form code component.
- **Lists:** every `.java` File in the project's subsystems folder
- **Each row:** Checkbox, the Subsystem's name, and its file path
- **Empty state:** "No subsystems found. Create one first, or create a Command that doesn't use one."
- **Generates:**
  - a constructor parameter and field for each chosen Subsystem
  - `addRequirements(…)` with all of them
  - the imports
  - all four Command methods, always:
    - `initialize()` and `execute()`, empty
    - `end(boolean interrupted)`, empty
    - `isFinished()`, returning `false`, so the Command runs until it's interrupted

  There's no option to leave methods out.

### 4.5 Shared code files (not components)

| File | What it does |
|---|---|
| `formworkUI.tsx` | Code versions of the Framer primitives: Button, Icon Button, Badge, Checkbox, Tooltip, Message, Spinner. Built on `formworkTheme.tsx` so they match the Framer components exactly. Code View and Ask AI Panel can move to it too. |
| `createStore.tsx` | The form's state (name, devices, methods, chosen Subsystems) and its validation results. Shared by every piece of the Create Form. |
| `javaGenerator.tsx` | Turns the form state into the Java File, one function per page kind. They share the helpers for `package`, imports, fields, constructors and methods. |
| `catalog.tsx` | The Hardware Device, Device Parameter and Common Class lists, live from Convex (replaced `javaCatalog.tsx`). |
| `javaEditorSetup.tsx` | The CodeMirror theme, Java colors and settings, moved out of `CodeView.tsx` so Code View and Java Preview share them. Two setups: **editable**, for Code View (typing, Save, syntax errors, AI Line assistant), and **read-only**, for Java Preview (colors, line numbers and selection only). |
| `robotProject.tsx` | The project folder on disk: lazy tree, reading and writing Files, the duplicate-name check, the Create folders (`createFolders`). The robot folder is found when the project opens: the shallowest folder under `src/main/java` with `Robot.java` (or `Main.java`), e.g. `frc/robot` or `first/robot`; its `subsystems` (or, when there's only a `mechanisms` folder, `mechanisms`) and `commands` folders and its package follow from it. `frc/robot` is the fallback. The Code Wizard doesn't rely on these folders: it reads every Java File under `src/main/java` and finds Subsystems / Mechanisms and Command classes by what they extend or implement. |
| `sampleProject.tsx` | Sample Files shown only on the Framer canvas, where there's no folder on disk. |
| `projectBridge.tsx` | Tells an open Code Explorer tab about a File a Create page just wrote to disk (`BroadcastChannel`). |
| `aiBudget.tsx` | The Team AI budget meter shown in both AI tools (`AIBudgetMeter` and `budgetMeterElement()`), live from Convex. |
| `projectProfile.tsx` | The project's command library (v2 or v3) and WPILib year: detected from the files on disk, or the Team's choice from Convex. `useProfile`, `codeStyle()`, `aiStyle()` and the Commands Style Badge. |
| `javaImports.tsx` | Where each class comes from in each style (`org.wpilib.command2`, `org.wpilib.command3`, or `edu.wpi.first` before 2027), and adding missing imports to a File. Pure code. |
| `commandTemplates.tsx` | The command code shared by the Create pages and the Code Wizard: factory methods of four shapes, Triggers, v2 and v3 Command classes, the v3 `stop()` default command. Pure code. |
| `javaOutline.tsx` | A forgiving outline of a Java File (class, fields, methods, what kind of File, what's around a line) for the Code Wizard. Pure code. |
| `codeRecipes.tsx` | The Code Wizard's recipes. Pure code, checked by `scripts/check-recipes.mjs`. The **New method** recipe (in any class body) shows the Create pages' method form (`MethodFields` in `CreateFormParts.tsx`) instead of recipe fields, and keeps the method as JSON in its values. |
| `deviceCode.tsx` | One hardware device's Java, from its catalog entry: the field, and its setup for the constructor (configuration object, setters, following another motor), plus the device draft types. Pure code, shared by `javaGenerator.tsx` (Create Subsystem) and `codeRecipes.tsx` (the **Hardware device** recipe), and checked by `scripts/check-recipes.mjs` with every device in `seed/catalog.json`. |
| `deviceMethods.tsx` | What the **Device method** recipe can call on each device class (device-methods-plan.md): Drive / Read / Reset / Other entries with their hints, arguments, the Java for the call and any field it needs (TalonFX control requests, an LED buffer). Also each motor's stop statement for v3 `stop()`. Pure code; `scripts/check-recipes.mjs` writes every entry into a fixture. |
| `methodDraft.tsx` | One method as the Create pages and the Code Wizard edit it: the draft types, the Java it becomes (plain method, command factory, Trigger field) and its checks. Pure code, shared by `javaGenerator.tsx`, `createStore.tsx` and `codeRecipes.tsx`, and checked by `scripts/check-recipes.mjs`. |
| `codeWizard.tsx` | The Code Wizard panel and its CodeMirror widget. |

**Also (Convex and Home):** `convexClient.tsx` (one Convex client and sign-in for the page, function references, which deployment by hostname), `workspace.tsx` (the selected Computer, Team and Computers), `homeStore.tsx` (Home and Register Team state and actions), `folderAccess.tsx` (folder picker, IndexedDB, permission), `aiContext.tsx` (which Files go with an AI request), `ComputerList.tsx` (the computer list on Home) and `teamOverrides.tsx` (the overrides on Home, Register Team and the Top Bars).

**Talking to Code Explorer.** The Create pages open in a new tab, which doesn't share memory with the Code Explorer tab. The Create page writes the File to disk itself, using the folder access remembered in IndexedDB (shared by both tabs, since they're on the same site), then sends a message between tabs (the browser's `BroadcastChannel`). Code Explorer re-reads that folder, opens the File, and shows a short "Created Intake.java" message.

### 4.6 What's shared, at a glance

| Component | Subsystem | Command | Base Class |
|---|:-:|:-:|:-:|
| Create Page layout + Top Bar (Create tab) | ✓ | ✓ | ✓ |
| Create Form | ✓ | ✓ | ✓ |
| Class Name Field | ✓ | ✓ | ✓ |
| Form Section | ✓ | ✓ | ✓ |
| Java Preview | ✓ | ✓ | ✓ |
| Create Form Footer | ✓ | ✓ | ✓ |
| Method Editor, Typed Parameter Row | ✓ | | ✓ |
| Type Picker | ✓ | | ✓ |
| Hardware Device Editor, Device Parameter Field | ✓ | | |
| Subsystem Picker | | ✓ | |

Seven of the eleven pieces are on all three pages. Create Base Java Class has nothing of its own: it's Create Subsystem without the Hardware Devices section.

---

## 5. Which components each page uses

| Page | Components |
|---|---|
| **Home** (logged out) | Top Bar (Logged out) · Card · Text Input · Button · Message |
| **Home** (logged in) | Top Bar (Logged in) · Card · List Row (Selectable / With actions / Editing) · Empty State · Text Input · Button · Confirm Dialog · Message |
| **Register Team** (built) | Top Bar (Logged out) · Card (page pattern) · Text Field (Text, Password) · Message (Error, Success) · Button (Primary, Secondary) |
| **Code Explorer** (built) | Top Bar (Workspace) · File Tree · File Tree Item · Code View · AI Suggestion · Ask AI Panel · Chat Message · Location Link · Code Block · Badge · Confirm Dialog · Message · Empty State · Spinner |
| **Create Subsystem** (built) | Create Page layout · Top Bar (Create tab) · Create Form (Subsystem): Class Name Field · Form Section · Hardware Device Editor · Device Parameter Field · Method Editor · Typed Parameter Row · Type Picker · Java Preview · Create Form Footer |
| **Create Command** (built) | Create Page layout · Top Bar (Create tab) · Create Form (Command): Class Name Field · Form Section · Subsystem Picker · Java Preview · Create Form Footer |
| **Create Base Java Class** (built) | Create Page layout · Top Bar (Create tab) · Create Form (Base Class): Class Name Field · Form Section · Method Editor · Typed Parameter Row · Type Picker · Java Preview · Create Form Footer |

## 6. Where the sharing pays off

- **The three Create pages are one Create Form** with a different set of sections. Class Name Field, Form Section, Java Preview and Create Form Footer are shared by all three (section 4).
- **Method Editor** and **Typed Parameter Row** are built once and reused on both Create Subsystem and Create Base Java Class.
- **Create Form Footer** and the **Top Bar's Create tab variant** give all three Create pages the same Create / Cancel / error behavior.
- **Java Preview** reuses Code View's editor setup, so generated code looks exactly like it will in Code Explorer.
- **List Row** covers the Computer list and the in-place path editor. The Subsystem checklist is now the Subsystem Picker, inside the Create Form.
- **Type Picker** serves both the device-type list (from Hardware Device) and the Java-type lists (from Common Class).
- **Code Block**, **Badge** and **Message** are shared by the AI Suggestion and the Ask AI answers, so both AI features look and behave alike.

## 7. To decide

- ~~Whether to build File Tree and Code View for real~~ **Done:** both are built as code components.
- ~~Whether Create pages show a preview of the generated Java~~ **Planned:** yes, as Java Preview (section 4.3).
- ~~Where new Files go~~ **Decided:**
  - Subsystems go in `src/main/java/frc/robot/subsystems`
  - Commands go in `src/main/java/frc/robot/commands`
  - Base Java Classes go in the `robot` folder, `src/main/java/frc/robot`, with no folder choice
- ~~Command skeleton options~~ **Decided:** every Command gets all four methods, `initialize`, `execute`, `end` and `isFinished`. `isFinished` returns `false` by default.

## 8. How the pages are wired to Convex

| Page | Wiring |
|---|---|
| **Home** | `withSignedOutView` / `withSignedInView` show the right view by sign-in state. Log in: `withLogInTeamName`, `withLogInPassword`, `withLogInButton`, `withLogInError` (the Message). Computers: `ComputerList.tsx` (List Row, Empty State and Confirm Dialog in slots). New computer: Text Field (Field: Computer name, `withComputerName`), Folder Picker (Target: New computer) and `withAddComputerButton`. API Key Card: `withApiKeyMessage` (which key the Team's AI requests use), Text Field (Field: Anthropic API key, always a password field, `withApiKeyField`), `withSaveApiKeyButton`, `withRemoveApiKeyButton` (only when a key is saved). The key is never shown back. Without a saved key, Code Explorer hides the AI Line assistant button and keeps the Ask AI panel collapsed (`aiAccess` in `aiBudget.tsx`). Top Bar: `withTeamTopBar`. |
| **Register Team** | `withRegisterTeamName`, `withRegisterEmail`, `withRegisterPassword`, `withRegisterConfirmPassword`, `withRegisterButton`, `withRegisterError`; `withRegisterForm` / `withRegisterSuccess` swap the form for the Success card, whose Message and Button get `withRegisterSuccessMessage` / `withRegisterSuccessButton` (it says where the activation key went and links to Home). |
| **Reset Password** (`/reset-password`, linked from "Forgot password?" under Home's Log in button) | Three cards, one per step: Request Card (`withResetRequestStep`: `withResetTeamName`, `withResetError`, `withResetRequestButton`), Code Card (`withResetCodeStep`: `withResetCodeMessage`, Text Fields with Field Reset code / New password / Confirm password and `withResetCode`, `withResetNewPassword`, `withResetConfirmPassword`, `withResetError`, `withResetPasswordButton`, `withResendResetCodeButton`, `withChangeResetTeamButton`) and Done Card (`withResetDoneStep`: `withResetDoneMessage`, `withResetDoneButton`, linked to Home). The "Log in instead" row shows on the first step only. State and actions are `reset`, `requestResetCode`, `resetPassword` and `changeResetTeam` in `homeStore.tsx`. |
| **Home** (Activation View) | Shown instead of the Logged In View while the Team's account isn't activated (`withActivationView`; `withSignedInView` now also requires activation). Top Bar: `withActivationTopBar`. Activation Card: `withActivationMessage` (where the key went, or the last problem), Text Field (Field: Activation key, `withActivationKey`), `withActivateButton`. Key Help: `withResendKeyButton`, `withChangeEmailButton`. Change Email Row (`withChangeEmailRow`, only while open): Text Field (Field: Email, `withNewEmail`), `withSendToNewEmailButton`. |
| **Code Explorer** | File Tree, Code View and Ask AI Panel read the project from disk (`robotProject.tsx`) and the AI from Convex. Top Bar: `withWorkspaceTopBar`. |
| **Create pages** | Create Form reads the folder on disk and the catalog from Convex. The Create Page layout's Top Bar: `withWorkspaceTopBar`. |

On the Framer canvas, overrides don't run, so both of Home's views and Register Team's Success card are visible there; the live site shows one at a time.
