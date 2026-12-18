# Milestone 3 Submission

**Editor (do-not-merge branch):** https://framer.com/projects/Erik-O--GuU1pdc6ro4MBqMcaqCX-icbde?node=augiA20Il&branch=skdiobagu

**Published preview (do-not-merge branch):** https://curious-portion-713182--do-not-merge-skdiobagu.framer.app/

## A. Design system

### Typography

https://framer.com/projects/Erik-O--GuU1pdc6ro4MBqMcaqCX-icbde?node=pGpA8DmCV&branch=skdiobagu

Comments: FormWork uses only two typefaces. Inter is used for all interface text. JetBrains Mono is used for anything that is code or a file path, such as Java code, class names and code folder paths, so people can tell code from instructions at a glance. 

There are eight text styles, kept on a small scale (12–24px). The app is a dense working tool, not a marketing site, so the largest style is Heading/Page at 24px. Every other style sits between 12 and 16px so more code and form fields fit on screen. Weight sets the order of importance: 600 for headings, 500 for labels, buttons and strong body text, and 400 for reading text. Each style has a default color token. Body text uses Text/Secondary and captions use Text/Muted, so headings and labels stand out without being larger. Heading/Page and Heading/Section are set as h1 and h2, so the page structure works for screen readers.

### Colors

https://framer.com/projects/Erik-O--GuU1pdc6ro4MBqMcaqCX-icbde?node=Tsbcf7i8P&branch=skdiobagu

Comments: The app has one dark theme. Like most code editors, it uses a dark background so long coding sessions are easier on the eyes. The color scheme is also kept similar to other code editors to allow students to build familiarity with industry tools.

Colors are named by role, not by hue (Neutral, Border, Text, Accent, AI, Status, Syntax), so components refer to what a color is for. Surfaces step up in brightness from Canvas to Surface to Raised to show layering without shadows. 

Blue (Accent) marks main actions and links. AI features have their own purple family (AI/Fill, AI/Text, AI/Tint), so anything the AI produced or does is never confused with the team's own actions. Status colors cover success, warning, error and a separate stronger Destructive red for actions such as Remove. The Syntax colors are used for Java highlighting in the code editor and the Java preview. Each one is matched to a category of code (keyword, type, method, string, number, comment).

### Icons

https://framer.com/projects/Erik-O--GuU1pdc6ro4MBqMcaqCX-icbde?node=rXbqtbozY&branch=skdiobagu

Comments: The design components use Framer's standard icon set to help students understand certain actions at a glance. Specific icons that are used include:

- Laptop is a computer.
- Robot is the team.
- Folder is a code folder.
- The warning, info and check-circle icons match the four Message types.
Buttons can show an icon next to their label, such as Pencil for Edit or Trash for Remove, so actions can be recognized quickly.

### Materials

https://framer.com/projects/Erik-O--GuU1pdc6ro4MBqMcaqCX-icbde?node=Mum9zRifk&branch=skdiobagu

Comments: FormWork uses flat, solid surfaces. Depth comes from the three brightness steps (Canvas, Surface, Raised) and from 1px borders, not from blur or frosted glass. Shadows are kept for things that float above the page: the Confirm Dialog (largest shadow), the Type Picker dropdown and the Info tip. Before the Home page's Remove dialog opens, a dark backdrop (rgba(5, 6, 9, 0.7)) dims the page, so attention goes to the decision being asked. The backdrop also stops the page from scrolling, and clicking it closes the dialog.

### Motion

https://framer.com/projects/Erik-O--GuU1pdc6ro4MBqMcaqCX-icbde?node=i3eynEsQp&branch=skdiobagu

Comments: Motion is short and functional. Most components share one default spring (0.4s, small bounce) so the app feels consistent. Animations in the code components are very short:

- Button hover and the file-tree caret take 120ms, so they feel instant.
- The Spinner turns steadily while work is happening.
- In the Java Preview, lines that change after a form edit flash blue for 1.4s, so the person can see how their input changed the code.
- The editor's "Created" notice stays for 3.5s, then disappears.
- The flash is skipped while the page is first loading and when most of the file changes at once, so it only appears when it is useful.

### Spacing

https://framer.com/projects/Erik-O--GuU1pdc6ro4MBqMcaqCX-icbde?node=VO5Pekou4&branch=skdiobagu

Comments: Framer has no spacing tokens, so spacing follows a scale used in practice: mostly 4px steps from 4 to 24, plus 32px between large groups (with a few in-between values such as 2, 6 and 10px). Padding grows with the size of the element: chips 6px 12px, buttons 10px 16px, cards 24px. Page sections have generous outer space (96 or 64px at the top, 120px at the bottom) so forms don't feel cramped. Corner radii go from 4px (small parts) to 12px (cards). Larger, 22px corners are for the most rounded shapes.

For FormWork to function properly, it must be used on a computer with a WPIlib Java project. Because of this constraint, FormWork will not be used in a mobile or desktop environment, and the only layouts and spacing that must be developed is for desktop.

### Content

https://framer.com/projects/Erik-O--GuU1pdc6ro4MBqMcaqCX-icbde?node=S2stUcJgi&branch=skdiobagu

