# Plan: Commands v2 and v3, and the Code Wizard

Status: **built** (2026-12-09) on the Framer branch `commands-v2-v3` and in this repo; not merged, deployed or committed yet. Written 2026-12-08, against WPILib 2027.0.0-alpha-8. Where the build differs from this plan: the Commands badge is in Code View's header and on the Create pages (not the Top Bar); the File outline reads braces and declarations instead of using Lezer; the v3 sample File for the canvas is left out. Decisions in section 8 use the recommended answers.

This plan has two parts that share one foundation:

1. **Commands v2 and v3.** FormWork works out which command library each team's project uses, and every tool follows it: the Create pages, the AI tools, Common Classes and the new Code Wizard.
2. **Code Wizard.** A new Code View tool, next to the AI Line assistant. It inserts a line or a block of code at the chosen line from a short form, with no AI. It's meant for the patterns students find hard to type correctly, such as command factories, button bindings and default commands.

Both parts need the **Project Profile** (section 1). Build that first.

---

## 0. Background: what changes between v2 and v3

| | Commands v2 (`org.wpilib.command2`, was `edu.wpi.first.wpilibj2.command`) | Commands v3 (`org.wpilib.command3`) |
|---|---|---|
| Subsystem | `class Intake extends SubsystemBase` | `class Intake implements Mechanism` (an interface, per the docs) |
| Per-loop code | `@Override periodic()` in the subsystem | No `periodic()`. Call the method yourself from `robotPeriodic()`, or write a `runRepeatedly(...)` command |
| Command | Usually a class with `initialize` / `execute` / `end` / `isFinished`, or a factory such as `run(() -> …)` | Usually a factory method on the mechanism: `run(coroutine -> { … }).named("…")`. A standalone command is a class in `commands/` that builds one with `Command.requiring(...)`; implementing the `Command` interface yourself is possible but discouraged |
| Name | Optional (`.withName`) | Required (`.named`) |
| Wait for a condition | `.until(...)`, or `isFinished()` | `coroutine.waitUntil(...)` inside the body |
| Loops | Not written by hand: the scheduler calls `execute()` | `while (…) { …; coroutine.yield(); }`. A loop without a yield freezes the robot, and the WPILib compiler plugin reports it |
| Several requirements | `addRequirements(a, b)` | `Command.requiring(a, b).executing(coroutine -> …)` |
| No requirements | `Commands.runOnce(...)` with no subsystems | `Command.noRequirements(_ -> …).named("…")` |
| Clean up when it ends | `end(boolean interrupted)`, or `.finallyDo(...)` / `startEnd(...)` on a factory | Builder methods that take a `Runnable`, chained before `.named(...)`: `.whenExited(() -> …)` and `.whenCanceled(() -> …)` |
| Default command | `setDefaultCommand(...)` | `setDefaultCommand(...)` in the mechanism's constructor, at a low priority: `.withPriority(Command.LOWEST_PRIORITY + 1)` |
| Groups | `Commands.sequence` / `parallel` / `race`, `andThen`, `alongWith` | The same builders exist, but the docs prefer coroutines: `coroutine.await(...)`, `fork(...)`, `awaitAll(...)`, `awaitAny(...)` |
| Buttons | `org.wpilib.command2.button.CommandXboxController`, `Trigger` | `org.wpilib.command3.button.*` (the docs show `CommandGamepad`), `org.wpilib.command3.Trigger`. Same `onTrue` / `whileTrue` / `toggleOnTrue` |
| Languages | Java, C++, Python | Java only |

**These details are from the alpha docs.** Some snippets there are marked incomplete, and Beta 1 is expected to break things. Section 6, step 1 checks every template against the Beta 1 Javadoc and a real robot project before any v3 output ships.

---

## 1. Project Profile: which libraries a project uses

### 1.1 What it records

A new Framer code file, `projectProfile.tsx`, works out the profile from the project folder that's already open:

```ts
type ProjectProfile = {
  wpilibYear: number | null                  // from build.gradle's GradleRIO version, e.g. 2027
  packageRoot: "org.wpilib" | "edu.wpi.first"
  commands: "v2" | "v3" | "mixed" | "none"   // what the Java Files import
  chosenCommands: "v2" | "v3"                // what FormWork generates (see 1.3)
  source: "detected" | "default" | "team"    // where chosenCommands came from
  vendors: { phoenix6?: string; revlib?: string }   // versions from vendordeps/*.json
  evidence: string[]                         // e.g. "Intake.java imports org.wpilib.command3.Mechanism"
}
```

