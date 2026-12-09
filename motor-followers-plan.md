# Plan: motor followers in Create Subsystem / Create Mechanism

Status: built 2026-12-09, with the decisions in §8. The three checks in §2 are still open (also listed in `fixtures/README.md`).

## 1. Goal

Many mechanisms drive one shaft with two (or more) motors: an elevator with a motor on each side, a shooter with two flywheels, a two-motor arm. The robot code commands one motor (the **leader**), and the others (**followers**) copy its output, spinning the same way or the opposite way.

Today a team can add both motors on Create Subsystem / Create Mechanism, but FormWork writes them as two independent motors. The team has to know each vendor's follower API and write it by hand.

After this change, a motor's card on the Create page has a **Follows** option. FormWork writes the vendor's follower code in the constructor, and leaves followers out of the code that commands motors.

The page works the same for Commands v2 and v3: follower code depends on the vendor library, not on the command style.

## 2. What each library does (checked 2026-12-09)

| Device | Leader / follower code | Opposite direction | Source |
|---|---|---|---|
| **TalonFX** (Phoenix 6, Javadoc 26.3.1) | On the follower: `follower.setControl(new Follower(leader.getDeviceID(), MotorAlignmentValue.Aligned));` | `MotorAlignmentValue.Opposed`: the follower's invert is set opposite to the leader's configured invert | `com.ctre.phoenix6.controls.Follower` (only constructor: `Follower(int LeaderID, MotorAlignmentValue MotorAlignment)`), `com.ctre.phoenix6.signals.MotorAlignmentValue` (`Aligned`, `Opposed`) |
| **SparkMax** (REVLib, current codedocs) | In the follower's config: `config.follow(leader, invert)`, applied with `follower.configure(config, ResetMode.kResetSafeParameters, PersistMode.kPersistParameters)` | `invert = true` ("output opposite of the leader") | `com.revrobotics.spark.config.SparkBaseConfig.follow(SparkBase leader, boolean invert)` (also `follow(int leaderCanId, boolean invert)`); `com.revrobotics.ResetMode` / `PersistMode` |
| **PWMSparkMax** (WPILib, API 2026.2.2) | On the leader: `leader.addFollower(follower);` | The follower's own `setInverted(...)`: inverted when exactly one of "the leader is inverted" and "spins opposite" is true | `PWMMotorController.addFollower(PWMMotorController follower)` |

These details from the docs affect the design:

- **TalonFX:** the follower takes its direction from the leader's invert plus the alignment. Since Phoenix 6 2026, it also takes the leader's coast/brake. So a follower's own **Inverted** setting doesn't apply, and its **Neutral Mode** isn't needed.
- **SparkMax:** "`inverted(boolean)` has no effect if the controller is a follower. To invert a follower, see the follow() method." "Settings changed on the leader do not affect the follower", so the follower still needs its own current limit and idle mode.
- **Same kind only:** a TalonFX follows a TalonFX, and a SPARK follows a CAN SPARK. REV: "Following anything other than a CAN-enabled SPARK is not officially supported." A PWMSparkMax follows another PWM controller. FormWork will only offer leaders of the same device type.

**To check before shipping:** none of these were confirmed in the docs read.

1. Whether a TalonFX follower must be on the same CAN bus as its leader.
2. Whether a TalonFX or SPARK follower stops following once it's sent another request, such as `stopMotor()` or `set()`.
3. The package of `PWMMotorController` / `PWMSparkMax` in WPILib 2027.

Mark them like the other Beta 1 checks in `fixtures/README.md`.

## 3. The form

**Where the option goes: on the follower's card (recommended).** Every motor card (TalonFX, SparkMax, PWMSparkMax) gets a section under its settings:

```
☐ Follows another motor
   Leader      [ leftMotor (TalonFX) ▾ ]        ← only motors of the same type on this form that aren't followers themselves
   ☐ Spins opposite to the leader              ← e.g. motors facing each other across an elevator
```

This matches every vendor API, where the follower is told which motor to follow. It also handles one leader with several followers naturally. The alternative was an **Add follower** button on the leader's card that creates a linked card. That would hide the follower's own settings (CAN ID, current limit), which it still needs.

**While a card is a follower:**

- **Hidden settings:** parameters that don't apply to a follower are hidden, with a short note, so there's no setting that silently does nothing:
  - TalonFX: **Inverted** and **Neutral Mode** ("Set by the leader and Spins opposite").
  - SparkMax: **Inverted** ("Set by Spins opposite").
  - CAN ID, CAN bus and current limits stay.
- **Card title:** "TalonFX · rightMotor · follows leftMotor".
- **Leader drop-down:** if no other motor of the same type is on the form, it shows "Add another TalonFX first".

**Removing or changing the leader:** if the leader is removed, or its type changes, its followers' **Leader** is cleared and shows an error, as a missing device type does today. Renaming the leader needs nothing, because a follower points at the leader's draft id, not its name.

## 4. Data and checks

`javaGenerator.tsx` / `createStore.tsx`:

- **The draft:** `DeviceDraft` gains `follows: { enabled: boolean; leaderId: string; opposed: boolean }`, off by default. Store actions: `setFollows(deviceId, patch)`. `removeDevice` and `setDeviceType` clear the followers of a device that's removed or changes type.
- **Checks in `validate()`:**
  - **Leader** is required when the box is checked. The leader must still exist, be the same device type, and not be a follower itself: no chains, and no following itself.
  - A warning, not an error, if a TalonFX follower's CAN Bus value differs from its leader's. Make it an error once the same-bus rule (§2, check 1) is confirmed.
- **Which devices can follow:** a map in code, next to `CONFIG_RECIPES`, keyed by device class. It lists the follower code, the opposite-direction flag, and the parameters a follower hides. It covers TalonFX, SparkMax and PWMSparkMax, and adding a vendor later is one entry.
  - A CMS field on Hardware Device would let the catalog say this instead. That isn't needed while only three devices can follow.

## 5. The code it writes

**Field line:** the follower's field line gets a comment saying what it follows, for readers and for Ask AI:

```java
private final TalonFX leftMotor = new TalonFX(12, new CANBus(CANPort.CAN_S0));
private final TalonFX rightMotor = new TalonFX(13, new CANBus(CANPort.CAN_S0)); // Follows leftMotor
```

**Constructor:** the follower's setup goes in the constructor after the leader's own setup, so the leader is configured first:

```java
// rightMotor
rightMotor.setControl(new Follower(leftMotor.getDeviceID(), MotorAlignmentValue.Opposed));
```

```java
// rightMotor
SparkMaxConfig rightMotorConfig = new SparkMaxConfig();
rightMotorConfig.smartCurrentLimit(40);
rightMotorConfig.follow(leftMotor, true); // Spins opposite to leftMotor
rightMotor.configure(rightMotorConfig, ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);
```

```java
// leftMotor drives rightMotor too
leftMotor.addFollower(rightMotor);
rightMotor.setInverted(true); // Spins opposite to leftMotor
```

- **TalonFX:** uses `leftMotor.getDeviceID()`, not the number, so changing the leader's ID in one place is enough.
- **SparkMax:** the `follow(...)` line joins the follower's existing config block, through the `CONFIG_RECIPES` path. A follower with no other settings still gets a config block for it.
- **Imports:** add `Follower` (`com.ctre.phoenix6.controls.Follower`) and `MotorAlignmentValue` (`com.ctre.phoenix6.signals.MotorAlignmentValue`) to `DEVICE_IMPORTS` in `javaImports.tsx`. The SparkMax imports are already there.

**Leaving followers out of motor commands:**

- **v3 `stop()`:** `motorFields()`, which feeds the default command (Stop when idle), skips followers. Its `stopMotor()` call would command the follower directly, and may end the following (§2, check 2). Stopping the leader stops the followers.
- **Stop when idle on v3:** shown only when there's at least one leader or unlinked motor. This is unchanged in practice, because a follower always has a leader on the form.
- **Code Wizard:** no change needed. Its recipes no longer pick motors since the Command factory recipe was removed.

**Moving it into pure code:** the follower code goes in a pure function, `followerLines(...)` in `commandTemplates.tsx` or a small new pure file. That way `scripts/check-recipes.mjs` can test it without the catalog.

## 6. Checks and docs

- **`scripts/check-recipes.mjs`:** add a fixture subsystem with two TalonFX motors (one follower, Opposed), two SparkMax (one follower), and two PWMSparkMax (one follower, opposite). Write it for v2 and v3, and include the v3 `stop()`, which must not stop followers. It runs the usual checks: imports, no duplicate imports, braces. It also checks that no follower appears in `stop()`.
- **`fixtures/README.md`:** add the three open checks from §2 to the Beta 1 list. Compile the fixture with Phoenix 6, REVLib and WPILib 2027 in the hand compile step.
- **Docs:**
  - `components.md`: Hardware Device Editor, Follows section.
  - `workflows.txt`: the Create Subsystem workflow, adding a follower.
  - `code-explorer.md`: nothing.

## 7. Work, in order

1. Write the pure follower code and its checks, with a fixture for each vendor.
2. Add the draft field, store actions and validation (`createStore.tsx`, `javaGenerator.tsx`), plus generation and the `motorFields` change.
3. Build the Follows section on the device card (`CreateFormParts.tsx`): hidden parameters, card title, leader drop-down.
4. Add the imports (`javaImports.tsx`).
5. Update the docs and the Beta 1 checks.
6. Test by hand on Create Subsystem (v2) and Create Mechanism (v3) for each vendor, then compile the fixtures with the vendor libraries.

## 8. Decisions for you

1. **Follows on the follower's card** (recommended) or an **Add follower** button on the leader's card? - I want the first option
2. **Hide** a follower's Inverted (and TalonFX Neutral Mode) settings (recommended), or show them with a note that they're ignored? - Yes, hide this option
3. **PWMSparkMax followers:** include them (recommended; the code is small), or only the CAN motors? - yes, include PWMSparkMax
4. **More than two motors**, such as three followers on one leader: the design allows it already. Is that wanted, or should it stay one follower per leader for simplicity? - Yes, allow more than two motors