- Code View (code component): https://framer.com/m/CodeView-IBzADR.js@puiQCOaFCimtK7v1OcdP
- Empty State: https://framer.com/m/Empty-State-DHWATz.js@O6kixQwmDm4TiUEhL2Mq
- JavaPreview (code building block): https://framer.com/m/JavaPreview-mTQLhI8Gb6JS.js@JcBeweOgJhg6Diq8jSAK#JavaPreview

Comments: The code window is the main Java editor in Code Explorer. It is built on CodeMirror with Java syntax highlighting in the Syntax colors. 

Java Preview is always read-only. It is rebuilt from the Create form on every change, so there are never hand edits to lose, and its footer tells people they can edit the file in Code Explorer after it is created. This is done to simplify the Create form, by keeping to the principle that the application writes Java, but never reads it. It has a Copy button and a "Preview · read-only" badge.

When there are no computers yet on the home page, Empty State shows the Monitor icon and a short message instead of an empty list.

### Layout and organization

https://framer.com/projects/Erik-O--GuU1pdc6ro4MBqMcaqCX-icbde?node=tXAOeM6GE&branch=skdiobagu

- List Row: https://framer.com/m/List-Row-YLeuSz.js@0QCRyumLDL4udp1ONiMl
- File: https://framer.com/m/File-nA4SDu.js@EqjQg7Bw5ghYPocsDJ7a
- Folder: https://framer.com/m/Folder-88pAlg.js@zZEjnYX1qBUHCT9wQdbJ
- File Tree (code component): https://framer.com/m/FileTree-xix8YN.js@ED14Wgw9SfgIbQQeZTY4
- Create Form (code component): https://framer.com/m/CreateForm-slsoz1CmkkqY.js@aP6M8aShncpDq8BdT3ai
- FormSection (code building block): https://framer.com/m/CreateFormParts-W9EF7ILksDyY.js@w4JYaEDOA73gZRKsz654#FormSection

Comments:

- List Row shows one computer on Home, with a laptop icon and its code path. The row switches to an Editing state so the code path can be changed in place with the Folder Picker, instead of on a separate page.
- File Tree shows the robot project's folders and files the way an IDE does, so the structure is familiar to students who have used VS Code. It does not allow users to drag and drop, delete or rename files or folders, to avoid needing to synchronize these operations with the local computer’s file system.
- Create Form is one component with a “Kind” property (Subsystem, Command, Base Java Class), so the three Create pages share one layout and its behavior:
    - The form is on the left and a live Java Preview is on the right.
    - Fields are grouped into titled sections with FormSection.

### Menus and actions

https://framer.com/projects/Erik-O--GuU1pdc6ro4MBqMcaqCX-icbde?node=bSw_LtCdR&branch=skdiobagu

- Button: https://framer.com/m/Button-ApG4op.js@S4Er3i22qdFq8A3cj5X9
- Submit Button: https://framer.com/m/Submit-Button-VKskdw.js@yrjt1843GHqvivweG50r
- Button (code building block): https://framer.com/m/formworkUI-8opgO7rR9KEG.js@hLvD8SGntDaxRnoENOOH#Button
- IconButton (code building block): https://framer.com/m/formworkUI-8opgO7rR9KEG.js@hLvD8SGntDaxRnoENOOH#IconButton
- CreateFormFooter (code building block): https://framer.com/m/CreateFormParts-W9EF7ILksDyY.js@w4JYaEDOA73gZRKsz654#CreateFormFooter

Comments: Button has five variants that show how important or how risky an action is:

- Primary (blue fill) is for the one main action on a screen.
- Secondary and Ghost are for less important actions.
- Destructive (red) is for actions such as Remove that can't be undone.
- Disabled is for actions that aren't available yet.

Each variant has a hover state. Buttons can show an icon next to the label. CreateFormFooter keeps Cancel and Create in the same place on every Create page.

### Navigation and search

https://framer.com/projects/Erik-O--GuU1pdc6ro4MBqMcaqCX-icbde?node=c_Laxe_58&branch=skdiobagu

- Top Bar: https://framer.com/m/Top-Bar-yVMpVx.js@J04qNsO5xD9YtGSO63UT

Comments: Top Bar is the only navigation component. Its four variants follow the person through the app:

- Logged out shows only the FormWork name.
- Logged in shows the team.
- Workspace shows the team, the computer and the code path in Code Explorer, so people always know which robot code they are editing.
- Create tab shows the title of the page, such as New Subsystem.
The app has no search.

### Presentation

https://framer.com/projects/Erik-O--GuU1pdc6ro4MBqMcaqCX-icbde?node=Tq4zWp5_J&branch=skdiobagu

- Confirm Dialog: https://framer.com/m/Confirm-Dialog-tYkHp6.js@lOu8vfUquaG5RD1QJiV9
- Ask AI Panel (code component): https://framer.com/m/AskAIPanel-ltk66Y.js@qNmkaA97gS2cRyJMnuPH
- InfoTip (code building block): https://framer.com/m/formworkUI-8opgO7rR9KEG.js@hLvD8SGntDaxRnoENOOH#InfoTip