### 1.2 How it's detected

1. **`build.gradle`:** read the `edu.wpi.first.GradleRIO` plugin version for `wpilibYear`. 2027 and later means `org.wpilib`; earlier means `edu.wpi.first`.
2. **`vendordeps/*.json`:** read the Phoenix 6 and REVLib versions. They decide which device constructors are right (2027 needs `CANBus` / `CANPort`).
3. **Java imports:** scan the `.java` Files under `src/main/java` and count imports of:
   - **v3:** `org.wpilib.command3.`
   - **v2:** `org.wpilib.command2.` or `edu.wpi.first.wpilibj2.command.`

   Only the `import` lines and `implements Mechanism` / `extends SubsystemBase` count, and only the top of each File is read. Limits: 400 Files and 64 KB per File, read in parallel batches of 20.
4. **Result:**
   - Only v3 imports → `v3`.
   - Only v2 imports → `v2`.
   - Both → `mixed`. Generate whichever has more Files, and show the mixed state.
   - Neither (a new project) → `none`. Use the default in 1.3.

`robotProject.tsx` currently loads the tree lazily, so the scan walks `src/main/java` on its own. It reuses the same folder handle and skip rules (`SKIPPED_FOLDERS`, `MAX_FILE_BYTES`).

**When it runs:**
- When the project loads.
- After a File is saved in Code View, if its imports changed.
- When a Create page writes a File (the `projectBridge.tsx` message).

The Create pages run in their own tab, so they work out the profile on load too. Both tabs share the folder access in IndexedDB. The profile is never sent to Convex, except the two small values the AI needs (section 3).

### 1.3 Default and the team's choice

- **Default for a project with no commands yet:** v2 for now (see section 8, decision 1).
- **The team can override it per Computer:** add the optional field `commandsStyle: "auto" | "v2" | "v3"` to the `projects` table in Convex, and a mutation `computers.setCommandsStyle({ computerId, style })` that checks the Computer belongs to the signed-in Team. A missing value means `auto`.
- **Code Explorer's Top Bar** shows a Badge with the result: `Commands v2`, `Commands v3`, or a Warning Badge `Commands: mixed`. It also shows "auto" or "chosen". Clicking it opens a small menu:
  - Auto (detected)
  - v2
  - v3
  - Why? (lists `evidence`)

### 1.4 Older projects (2026 and earlier)

The catalog and `KNOWN_IMPORTS` are now 2027 only. A 2026 project would get `org.wpilib` imports and `CANBus` constructors that don't compile. Two choices (section 8, decision 2):

- **(a) Recommended for now:** show a Warning Message on the Create pages and the Code Wizard: "This project uses WPILib 2026. FormWork generates 2027 code." Allow it anyway.
- **(b) Later:** a second import table keyed by `packageRoot`, plus a `year` field on Hardware Device constructor styles.

---

## 2. Generation follows the profile

### 2.1 `javaGenerator.tsx`

- Add a `style: { commands: "v2" | "v3"; packageRoot }` argument to `generateJava(form, style)`.
- Split `KNOWN_IMPORTS` into:
  - A shared device table.
  - A command table per style:
    - **v2:** `SubsystemBase`, `Command`, `Commands`, `Trigger`, `CommandXboxController` → `org.wpilib.command2…`
    - **v3:** `Mechanism`, `Command`, `Trigger`, `CommandGamepad` → `org.wpilib.command3…`
- `importsFor` takes the style and picks the matching table.
- Move the import helpers (`importsFor`, `commonImportMap`, `assemble`) out to a new `javaImports.tsx`. The Code Wizard reuses them to add missing imports to an existing File (section 4.6).

### 2.2 Create Subsystem → "Create Mechanism" in v3

- The page title, the Class Name Field example and the New Subsystem button label follow the style: "New Subsystem" or "New Mechanism".
- **v3 output:**
  - `public class Intake implements Mechanism`.
  - The devices and their configuration stay the same.
  - No `periodic()`. Instead:
    - A `public Command stop()` factory, `runRepeatedly(() -> …stopMotor()).named("Stop Intake")`, built from the devices that have a stop or set method.
    - `setDefaultCommand(stop())` in the constructor, at `withPriority(Command.LOWEST_PRIORITY + 1)`. This is an option on the form, on by default.
  - The Method Editor still adds methods, and each method can also get a command factory (2.3).
