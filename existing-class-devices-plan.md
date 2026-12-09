# Plan: adding hardware devices to an existing Subsystem / Mechanism

Status: built 2026-12-09, with the decisions in §6. Feasibility was checked against the current code (§2).

## 1. Goal

Today a hardware device can only be added when a Subsystem / Mechanism is created (Create Subsystem / Create Mechanism). After that the team writes the field, the constructor arguments and the configuration by hand, from the vendor docs.

Goal: add a device to an existing class with the same form as the Create page (device type, field name, settings, and Follows for motors). FormWork writes the field and its setup code in the constructor, and adds the imports, as one change with one Undo.

**Where:** a Code Wizard recipe, **Hardware device**, opened from the class (button or Ctrl/Cmd+J), like New method. It reuses the Create page's device card, as New method reuses its method form.

## 2. Feasibility: findings

The hard part is the configuration code, which belongs inside a constructor that the team wrote. I ran the Code Wizard's outline parser (`javaOutline.tsx`) on the constructor styles teams commonly write.

| Pattern | Parser result | What it means |
|---|---|---|
| **CTRE style:** `var cfg = new TalonFXConfiguration(); … apply(cfg);` in the constructor, with a comment and a string that contain `{` | Constructor found with its exact lines (7–14). The cursor inside reads as "constructor" | Setup can be added at the end of the constructor or at the cursor. Braces in comments and strings don't confuse it |
| **REV style:** fields declared without a value (`private final SparkMax armMotor;`) and assigned in the constructor; configs in a separate `Configs` class | Fields found with their types; constructor found | FormWork's own style (`private final … = new …` plus a local config) can sit beside the team's style and still compiles |
| **Two constructors:** one calls the other with `this(...)`; setup in a helper (`configureMotors()`) called from the constructor; `setDefaultCommand(stop())` at the end; a FormWork-style v3 `stop()` | Both constructors found (5–7, 9–13), plus `configureMotors` and `stop` | FormWork must pick the constructor that doesn't call `this(...)`. It can put the setup before `setDefaultCommand(...)` and add the motor to `stop()` |
| **No constructor** (annotation on the class, generic field) | No constructor | FormWork has to write one. That's safe: with no constructor, Java already provides an empty one with no arguments |
| **One-line constructor** `public Leds() { strip.setLength(LENGTH); strip.start(); }`, plus a `static { }` block | Constructor at line 6–6; the static block isn't taken for a constructor | Inserting "before the closing line" would break this case. FormWork must insert before the final `}` on that line, or rewrite the constructor over several lines |
| **Allman braces** (`{` on its own line), generic class `Wrist<T>`, annotated constructor | Class and constructor found (6–11, starting at the annotation) | Works as is |

**Conclusion: feasible.** Finding the constructor works in every style tested. What's missing is in `plan()` (the code that turns a recipe's output into edits). Today it only writes code at the chosen line, fields at the top of the class, and imports. It needs three more places to write (§4). These are new edits in the same change, so Undo still takes them all back at once.

**What the parser doesn't know, and how to cover it:**

- **Local variable names:** it doesn't read names inside a constructor, such as `cfg`. Before writing `rollerConfig`, FormWork searches the constructor's text for the name and adds a number if it's taken (`rollerConfig2`).
- **Whether a helper method is called from the constructor:** when the cursor is in `configureMotors()`, FormWork searches the constructors for `configureMotors(` and, if none calls it, shows a warning.
- **Formatting it doesn't expect:** the outline is a light reader, not a Java compiler. Every code-placing rule gets a case in `scripts/check-recipes.mjs`, using the six patterns above as fixtures.

## 3. What the team sees

The **Hardware device** recipe is offered in a Subsystem / Mechanism, in the class body, a constructor or a method. It shows the Create page's device card:

- **Device type:** the same Type Picker and catalog.
- **Field name:** a duplicate field name is an error.
- **Settings:** each device setting, with the constructor ones marked.
- **Follows another motor** (motors only):
  - **Leader drop-down:** lists the class's fields of the same type that don't follow a motor themselves. A field counts as a follower when the class has a `Follower(…)` line, a `.follow(…)` line or an `addFollower` line naming it.
  - **PWM inversion:** for a PWM follower, the leader's inversion is read from a `leader.setInverted(true)` line in the class.