Comments: Confirm Dialog appears over a dimmed page before an action that is hard to undo. It has a Destructive variant (red confirm button) and a Neutral one. Ask AI Panel sits beside the editor in Code Explorer and can be collapsed so the code gets the full width. It uses the purple AI colors so AI help is visually separate from the team's own code. InfoTip explains a field in place in the Create forms, without sending the person to separate help pages.

### Selection and input

https://framer.com/projects/Erik-O--GuU1pdc6ro4MBqMcaqCX-icbde?node=V9E_04Txm&branch=skdiobagu

- Text Input: https://framer.com/m/Text-Input-69tGhB.js@OoSQgSWc6bxQO05cVyE2
- Text Field (code component): https://framer.com/m/TextField-fWBGG4.js@np5MrabvizRZueEPiI8t
- Folder Picker (code component): https://framer.com/m/FolderPicker-tpulsW.js@4UntG5T9fUZhIDWWFQ6W
- TypePicker (code building block): https://framer.com/m/TypePicker-q75K7VXEfXl6.js@U7cpw1t2SFhjeboIrKle#TypePicker
- Field (code building block): https://framer.com/m/formworkUI-8opgO7rR9KEG.js@hLvD8SGntDaxRnoENOOH#Field
- Checkbox (code building block): https://framer.com/m/formworkUI-8opgO7rR9KEG.js@hLvD8SGntDaxRnoENOOH#Checkbox
- PlaceholderHint (code building block): https://framer.com/m/formworkUI-8opgO7rR9KEG.js@hLvD8SGntDaxRnoENOOH#PlaceholderHint
- ClassNameField (code building block): https://framer.com/m/CreateFormParts-W9EF7ILksDyY.js@w4JYaEDOA73gZRKsz654#ClassNameField
- HardwareDeviceEditor (code building block): https://framer.com/m/CreateFormParts-W9EF7ILksDyY.js@w4JYaEDOA73gZRKsz654#HardwareDeviceEditor
- DeviceParameterField (code building block): https://framer.com/m/CreateFormParts-W9EF7ILksDyY.js@w4JYaEDOA73gZRKsz654#DeviceParameterField
- MethodEditor (code building block): https://framer.com/m/CreateFormParts-W9EF7ILksDyY.js@w4JYaEDOA73gZRKsz654#MethodEditor
- TypedParameterRow (code building block): https://framer.com/m/CreateFormParts-W9EF7ILksDyY.js@w4JYaEDOA73gZRKsz654#TypedParameterRow
- SubsystemPicker (code building block): https://framer.com/m/CreateFormParts-W9EF7ILksDyY.js@w4JYaEDOA73gZRKsz654#SubsystemPicker

Comments: FormWork has two kinds of text box.

- **Text Input** is a design component with three variants. Default is for normal text. Code uses the monospace font, for file paths and class names. Error has a red border to show a problem.
- **Text Field** is built in code so it can hide what's typed. Its Password type hides each character, so passwords are never shown on screen. On Home, pressing Enter in the password field logs the team in.

**Folder Picker** opens a folder chooser, so people pick their robot code folder instead of typing the path by hand.

The Create form has its own inputs, made for writing FRC robot code:

- **TypePicker** is a searchable list of Java and WPILib types, so students don't have to remember exact class names.
- **HardwareDeviceEditor** adds motors and sensors to a subsystem.
    - **DeviceParameterField** sets each device's constructor values, such as its CAN ID.
- **ClassNameField** checks that the name typed is a valid Java class name.
- **SubsystemPicker** chooses which subsystems a command requires.
- **PlaceholderHint** shows a suggested value in gray. Pressing the right-arrow key fills it in.

### Status

https://framer.com/projects/Erik-O--GuU1pdc6ro4MBqMcaqCX-icbde?node=xzUCDv9oQ&branch=skdiobagu

- Message: https://framer.com/m/Message-2PQGTo.js@x24KNIxGF6HpGZ1vJnpL
- Message (code building block): https://framer.com/m/formworkUI-8opgO7rR9KEG.js@hLvD8SGntDaxRnoENOOH#Message
- Spinner (code building block): https://framer.com/m/formworkUI-8opgO7rR9KEG.js@hLvD8SGntDaxRnoENOOH#Spinner
- Badge (code building block): https://framer.com/m/formworkUI-8opgO7rR9KEG.js@hLvD8SGntDaxRnoENOOH#Badge

Comments: Message has four types: Error, Warning, Info and Success. Each type pairs a Status color with its own icon, so the meaning doesn't rely on color alone. Messages appear inline, next to what they are about, for example a wrong password on Home or a problem in the Register Team form, not as pop-ups. Spinner shows that work is in progress. Badge marks the state of something, such as "Preview · read-only".

## B. Pages

### Layout template

Used by the Create Subsystem, Create Command and Create Base Class pages. It has a header and no footer.

- Header: Top Bar: https://framer.com/m/Top-Bar-yVMpVx.js@J04qNsO5xD9YtGSO63UT

Comments: The three Create pages share one layout template, so they always have the same header. The template has one setting, the page title (for example "New Subsystem"), which the Top Bar shows in its Create tab variant. There is no footer, so the form and Java Preview can use the full height of the screen. Home, Register Team and Code Explorer don't use the template, because each needs a different Top Bar state.

### Home

https://curious-portion-713182--do-not-merge-skdiobagu.framer.app/