- The file still goes in `subsystems/`: that's where both styles keep them.

### 2.3 Command factories from a subsystem's methods (v2 and v3)

On Create Subsystem / Create Mechanism, every method in the Method Editor gets a **Command factory** checkbox, off by default. Checking it makes **that method** the factory (changed 2026-12-09; it used to write a second method that called this one):

- Its return type becomes `Command` and the **Returns** field is locked ("Set by Command factory"). Unchecking it brings back the earlier return type. A Trigger on the method is turned off, since it no longer returns `boolean`.
- Its body builds the command in the project's style, with a `// TODO` where the team member writes what it does. Its parameters stay as they are and can be used inside the lambda. For a value that changes while it runs (a joystick), they give the parameter a type such as `DoubleSupplier`.

**Fields** (shown under the method when the box is checked):

- **Display name.** Defaults to the method name in words, e.g. "Run Intake". It goes in `.withName(...)` (v2) or `.named(...)` (v3).
- **Shape:**
  - **Once:** runs once, then finishes.
  - **Every loop:** runs every loop until interrupted.
  - **Then stop:** runs when it starts, keeps running, and calls a stop method when the command ends. The stop method is picked from the subsystem's other `void` methods with no parameters that aren't factories.
  - **Until:** runs, waits for a condition, then calls the stop method. The condition is picked from the subsystem's `boolean` methods with no parameters, or their Triggers.
- A `boolean` method with no parameters also has a **Trigger** option. It adds `public final Trigger <name>Trigger = new Trigger(this::<name>);`, which the Until shape and button bindings can use.

**What's generated** for a method `runIntake(double speed)` with the box checked (`commandFactoryMethod` in `commandTemplates.tsx`; the TODO comment is a line of its own):

| Shape | v2 | v3 |
|---|---|---|
| Once | `return runOnce(() -> { // TODO }).withName("Run Intake");` | `return run(coroutine -> { // TODO }).named("Run Intake");` |
| Every loop | `return run(() -> { // TODO }).withName("Run Intake");` | `return runRepeatedly(() -> { // TODO }).named("Run Intake");` |
| Then stop | `return startEnd(() -> { // TODO }, this::stop).withName("Run Intake");` | `return run(coroutine -> { // TODO; while (true) { coroutine.yield(); } }).whenExited(this::stop).named("Run Intake");` |
| Until | `return run(() -> { // TODO }).until(this::hasGamePiece).finallyDo(this::stop).withName("Run Intake");` | `return run(coroutine -> { // TODO; coroutine.waitUntil(this::hasGamePiece); }).whenExited(this::stop).named("Run Intake");` |

In v3, the stop method goes in `.whenExited(...)` rather than at the end of the body. Code after `waitUntil` doesn't run if the command is cancelled partway through (for example, the button is released), but `whenExited` runs either way. That's what `finallyDo` and `startEnd` do in v2. `whenExited` and `whenCanceled` are always chained before `.named(...)`, as in the docs' `driveDistance` example.

**For existing Files:** the Code Wizard's **New method** recipe (4.5) shows the same method form, Command factory checkbox included, and inserts the method under the chosen line. Outside a Subsystem / Mechanism the factory runs on one of the class's mechanism fields (**Runs on**), e.g. `intake.run(...)` with `intake::stop`. There are no separate factory recipes.

### 2.4 Create Command: standalone Command classes (v2 and v3)

Create Command still makes a class File in `commands/` in both styles. Its form stays the same: a class name and the Subsystem Picker, which allows any number of subsystems, including none. The boilerplate follows the style.

**v2:** today's class, unchanged: `extends Command`, a constructor that takes the subsystems and calls `addRequirements(...)`, and `initialize` / `execute` / `end` / `isFinished`.

**v3:** a class that builds the command with v3's own pieces. Default shape, **Command class**:

```java
package frc.robot.commands;

import frc.robot.subsystems.Elevator;
import frc.robot.subsystems.Intake;
import java.util.function.BooleanSupplier;
import org.wpilib.command3.Command;

public final class ScoreCoral {
    private ScoreCoral() {}

    // Makes the command. Call it from RobotContainer, e.g. ScoreCoral.create(elevator, intake)
    public static Command create(Elevator elevator, Intake intake) {
        return Command.requiring(elevator, intake)
            .executing(coroutine -> {
                // Runs once when the command starts
                // e.g. coroutine.await(elevator.toScoringHeightCommand());

                // Return true when the command is done, e.g. () -> elevator.atTop()
                BooleanSupplier isDone = () -> false;
                // Runs every loop until isDone returns true
                while (!isDone.getAsBoolean()) {
                    coroutine.yield();  // Required in every loop: lets the rest of the robot run
                }
            })
            .whenExited(() -> {
                // Runs once when the command ends, whether it finished or was cancelled
            })
            .whenCanceled(() -> {
                // Runs only if the command was cancelled (interrupted) before it finished
            })
            .named("Score Coral");
    }
}
```

- The parts match the v2 methods, so students moving from v2 can see where everything goes. The `while` loop always includes `coroutine.yield()`.

  | v2 | v3 |
  |---|---|
  | `initialize()` | the top of the `executing` body |
  | `execute()` | the body of the `while` loop |
  | `isFinished()` | the loop's condition (`isDone`, a `BooleanSupplier` in the lambda, so it can use the mechanisms) |
  | `end(interrupted)` | `whenExited` |
  | `if (interrupted)` in `end` | `whenCanceled` |

- `whenCanceled` is a checkbox on the form, **Run code only when cancelled**, off by default. Most commands only need `whenExited`.
- With no subsystems, it uses `Command.noRequirements(coroutine -> { … })` instead of `Command.requiring(...).executing(...)`, with the same `whenExited` / `whenCanceled` / `named` chain.
- Parameters work like v2: the subsystems the factory needs are passed in.
- **Second shape, Implements Command (advanced):** a class that `implements Command`, with the interface's methods (the coroutine body, name, requirements, and priority) and a comment quoting the docs' warning that this is "the easiest approach to get subtly wrong". It's offered as a choice on the form, with that warning shown.
- **Check at Beta 1:**
  - The docs give `Command.requiring(...).executing(...)` only in prose, so check it in code.
  - Whether both `whenCanceled` and `whenExited` run on a cancel, and in which order. The docs don't say what each runs on: the plan goes by their names.
  - The exact methods of the `Command` interface.

**A second way for v3: Add to a mechanism.** When exactly one mechanism is picked, the form offers **Add as a factory on Intake instead**. That's the shape the v3 docs recommend. It inserts the factory method into the mechanism's File, before its closing brace, and writes nothing to `commands/`. The preview shows the whole changed File, with the new lines highlighted. The default is still a Command class (section 8, decision 3).

**Body templates** (both shapes, v3): a choice of

- Run until a condition (`waitUntil`)
- Run for a time (`wait`)
- Repeat forever (the loop above)
- Staged (start, wait, end)

**Editing an existing File** (Add to a mechanism): the Create page writes it with `robotProject.tsx`, using the same conflict check as Code View's Save. If the File is open and unsaved in Code Explorer, the page refuses: "Save Intake.java in Code Explorer first."

### 2.5 Common Classes

- Add an optional `Commands Style` field (`v2` / `v3` / `both`, default both) to the Common Class CMS collection. Add a matching `commandsStyle` field to `convex/schema.ts` `commonClasses`, and to `scripts/build-catalog-seed.mjs`.
- `catalog.tsx` filters by the profile, so the Type Picker doesn't offer v2's `Command` (`org.wpilib.command2.Command`) in a v3 project.
- Add v3 entries for `Command` (command3), `Mechanism`, `Trigger` (command3) and `Coroutine`. Look up the `Coroutine` package at Beta 1: the docs don't name it.

---

## 3. The AI tools follow the profile