- **Set up in:** shown only when the class has more than one constructor that doesn't call `this(...)`. It lists them, defaulting to the first.
- **Stop it in stop()** (v3, motors that aren't followers): checked by default when the class has FormWork's `stop()` shape (`runRepeatedly(() -> { x.stopMotor(); … })`). It adds `roller.stopMotor();` after the last `stopMotor()` line. Otherwise it's hidden, with a note when there's a `stop()` FormWork can't read.
- **Duplicate CAN ID:** a warning, not an error, when another field of the same device type is built with the same literal ID, such as `new TalonFX(12, …)`. The ID's position comes from the device's Constructor Style in the catalog.

**Where the code goes, by where the wizard was opened:**

| Opened in | Field | Setup |
|---|---|---|
| **Class body** | At the chosen line | At the end of the constructor, before a trailing `setDefaultCommand(...)`. With no constructor, a new `public Roller() { … }` goes after the last field |
| **Constructor** | With the other fields (§4.2) | At the chosen line |
| **Method** (e.g. `configureMotors()`) | With the other fields | At the chosen line, with a warning if no constructor calls the method |

The setup code is the same as Create Subsystem writes:

- a `// roller` comment line;
- the config object and its settings, then `apply` / `configure`;
- setters;
- for a follower, the follower line.

Imports are added as for the other recipes.

## 4. The changes

### 4.1 Device code in pure code

The device code in `javaGenerator.tsx` moves to a new pure file, `deviceCode.tsx`:

- **What moves:** `CONFIG_RECIPES`, `configLines`, `javaValue`, `constructorParams`, `exampleValue` and `splitArgs`.
- **`deviceBlock(device, draft, options)`:** a new function that returns `{ field, setup }`, using `followerLines` for followers.
- **Data instead of the catalog:** it takes the catalog's `HardwareDevice` as data instead of reading `catalog`. `generateSubsystem` calls it, the recipe calls it, and `scripts/check-recipes.mjs` can run it with the devices from `seed/catalog.json`.

Create Subsystem's output must not change. The repo checks compare it before and after the move.

### 4.2 `plan()` in `codeRecipes.tsx`

`RecipeOutput` gets three optional parts, each becoming one more edit in the same change:

1. **`setupLines` and `setupIn`:** code for the end of a constructor.
   - **Which constructor:** the one chosen, or the first that doesn't call `this(...)`. The code goes before its closing `}`, and before a last `setDefaultCommand(...)` statement if there is one.
   - **One-line constructor:** split into several lines first.
   - **No constructor:** a new constructor is written after the last field.
   - **Indent:** the constructor's own indent plus one unit.
2. **`fieldsAfterLastField`:** fields placed after the class's last field rather than straight after the class's opening line, so a new device lands next to the other devices.
   - **Decision for you (§6, question 2):** whether the existing recipes that add fields should use this too. Those are Button binding (a new controller) and the Trigger recipes.
3. **`stopLines`:** a line inserted after the last `.stopMotor();` in a FormWork-shaped `stop()`.

**Overlapping edits:** if two of these land on the same spot (for example, the wizard opened on the constructor's last line), they're merged into one edit.

### 4.3 The device card, shared

`HardwareDeviceEditor` becomes the Create page's card around a new `DeviceFields` component, which gets its actions as props. This is the same split as `MethodEditor` / `MethodFields`. `FollowOptions` takes its leader choices as `{ value, label }` instead of reading the Create store:

- on the Create page, the other motors on the form;
- in the wizard, the class's fields.

The leader is then identified by the draft's id on the Create page and by the field's name in the wizard.

### 4.4 The recipe

`hardwareDevice` in `codeRecipes.tsx`, with `editor: "device"` (like `editor: "method"`). The device draft is kept as JSON in the recipe's values.

The wizard passes the catalog's devices in `ProjectContext.hardwareDevices`, which it reads from `catalog.get()`. The checks are:

- **Errors:** an invalid field name, a name that's already taken, a missing device type, or a broken Follows choice.
- **Warnings:** a duplicate CAN ID, or a method no constructor calls.

Empty settings are skipped, as on the Create page. An empty constructor argument becomes `/* CAN ID */` with a TODO, as today, so Insert never gets stuck.

## 5. Checks, docs, order of work

1. **`deviceCode.tsx` and its checks:** Create Subsystem's output is unchanged for the existing fixtures, plus a fixture with every catalog device.
2. **`plan()`:** setup in a constructor, a new constructor, one-line constructors, `this(...)` delegation, `setDefaultCommand` ordering, `stop()`, config name collisions. Each of the six patterns in §2 becomes a fixture in `scripts/check-recipes.mjs`, checked for balanced braces and unchanged code outside the edits.
3. **`DeviceFields` / `FollowOptions` refactor:** the Create page must look and work the same.
4. **The recipe:** wizard form, preview, Insert. Test by hand in v2 and v3, for each placement in §3.
5. **Docs:**
   - `code-explorer.md`: the new recipe.
   - `components.md`: `deviceCode.tsx` and `DeviceFields`.
   - `workflows.txt`: a new step, *Add a hardware device to an existing Subsystem*.
   - `commands-v3-plan.md`: the recipe table.

## 6. Decisions for you

1. **Which classes:** Subsystems / Mechanisms only (recommended to start), or any class? Devices in RobotContainer or Robot, such as a PowerDistribution, would use the same code. - Only subsystems/mechanisms
2. **New fields after the last field:** use this for the existing field-adding recipes too (recommended), or only for devices? - use this for the existing field-adding recipes too
3. **Field style:** always FormWork's style, `private final TalonFX roller = new TalonFX(…);` (recommended: simpler, and it works beside any style)? Or match the class, declaring `private final TalonFX roller;` and assigning it in the constructor when the class's other devices are written that way? - always formwork style
4. **Configuration with a shared config object:** when the constructor already builds one config and applies it to several motors, FormWork still writes the new device's own config object (recommended: predictable). Reusing the team's object would mean reading which settings it holds, which the light parser can't do reliably. - yes, use your recommendation