- Top Bar: https://framer.com/m/Top-Bar-yVMpVx.js@J04qNsO5xD9YtGSO63UT
- Button: https://framer.com/m/Button-ApG4op.js@S4Er3i22qdFq8A3cj5X9
- Text Input: https://framer.com/m/Text-Input-69tGhB.js@OoSQgSWc6bxQO05cVyE2
- Message: https://framer.com/m/Message-2PQGTo.js@x24KNIxGF6HpGZ1vJnpL
- List Row: https://framer.com/m/List-Row-YLeuSz.js@0QCRyumLDL4udp1ONiMl
- Empty State: https://framer.com/m/Empty-State-DHWATz.js@O6kixQwmDm4TiUEhL2Mq
- Confirm Dialog: https://framer.com/m/Confirm-Dialog-tYkHp6.js@lOu8vfUquaG5RD1QJiV9
- Text Field (code component): https://framer.com/m/TextField-fWBGG4.js@np5MrabvizRZueEPiI8t
- Folder Picker (code component): https://framer.com/m/FolderPicker-tpulsW.js@4UntG5T9fUZhIDWWFQ6W

The login password field and the code-folder chooser are drawn by code components (Text Field, Folder Picker).

Comments: Home is where people log in and choose a computer. A team logs in with a hidden password and can press Enter to submit. Login problems show as an inline Message. After login, the team's computers are listed as List Rows, each with its code path. A path can be edited in place with the Folder Picker. If there are no computers yet, Empty State explains what to do. Removing a computer asks for confirmation first in a Confirm Dialog over a dimmed backdrop.

Since the first submission, Home shows one of three views, depending on the account:

- **Log in** when nobody is signed in.
- **Activate your team** when the team has registered but hasn't entered the key emailed to it yet. It has the key field, "Send a new key" and "Change email", for a typo in the address. I kept activation on Home instead of a separate page so a team that closes the tab lands back on the same step.
- **Choose a computer** once the team is activated. It now has two more sections:
  - **Set up a new computer**, which names the computer and picks its folder.
  - **Your team's Anthropic API key**, where the team saves its own key. The text says that Ask AI and the AI Line assistant stay off until a key is saved, and that requests count toward the monthly AI limit, so the cost is clear before anyone turns AI on. The key is never shown again after it is saved: the section only says whether one is set.

### Register Team

https://curious-portion-713182--do-not-merge-skdiobagu.framer.app/register-team

- Top Bar: https://framer.com/m/Top-Bar-yVMpVx.js@J04qNsO5xD9YtGSO63UT
- Button: https://framer.com/m/Button-ApG4op.js@S4Er3i22qdFq8A3cj5X9
- Message: https://framer.com/m/Message-2PQGTo.js@x24KNIxGF6HpGZ1vJnpL
- Text Field (code component): https://framer.com/m/TextField-fWBGG4.js@np5MrabvizRZueEPiI8t

The form fields are drawn by the Text Field code component.

Comments: Register Team is a short, single-column form for creating a team account. It uses the same Text Field, Button and Message components as Home, so it feels like part of the same flow. The form asks for the team name, an email address, the password and the password again. Passwords are hidden as they are typed, and only a hash of the password is stored (by Convex Auth), never the password itself. Errors appear inline above the button, and each server error has its own message, for example when the email address is already used by another team.

After registering, the form is replaced by a "Team created" message that names the address the activation key went to, and an "Enter activation key" button that goes to Home. The email address was added so a team that forgets its shared password can reset it. Because the address must be confirmed with the emailed key, nobody can register a team with someone else's address.

### Code Explorer

https://curious-portion-713182--do-not-merge-skdiobagu.framer.app/code-explorer

- Top Bar: https://framer.com/m/Top-Bar-yVMpVx.js@J04qNsO5xD9YtGSO63UT
- Button: https://framer.com/m/Button-ApG4op.js@S4Er3i22qdFq8A3cj5X9
- File Tree (code component): https://framer.com/m/FileTree-xix8YN.js@ED14Wgw9SfgIbQQeZTY4
- Code View (code component): https://framer.com/m/CodeView-IBzADR.js@puiQCOaFCimtK7v1OcdP
- Ask AI Panel (code component): https://framer.com/m/AskAIPanel-ltk66Y.js@qNmkaA97gS2cRyJMnuPH

The file tree, Java editor and Ask AI panel are drawn by code components.

Comments: Code Explorer has a three-column layout that matches the IDEs students already know:

- the file tree on the left
- the Java editor with tabs in the middle
- the Ask AI panel on the right, which can be collapsed
The Top Bar's Workspace variant always shows the team, computer and code path. Buttons start the Create pages, so new subsystems, commands and base classes are made from forms, not typed by hand. After a file is created, the editor briefly shows a "Created" notice.

Since the first submission, Code Explorer has a few more features:

- **Command library badge.** Above the editor, a badge shows which WPILib command library (Commands v2 or v3) the project uses. FormWork works this out from the project's imports, and the team can override it. FormWork writes code for both libraries. Detecting the library means students don't have to know which one they're using; the override covers new projects with no commands yet. In a v3 project the buttons say "New Mechanism" instead of "New Subsystem", matching v3's own names.
- **Code Wizard** (wand button, or Ctrl+J). It inserts a line or a block of code at the cursor from a short form, with a preview before Insert. It uses fixed templates and no AI, so it works without an API key and costs nothing from the AI budget. That covers common code students would otherwise ask AI for.
- **AI tools only with a key.** Ask AI and the AI Line assistant are hidden until the team has saved its Anthropic API key on Home.