- `api.ai.lineAssist` and `api.ai.ask` get an optional argument `style: v.optional(v.object({ commands: v.union(v.literal("v2"), v.literal("v3")), wpilibYear: v.optional(v.number()) }))`.
- `convex/lib/aiPrompts.ts` adds one paragraph to `audience`, chosen by style:
  - **v3:** "This project uses WPILib Commands v3 (org.wpilib.command3, Java). Write commands as factory methods on a Mechanism: run(coroutine -> { … }).named("…"). Every loop must call coroutine.yield(). Use coroutine.waitUntil / wait / await instead of isFinished. There is no periodic(); don't extend SubsystemBase or Command."
  - **v2:** "This project uses WPILib Commands v2 (org.wpilib.command2). Prefer command factories on subsystems (run, runOnce, startEnd) with .withName(...)."
  - **Year:** "Use WPILib 2027 packages (org.wpilib…)" or "…2026 (edu.wpi.first…)".
- **Server check** in `checkLineSuggestion`: for a v3 project, if the suggestion has a `while (` with no `yield(`, `wait`, `await` or `park(` in it, add to `missingContext`: "This loop has no coroutine.yield(). Without one it freezes the robot." It doesn't refuse the suggestion.
- **Tests** in `convex/ai.test.ts`:
  - The style argument reaches the prompt.
  - The v3 yield warning.
  - Requests without `style` still work, so older open pages don't break.
- This also covers part of TODO.md's "What versions of library to use".

---

## 4. Code Wizard

### 4.1 What it is

- A **Code Wizard** button in Code View's toolbar, next to "AI Line assistant", with the shortcut **Ctrl/Cmd+J**. It opens a panel under the cursor line, in the same place and style as the AI Suggestion.
- **No AI, no API key and no budget:** it works for every team, including teams without an Anthropic key (which see no AI buttons at all).
- The code comes from fixed, checked templates, so it's always right for the project's command style.

### 4.2 How it works

```
 41  │    public Intake() {
 42  │    }
     ┌ Code Wizard · after line 42 ───────────────────────────── Commands v3 ┐
     │ What do you want to add?                                               │
     │ [ Command factory ▾ ]   Search recipes…                                │
     │                                                                        │
     │ Name          [ intake        ]   Shown as  [ Intake        ]          │
     │ Shape         ( ) Repeat forever  (•) Run until…  ( ) Run for a time    │
     │ Start         [ roller ▾ ] [ setVoltage ▾ ]  [ 6.0 ] V                  │
     │ Until         [ hasGamePiece ▾ ]  (fields and methods in this file)     │
     │ At the end    [ roller.stopMotor() ]                                    │
     │                                                                        │
     │ ┌ Preview ───────────────────────────────────────────────────────────┐ │
     │ │ public Command intake() {                                          │ │
     │ │     return run(coroutine -> {                                      │ │
     │ │         roller.setVoltage(6.0);                                    │ │
     │ │         coroutine.waitUntil(this::hasGamePiece);                   │ │
     │ │     }).whenExited(() -> roller.stopMotor())                        │ │
     │ │       .named("Intake");                                            │ │
     │ │ }                                                                  │ │
     │ └────────────────────────────────────────────────────────────────────┘ │
     │ Also adds: import org.wpilib.command3.Command;                         │
     │ [ Insert ]  [ Edit ]  [ Cancel ]                                       │
     └────────────────────────────────────────────────────────────────────────┘
```

**Steps:**
1. **Pick a recipe.** The list only shows recipes that fit where the cursor is (4.4) and the project's style. The last 3 used are listed first.
2. **Fill in the fields.**
   - Each field validates as you type, reusing `nameProblem` from `createStore.tsx`.
   - A method name that already exists in the File gets an error.
   - Drop-downs are filled from the open File (its device fields, boolean methods and subsystem fields) and from the project (subsystem and mechanism class names, using the same list as the Subsystem Picker).
3. **Preview** updates live, in Java Preview's read-only editor setup (`javaEditorSetup.tsx`), indented to match the chosen line.
4. **Insert** applies one CodeMirror transaction, so a single Undo takes it all back. It:
   - Inserts the code after the line, or replaces the line if it's blank.
   - Adds any missing imports, sorted into the import block.
   - Adds any helper field the recipe needs. For example, a button binding in a File with no controller field adds `private final CommandXboxController m_driverController = new CommandXboxController(0);`.

   The File is marked unsaved like any edit.
5. **Edit** turns the preview into a textarea, as in the AI Suggestion. **Cancel** or Esc closes the panel.

### 4.3 How it fits with the AI Line assistant