### Create Subsystem

https://curious-portion-713182--do-not-merge-skdiobagu.framer.app/create-subsystem

- Top Bar (from the layout template): https://framer.com/m/Top-Bar-yVMpVx.js@J04qNsO5xD9YtGSO63UT
- Create Form (code component): https://framer.com/m/CreateForm-slsoz1CmkkqY.js@aP6M8aShncpDq8BdT3ai

The whole form and the Java preview are drawn by the Create Form code component.

Comments: The person names the subsystem, adds hardware devices (motors and sensors with their constructor values) and methods, and watches the Java file update live in the read-only preview. The generated class includes a "declare devices here" comment, so students know where hardware goes if they edit the file later.

### Create Command

https://curious-portion-713182--do-not-merge-skdiobagu.framer.app/create-command

- Top Bar (from the layout template): https://framer.com/m/Top-Bar-yVMpVx.js@J04qNsO5xD9YtGSO63UT
- Create Form (code component): https://framer.com/m/CreateForm-slsoz1CmkkqY.js@aP6M8aShncpDq8BdT3ai

The whole form and the Java preview are drawn by the Create Form code component.

Comments: The person names the command and chooses the subsystems it requires with the Subsystem Picker. The generated command always includes all four command methods (initialize, execute, end, isFinished), with isFinished returning false by default. This teaches the full command lifecycle even when some methods stay empty.

### Create Base Class

https://curious-portion-713182--do-not-merge-skdiobagu.framer.app/create-base-class

- Top Bar (from the layout template): https://framer.com/m/Top-Bar-yVMpVx.js@J04qNsO5xD9YtGSO63UT
- Create Form (code component): https://framer.com/m/CreateForm-slsoz1CmkkqY.js@aP6M8aShncpDq8BdT3ai

The whole form and the Java preview are drawn by the Create Form code component.

Comments: This page creates a plain Java class that isn't a subsystem or a command, for example a helper or constants class. Base classes are saved in the /robot folder. It uses the same form, preview and footer as the other Create pages, so all three feel the same.

Note for all three Create pages: they now follow the project's command library. In a Commands v3 project, Create Subsystem is titled "New Mechanism" and the generated code uses Commands v3. Create Subsystem and Create Command show the same command library badge as Code Explorer, so students can see which library the code is written for before they press Create.

### Reset Password

https://framer.com/projects/Erik-O--GuU1pdc6ro4MBqMcaqCX-icbde?node=DQzxi9TSo (path: /reset-password)

- Top Bar: https://framer.com/m/Top-Bar-yVMpVx.js@J04qNsO5xD9YtGSO63UT
- Button: https://framer.com/m/Button-ApG4op.js@S4Er3i22qdFq8A3cj5X9
- Message: https://framer.com/m/Message-2PQGTo.js@x24KNIxGF6HpGZ1vJnpL
- Text Field (code component): https://framer.com/m/TextField-fWBGG4.js@np5MrabvizRZueEPiI8t

Comments: Reset Password is new since the first submission. It is for a team that forgot its shared password. It has three steps on one page, in the same single-column style as Register Team:

1. Enter the team name. FormWork emails a code to the address the team registered with. A student reaches this step from the Forgot Password button on Home's log-in form.
2. Enter the code and a new password twice.
3. See "Password changed", with a button to log in.

The second step's message says "If [team] is registered, we emailed a code to its address". It never says whether the team exists, and the server answers the same either way, so the page can't be used to find out which team names are registered. Setting a new password logs the team out on every computer. Both the email and the "Password changed" message say so, so nobody is surprised by being logged out. "Send a new code" and "Different team name" let a student recover from a lost email or a typo without starting over.

## C. Structure and legibility

### Pages

- Home: /
- Register Team: /register-team
- Code Explorer: /code-explorer
- Create Subsystem: /create-subsystem
- Create Command: /create-command
- Create Base Class: /create-base-class
- Reset Password: /reset-password

Comments: The site is flat. Every page is one level below the root, with short paths written in lowercase with hyphens. The flow is Home (log in and choose a computer), then Code Explorer (read and edit code), then one of the three Create pages to add a file, which leads back to Code Explorer. Register Team is a one-time step for new teams, followed by activation on Home. Reset Password is reached from the Forgot Password button on Home's log-in form, and leads back to it. The CMS collections (Hardware Devices, Device Parameters, Common Classes) feed the Create forms and the Code Wizard, not pages of their own, so there are no detail pages.

### Provenance

- Ask AI Panel: https://framer.com/m/AskAIPanel-ltk66Y.js@qNmkaA97gS2cRyJMnuPH
- JavaPreview: https://framer.com/m/JavaPreview-mTQLhI8Gb6JS.js@JcBeweOgJhg6Diq8jSAK#JavaPreview
- Badge: https://framer.com/m/formworkUI-8opgO7rR9KEG.js@hLvD8SGntDaxRnoENOOH#Badge

Comments: Where content comes from is marked visually. Anything the AI writes uses the purple AI colors in the Ask AI Panel, so it is never mixed up with the team's own code. Code the form generates is shown in the Java Preview with a "Preview · read-only" badge and a footer saying it was built from the form.

Now that the AI tools run on real data, each answer also shows **which of the team's files it used**: "Looked at:" in Ask AI, and the same list in the AI Line assistant. FormWork keeps a file name there only if that file was actually sent to the AI, so the list can't name a file the AI made up. I added this because students trust an answer more, and can check it, when they can see what it was based on. The Code Wizard is not purple: its code comes from fixed templates, not AI, and the colors keep the two apart.

### Confidence

Designed in: Code Explorer

Comments: The two AI tools in this project both deal with confidence. For the AI Line assistant, the student can accept, edit or reject each suggestion. Both tools are now working, and they show confidence in these ways:

- **Missing context.** When the AI didn't have a file or detail it needed, it says so, and the answer shows a yellow "Some context was missing" message naming what was missing. A guess is never presented as if it were certain.
- **A standing reminder.** Ask AI shows "AI can be wrong. Check answers before using them." The Line assistant shows "AI can be wrong. Check the code before accepting." These are always visible, not only when something looks wrong.
- **A check FormWork runs itself.** In a Commands v3 project, AI code with a loop that never yields gets a warning, because that loop would freeze the robot. This is checked by FormWork, not by the AI, so it doesn't depend on the AI noticing its own mistake.

I chose to show what the AI didn't know instead of a percentage score. A number like "80% sure" means little to a high school student. "It didn't see your Constants.java" tells them exactly what to check, or which file to open before asking again.

### Latency

- Spinner: https://framer.com/m/formworkUI-8opgO7rR9KEG.js@hLvD8SGntDaxRnoENOOH#Spinner
- Ask AI Panel: https://framer.com/m/AskAIPanel-ltk66Y.js@qNmkaA97gS2cRyJMnuPH

Comments: Spinner shows that work is happening, for example while the AI is answering. Quick reactions (button hover, opening a folder in the tree) take 120ms so they feel instant. The Java Preview updates as soon as the form changes, and lines that change flash briefly so people see the result right away.

With the real AI connected, an answer takes several seconds, so the wait has limits. Each try is cut off after 60 seconds, with one automatic retry. Then the student sees "The assistant took too long to answer. Try again, or ask for something smaller." The software library's default wait was 10 minutes, far too long for a student in the middle of a build session. Buttons that wait on the server say what is happening in their label, for example "Activating…", "Sending…" and "Setting password…". The AI budget meter updates as soon as an answer arrives, without waiting for a reload.

### Refusal

- Ask AI Panel: https://framer.com/m/AskAIPanel-ltk66Y.js@qNmkaA97gS2cRyJMnuPH
- Message: https://framer.com/m/Message-2PQGTo.js@x24KNIxGF6HpGZ1vJnpL

Comments: The Ask AI Panel is where the AI says it can't help, for example when a question needs details it doesn't have. Message's Warning and Info types are how the app explains why something can't be done.

Now that the AI is connected, there are several kinds of refusal. Each has its own message that tells the student what to do next:

- **The AI declines the request:** "The assistant can't help with that request. Try asking about your robot code."
- **The Line assistant is asked for too much:** it's meant for a few lines, so it gives a few useful lines and says Ask AI can explain how to write the rest.
- **Ask AI is asked to write a whole method:** it explains the steps and the classes to use instead of writing code to copy. I made this choice because the product is for students learning to code, and an answer they can paste in teaches them nothing.
- **FormWork refuses before the AI is asked:** the team's budget is used up, no API key is saved, or the question is too long. These messages say why and when it will work again.

When a request fails, it doesn't count against the team's AI budget.

### Correction

- Message: https://framer.com/m/Message-2PQGTo.js@x24KNIxGF6HpGZ1vJnpL
- Text Input: https://framer.com/m/Text-Input-69tGhB.js@OoSQgSWc6bxQO05cVyE2
- ClassNameField: https://framer.com/m/CreateFormParts-W9EF7ILksDyY.js@w4JYaEDOA73gZRKsz654#ClassNameField
- PlaceholderHint: https://framer.com/m/formworkUI-8opgO7rR9KEG.js@hLvD8SGntDaxRnoENOOH#PlaceholderHint

Comments: Mistakes are caught early and shown where they happen. Text Input has an Error variant, ClassNameField checks Java class names as the person types, and Message explains what went wrong inline. PlaceholderHint suggests a correct default value that the right-arrow key fills in. Because the Java Preview is rebuilt from the form, a wrong value is fixed by changing the form, never by hand-editing generated code. The List Row's Editing state lets a wrong code path be corrected in place. The code window in Code Explorer includes syntax error checking to catch simple Java syntax errors early. For the AI Line Assistant, users are able to edit the AI suggestion to correct any errors.

### Consent

- Confirm Dialog: https://framer.com/m/Confirm-Dialog-tYkHp6.js@lOu8vfUquaG5RD1QJiV9