- Only one inline panel is open at a time: opening the Wizard closes the AI Suggestion, and the other way round.
- Ask AI answers can name a recipe later (section 7): "Use Code Wizard → Button binding here".
- The AI Line assistant button stays hidden without an API key. The Code Wizard button is always shown when a `.java` File is open and editable.

### 4.4 Where the cursor is: `javaOutline.tsx`

A small, forgiving outline of the open File, rebuilt on each edit. It doesn't need to be a full parser: CodeMirror's Lezer Java tree is already loaded, so walk it (`syntaxTree(state)`). It records:

- The package, imports, and the class with its `extends` / `implements`.
- Fields, with their type, name and whether they're `final`.
- Methods, with their name, return type, parameters and line range.
- Which **scope** the chosen line is in:
  - Class body (between members)
  - Constructor
  - Method body
  - Inside a lambda (`run(coroutine -> …)`)
  - Outside the class
- The **file role**, worked out from the above:
  - Subsystem: `extends SubsystemBase` or `implements Mechanism`
  - Command class: `extends Command`
  - RobotContainer: the name, or it has `configureBindings`
  - Robot: `extends TimedRobot` or `OpModeRobot`
  - Constants
  - Other

If the File has syntax errors, the outline uses what it can and the Wizard shows "Some recipes are hidden because this file has syntax errors."

### 4.5 Recipes, first set

Each recipe declares where it can go (scope and file role) and gives a v2 and a v3 template. ★ marks the ones to ship first.