Comments: Actions that are hard to undo, such as removing a computer, need explicit confirmation in a Confirm Dialog. The Destructive variant has a red confirm button, and a dimmed backdrop keeps attention on the choice. Files are only written when the person presses Create. The preview is read-only until then.

The AI Line Assistant is the only AI feature that can change files. The feature needs explicit user confirmation before its suggestions are accepted and the file is edited.

Consent also covers the account and the AI service:

- **AI is opt-in for each team.** Ask AI and the AI Line assistant stay hidden until the team saves its own Anthropic API key on Home. The text there says that requests run on the team's Anthropic account and count toward its monthly limit. A team can remove the key at any time, which turns AI off again.
- **The account needs the team's email address.** Registering sends a key to the address, and the account does nothing until the key is entered. So a team can't be registered with someone else's address without that person's agreement.
- **Only what's needed goes to the AI.** It receives the open file and a few related files, and nothing is stored or logged. Before a question is sent, the Ask AI box says what will go with it, for example "Using Intake.java and related files". The answer lists the files the AI used ("Looked at:").

### Cost

- Team AI budget meter (code building block): https://framer.com/m/aiBudget-DQ7aCh7RDUL1.js@gHbobsMiynAbXNsNvcZT#AIBudgetMeter
- Ask AI Panel: https://framer.com/m/AskAIPanel-ltk66Y.js@XVV1HFIdWke4LVDeMEas
- Code View (AI Line assistant): https://framer.com/m/CodeView-IBzADR.js@ICsGqCgYaxsoJSrUh5a7

Designed in: Code Explorer

Comments: The cost of using AI is shown as a share of the team's AI budget. Both AI tools in Code Explorer show the same "Team AI budget" meter. In the Ask AI Panel it sits above the question box. In the AI Line assistant it is at the bottom of the suggestion box. The meter shows a bar and a count, for example "124 of 200 requests this month", so students can see the cost before they ask. Each question or suggestion request counts as one request. The budget is shared by the whole team, so one student's use affects everyone. The bar uses the AI purple normally. At 80% it turns yellow and says "AI budget almost used up". At 100% it turns red and says "AI budget used up".

The numbers are now real. They are counted in Convex for each team and month, and the meter updates live for everyone on the team. Both tools still read from one shared source (aiBudget.tsx). Two choices changed from the first submission:

- **The limit is now enforced.** Once the budget is used up, Ask AI's question box and Send button are turned off. Under the meter, it says "Your team has used all 200 AI requests for this month. They start again on January 1." (with the real limit and date). The Line assistant shows the same message, and the server refuses further requests. I changed this because the requests now cost real money on the team's own Anthropic account. A meter that only informs could let one student use the whole team's budget by accident.
- **A failed request costs nothing.** If the AI couldn't answer, for example because of a timeout or a refusal, the request is given back, and the meter shows the lower count. Students shouldn't pay for answers they didn't get.

The default limit is 200 requests a month, and it can be changed for each team. Requests are also limited to a few in quick succession, so a stuck button or a script can't use the budget in seconds.
## D. Components added since the first submission

These components were added for the Code Wizard, Commands v3, the new account workflow and the team's API key. Where a page section above already describes the screen, this section describes the parts it is built from.

### Code Wizard

Designed in: Code Explorer (https://formwork.framer.ai/code-explorer)

- Code Wizard (code building block): https://framer.com/m/codeWizard-QMMoDgIIPSFp.js@p1d07EBxuN4hqKPT7Fv3#CodeWizardPortal
- Wand icon (code building block): https://framer.com/m/codeWizard-QMMoDgIIPSFp.js@p1d07EBxuN4hqKPT7Fv3#WandIcon
- Combobox (code building block): https://framer.com/m/TypePicker-q75K7VXEfXl6.js@wKdeozjBaYz3e9rZL45i#Combobox
- MethodFields (code building block): https://framer.com/m/CreateFormParts-W9EF7ILksDyY.js@0GgmZ1kIPg1ZE65AyfWf#MethodFields
- DeviceFields (code building block): https://framer.com/m/CreateFormParts-W9EF7ILksDyY.js@0GgmZ1kIPg1ZE65AyfWf#DeviceFields

Comments: The Code Wizard inserts code at a line of a Java file from a short form. It opens from the wand button above the editor, or with Ctrl/Cmd+J, and is drawn inside the editor under the chosen line, the same way as the AI Line assistant. Only one of the two is open at a time. It has three steps:

1. **Choose a recipe.** A search box and the recipes that fit where the cursor is, with the three most recently used first. If none fit, the wizard says where to put the cursor instead, for example in a subsystem's constructor or in RobotContainer's configureBindings().
2. **Fill in the fields**, with a live preview of the code it will insert. The fields are text boxes, drop-downs, choice groups and the **Combobox**, which offers a list but also accepts a typed value. Mistakes are shown after Insert is pressed, not while the student is still typing.
3. **Insert** (or Ctrl/Cmd+Enter). The code, its imports and any field it needs go in as one change, which one Undo takes back.

There are 12 recipes: Trigger from a method, Trigger from a sensor, Default command, Button binding, Command sequence or parallel, Wait or timeout, Command class skeleton, Is at target, New method, Hardware device, Device method and Coroutine methods. The New method and Hardware device recipes use **MethodFields** and **DeviceFields**, the same fields as the Method Editor and Hardware Device Editor on the Create pages, so adding a method or a motor looks the same in both places. The wizard uses fixed templates and no AI, so it isn't purple and doesn't use the AI budget.

### Commands v3

Designed in: Code Explorer, Create Subsystem and Create Command (https://formwork.framer.ai/create-command)

- Command library badge (code building block): https://framer.com/m/projectProfile-XcErwy1hVYo7.js@rQJTo5Q3GAns14O6ARJV#CommandsStyleBadge
- V3CommandOptions (code building block): https://framer.com/m/CreateFormParts-W9EF7ILksDyY.js@0GgmZ1kIPg1ZE65AyfWf#V3CommandOptions
- ChoiceGroup (code building block): https://framer.com/m/CreateFormParts-W9EF7ILksDyY.js@0GgmZ1kIPg1ZE65AyfWf#ChoiceGroup
- CheckRow (code building block): https://framer.com/m/CreateFormParts-W9EF7ILksDyY.js@0GgmZ1kIPg1ZE65AyfWf#CheckRow

Comments: WPILib 2027 adds a second command library, Commands v3, and FormWork writes code for both.

- **Command library badge** shows which library FormWork is writing for, for example "Commands v2 · auto" or "Commands v3 · chosen". Its menu, "Write code for", has Auto, v2 and v3, each with a one-line explanation. Auto works the library out from the project's build file, vendor libraries and imports. A choice is saved in Convex for that computer, so every teammate on it gets the same setting. The badge turns yellow with a warning icon when a project uses both libraries, or uses a WPILib version older than 2027. It appears above the editor for Java files, and in a smaller form on Create Subsystem and Create Command.
- **V3CommandOptions** replaces the v2 options on Create Command in a v3 project. It asks for:
  - **Shape:** a Command class, a factory method added to a mechanism, or a class that implements Command. Choosing the last one shows a warning Message, "Most commands don't need this."
  - **What it does:** run until a condition, run for a time, repeat forever, or "Staged" (start, wait for something to happen, then do the rest).
  - **Run code only when cancelled**, which adds whenCanceled(…).
- **ChoiceGroup** is a labelled set of options, each with a short hint under it, for choices that need explaining. **CheckRow** is a checkbox with a label and a hint.

In a v3 project, Subsystems are called Mechanisms, the word WPILib v3 uses, on the buttons and page titles.

### New authentication workflow

Designed in: Home (https://formwork.framer.ai/), Register Team (https://formwork.framer.ai/register-team) and Reset Password (https://formwork.framer.ai/reset-password)

- Text Field (code component): https://framer.com/m/TextField-fWBGG4.js@S3omFXE0rd8GJWY31tml
- Button: https://framer.com/m/Button-ApG4op.js@S4Er3i22qdFq8A3cj5X9
- Message: https://framer.com/m/Message-2PQGTo.js@x24KNIxGF6HpGZ1vJnpL
- Top Bar: https://framer.com/m/Top-Bar-yVMpVx.js@J04qNsO5xD9YtGSO63UT

Comments: The account workflow didn't need new design components. Activation, the email address and Forgot password are built from the existing Text Field, Button, Message and Top Bar, laid out as cards on the page and connected to Convex by code overrides. The pages are described in section B.

- **Text Field** has a new **Field** setting, which names what the box holds: team name, email, password, confirm password, activation key, computer name, Anthropic API key, reset code or new password. Buttons and messages on the same page read the value from there.
- **Activation Card** (Home): a Message that names where the key was sent, or the last problem, then the key field and Activate. Under it, "Send a new key" and "Change email". "Change email" opens a row with an email field and "Send key to this address".
- **Team created card** (Register Team): replaces the form after registering, names the address the key went to, and links to Home with "Enter activation key".
- **Reset Password cards:** three cards, one for each step (team name, code and new password, done). Only the current step's card is shown.
- **Top Bar** shows the team name and Log out on the Activation view too.

Buttons that wait on the server change their label while waiting, for example "Activating…", "Sending…" and "Setting password…".

### API key handling

Designed in: Home (https://formwork.framer.ai/) and Code Explorer

- Text Field (code component): https://framer.com/m/TextField-fWBGG4.js@S3omFXE0rd8GJWY31tml
- Button: https://framer.com/m/Button-ApG4op.js@S4Er3i22qdFq8A3cj5X9
- Message: https://framer.com/m/Message-2PQGTo.js@x24KNIxGF6HpGZ1vJnpL

Comments: Each team's AI requests run on its own Anthropic API key, saved in the **API Key Card** on Home, below the team's computers.

- **The card** has a Message, a Text Field (Field: Anthropic API key), Save, and Remove. Remove appears only when a key is saved.
- **The field is always a password field**, and a saved key is never shown again. The Message only says whether a key is saved, and since when.
- **States:** no key, key saved (with its date), saving, rejected by Anthropic, Anthropic couldn't be reached to check it, and too many tries. Each has its own message, so a student knows whether to fix the key or try again later.
- **In Code Explorer**, AI appears only once a key is saved. Without one, the AI Line assistant button is hidden and the Ask AI panel stays collapsed. Removing the key turns AI off again.