| Recipe | Goes in | Fields | v2 output | v3 output |
|---|---|---|---|---|
| ★ **New method** | Any class body | the Create pages' method form: access, name, return type, parameters; **Command factory** (shape, display name, stop method, condition; outside a mechanism, the mechanism field it runs on) and, in a mechanism, **Trigger** | A method with a TODO body, or a factory as on Create Subsystem (2.3) | Same, in v3 |
| ★ **Hardware device** (existing-class-devices-plan.md) | Subsystem / Mechanism: class body, constructor or method | Create Subsystem's device form: device type, field name, settings, **Follows another motor**; **Set up in** (with several constructors); v3: **Stop it in stop() too** | The field, and its setup at the end of the constructor (or at the line, in a constructor or method), as Create Subsystem writes them | Same; the motor is also added to FormWork's `stop()` |
| ★ **Default command** | Subsystem constructor (v3); RobotContainer (v2) | subsystem, command factory | `m_intake.setDefaultCommand(m_intake.stop());` | `setDefaultCommand(stop().withPriority(Command.LOWEST_PRIORITY + 1));`, plus a `stop()` factory if there isn't one |
| ★ **Button binding** | RobotContainer, `configureBindings` | controller (an existing field, or a new one with its port), button or trigger, binding (`onTrue` / `whileTrue` / `toggleOnTrue` / `onFalse`), subsystem field, command factory (from that subsystem's File) | `m_driverController.a().whileTrue(m_intake.intake());` | The same, with command3 button classes (`CommandGamepad` or the Xbox class at Beta 1) |
| ★ **Trigger from a sensor** | Subsystem class body, or RobotContainer | name, a boolean source from the File (`DigitalInput` field, a boolean method), debounce | `public final Trigger hasGamePiece = new Trigger(beamBreak::get).debounce(0.1);` | `new Trigger(beamBreak::get).debounce(Milliseconds.of(100))` |
| ★ **Command sequence or parallel** | Any method body or class body | kind (sequence / parallel / race / deadline), steps (command factories picked from subsystems), name | `Commands.sequence(m_arm.up(), m_intake.intake()).withName("…")` | A `run(coroutine -> { coroutine.await(arm.up()); coroutine.await(intake.intake()); })` body using `awaitAll` / `awaitAny`, under `Command.requiring(...)` or `noRequirements` |
| ★ **Wait or timeout** | Inside a command body, or chained after a command | seconds, or a condition | `.withTimeout(2.0)`, `Commands.waitSeconds(2.0)`, `.until(…)` | `coroutine.wait(Seconds.of(2))`, `coroutine.waitUntil(…, Seconds.of(2))` with `timedOut()` |
| ★ **Coroutine methods** | Inside a v3 command's coroutine only (never in v2) | method: yield, wait, waitUntil, await, awaitAll, awaitAny, fork or park, each with a one-sentence explanation; then its seconds, condition or commands | — | `coroutine.yield();`, `coroutine.await(elevator.raise());`, `coroutine.fork(…)`, `coroutine.park();`… |
| **Trigger from a method** | Subsystem, class body | a `boolean` method with no parameters | `public final Trigger hasGamePieceTrigger = new Trigger(this::hasGamePiece);` | Same, with the command3 `Trigger` |
| **Command class skeleton** | An empty `commands/` File, outside a class | name, subsystems | Today's four-method class (2.4) | The v3 Command class (2.4) |
| ★ **Device method** (device-methods-plan.md; replaces "Set motor output") | Subsystem / Mechanism: a method's body, or a lambda in it | device field, method (Drive / Read / Reset / Other, each with one sentence), its arguments (or the method's parameters), for a read: a variable or return it | Per device: TalonFX `setControl(voltageRequest.withOutput(…))` with a reused request field, SparkMax `setVoltage` / `getClosedLoopController().setSetpoint(…)`, reads such as `getPosition().getValueAsDouble()` | Same (device code doesn't depend on the command style) |
| **PID setup** | Constructor | motor field, kP / kI / kD, (kS / kV / kG) | Phoenix `Slot0Configs` into the existing config block; REV `closedLoop.pid(…)`; or a WPILib `PIDController` field | Same |

The device recipes (Set motor output, PID setup) reuse the Hardware Device catalog: the device field's type picks the device, and so its methods.

### 4.6 Code layout

New Framer code files:

| File | What it does |
|---|---|
| `codeWizard.tsx` | The inline panel (a CodeMirror block widget, like `AssistWidget`), the recipe list, the field form, preview and Insert |
| `codeRecipes.tsx` | The recipes as data plus pure render functions: `{ id, title, keywords, fits(outline, style), fields(outline, project), render(values, outline, style) → { code, imports, newFields } }` |
| `javaOutline.tsx` | The File outline from the Lezer tree (4.4) |
| `javaImports.tsx` | Import tables and insertion, moved out of `javaGenerator.tsx` (2.1) |
| `commandTemplates.tsx` | The v2 and v3 command templates: factory shapes (2.3), Command class skeletons (2.4) and Triggers. Used by both `javaGenerator.tsx` and `codeRecipes.tsx`, so the Create pages and the Wizard always write the same code |
| `projectProfile.tsx` | The profile (section 1) |

Changes to existing files:
- `CodeView.tsx`: the toolbar button, the Ctrl/Cmd+J key, mounting the Wizard field, and closing one panel when the other opens.
- `explorerStore.tsx`: `wizardRequest` (like `lineAssist`), for later links from Ask AI.

**Why the recipes are in code, not the CMS:** each template has logic (choosing a call per device, a v2/v3 branch, adding imports). The CMS holds the data the recipes use (devices, parameters, Common Classes). A later admin page can edit recipe text the way TODO.md suggests for the AI prompt.

### 4.7 Checking the templates

There's no test runner for Framer code files, so:

1. **Repo test.** Keep `codeRecipes.tsx` and `javaImports.tsx` free of Framer and React imports. A repo script, `scripts/check-recipes.mjs`, copies them from a CMS/code export (like `framer-export-cms.js`) and renders every recipe with sample values for v2 and v3. It writes the output into two fixture robot projects under `fixtures/robot-v2` and `fixtures/robot-v3`.
2. **Compile.** Run `./gradlew compileJava` in both fixtures, with WPILib 2027 and the current vendordeps. Do this by hand at each WPILib or vendor release, and before merging recipe changes. The v3 build also runs the WPILib compiler plugin, which catches loops without a yield.
3. **On the canvas:** `sampleProject.tsx` gets a v3 sample File, so the Wizard can be tried on the canvas in both styles.

---

## 5. Docs to update when it's built

- `code-explorer.md`: the Code Wizard, the profile Badge, Workflow numbers.
- `components.md`: new rows for the Code Wizard, the Commands Badge and its menu; the Method Editor's Command factory and Trigger options; Create Command's v3 shapes; 4.5 shared files; 4.6 table; section 8 wiring (`computers.setCommandsStyle`).
- `workflows.txt`: new workflow "Insert code with the Code Wizard"; changes to Create Command.
- `deploying.md`: the `commandsStyle` field needs no backfill (missing means auto). Re-run the catalog seed after adding Commands Style to Common Classes.

---

## 6. Order of work

| Step | What | Why first | Size |
|---|---|---|---|
| 1 | **Check the v3 API at Beta 1.** Fill the "check at Beta 1" items in this plan: the `Mechanism` declaration, `Command.requiring(...).executing(...)` in code, what `whenExited` / `whenCanceled` each run on, the `Coroutine` / `Scheduler` packages, the Xbox controller class, `withTimeout`, toggle bindings, where per-loop code goes | Everything v3 depends on it | Small |
| 2 | `projectProfile.tsx` + the Top Bar Badge + Convex `commandsStyle` and mutation (with tests) | The base for everything else, and useful on its own | Medium |
| 3 | `javaImports.tsx` (moved out) + styled `KNOWN_IMPORTS`. v2 output doesn't change | A refactor with no visible change; the Wizard needs it | Small |
| 4 | AI style argument + prompt paragraph + yield warning (Convex, with tests) | A small change with a big effect on v3 teams | Small |
| 5 | `javaOutline.tsx` + `codeWizard.tsx` + the ★ recipes, **v2 only** | The Wizard helps today's v2 teams before v3 is stable | Large |
| 6 | Recipe check script + fixture projects | Keeps templates correct from here on | Medium |
| 7 | v3 templates for the ★ recipes | Lands right after Beta 1 | Medium |
| 8 | Command factories from Method Editor methods (2.3), v2 then v3 | Shares its templates with the Wizard's factory recipe | Medium |
| 9 | Create Mechanism (2.2), and the v3 Command class plus "Add to a mechanism" on Create Command (2.4) | The biggest UI change; reuses the Wizard's insert engine | Large |
| 10 | Common Classes `commandsStyle` (2.5) + reseed | Small, once v3 output exists | Small |
| 11 | The other recipes in 4.5 | As teams ask | Ongoing |

Each step can be merged by itself, on its own Framer branch from main.

---

## 7. Later

- **Ask AI → Code Wizard:** an answer's Location Link can carry `{ recipe, values }`, opening the Wizard pre-filled instead of the AI Line assistant. This is cheaper and more reliable than asking the AI to write the code.
- **"Convert to v3" helper:** for a single subsystem File, a preview that turns it into a Mechanism with factories. Only after Beta 1, and only as a suggestion the team reviews.
- **2026 projects** (1.4 b).
- **Recipe search by plain words** ("when I press A run the intake"), matched to keywords, with no AI.

---

## 8. Decisions for you

Built with the recommended answer to each.

1. **Default style for a project with no commands yet:** v2 (recommended until WPILib marks v3 stable) or v3.
2. **2026 and older projects:** warn and generate 2027 code (recommended), or support both years.
3. **v3 Create Command with one mechanism picked:** default to a standalone Command class (recommended, as you asked: same place and habit as v2), with "Add as a factory on the mechanism" as the option; or the other way round, matching the v3 docs.
4. **Code Wizard shortcut:** Ctrl/Cmd+J (recommended; Ctrl/Cmd+I is the AI Line assistant), or none.
5. **Ship the Code Wizard (v2 recipes) before v3 is stable?** Recommended: yes. It's useful now and doesn't depend on Beta 1.

---

## Sources

- [Commands v3 overview](https://docs.wpilib.org/en/latest/docs/software/commandbased/commands-v3/index.html)
- [Migrating from v2](https://docs.wpilib.org/en/latest/docs/software/commandbased/commands-v3/migration-guide.html)
- [Creating commands](https://docs.wpilib.org/en/latest/docs/software/commandbased/commands-v3/creating-commands.html)
- [Mechanisms](https://docs.wpilib.org/en/latest/docs/software/commandbased/commands-v3/mechanisms.html)
- [Lambda functions (whenExited / whenCanceled)](https://docs.wpilib.org/en/latest/docs/software/commandbased/commands-v3/lambda-functions.html)
- [Triggers](https://docs.wpilib.org/en/latest/docs/software/commandbased/commands-v3/triggers.html)
- [Making commands run](https://docs.wpilib.org/en/latest/docs/software/commandbased/commands-v3/making-commands-run.html)
- [WPILib 2027 Java API: command3](https://github.wpilib.org/allwpilib/docs/beta/java/wpilib.command3/module-summary.html)
