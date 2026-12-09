# Plan: recipes for calling hardware device methods

Status: built 2026-12-09, with the decisions in §8 and the API corrections in §9.

## 1. Goal

Inside a Subsystem / Mechanism method, teams often need one call on one of the class's devices: run a motor at a voltage, go to a position, read an encoder, zero a gyro, fire a solenoid. Each vendor writes these differently:

- **TalonFX:** `motor.setControl(voltageRequest.withOutput(6))`
- **SparkMax:** `motor.setVoltage(6)`
- **PWMSparkMax:** `motor.set(0.5)`
- **CANcoder:** a read is `encoder.getAbsolutePosition().getValueAsDouble()`
- **DutyCycleEncoder:** a read is `encoder.get()`

Goal: a Code Wizard recipe, **Device method**. The team picks one of the class's devices, then what to do with it, each choice with a one-sentence explanation. FormWork writes the vendor's call, at the line, as one change with one Undo.

This replaces the **Set motor output** row in `commands-v3-plan.md` §4.5, which was planned but never built, and widens it to every device in the catalog.

## 2. Where it's offered

- **The line:** inside a method's body, including a lambda inside a method:
  - `run(() -> …)`, `runOnce(() -> …)`, v2 `Commands.run(...)`;
  - v3 `runRepeatedly(() -> …)`;
  - a v3 coroutine, `run(coroutine -> { … })`.

  That's where most motor calls end up, inside a command factory. Today's outline already tells these places apart (`scope.kind` is `"method"`, or `"lambda"` with its `member`).
- **Not offered:**
  - in a constructor: setup belongs to the Hardware device recipe;
  - in the class body;
  - when the class has no field of a device type the recipe knows.

## 3. What the team sees

Like **Coroutine methods**: one recipe, then choices.

1. **Device:** the class's fields of a known device type, e.g. `roller (TalonFX)`, `pivotEncoder (CANcoder)`.
2. **Method:** what that device can do, grouped, each with one sentence:
   - **Drive** (motors): percent output, voltage, go to a position, run at a velocity, Motion Magic (TalonFX), stop.
   - **Read:** position, velocity, current, a switch's state, a gyro's yaw, pressure…
   - **Reset:** set the encoder position, zero the yaw.
   - **Other:** solenoid forward / reverse / off / toggle, compressor on / off.
3. **The method's arguments:** each one is a field with its units in the hint, e.g. "Volts, −12 to 12" or "Rotations of the motor shaft". The drop-down offers:
   - the enclosing method's parameters of a fitting type, e.g. `speed` in `setSpeed(double speed)`;
   - in a lambda, effectively-final locals only. This is the same rule as the factory `suppliers` today.

   The team can also type a value.
4. **For a read: use it as**
   - **A variable:** `double position = pivotEncoder.getAbsolutePosition().getValueAsDouble();` The name defaults from the method and must be free in the method.
   - **Return it:** `return …;` Offered only when the enclosing method returns a matching type (`double`, `boolean`) and has no return statement yet.

**Warnings, which don't block Insert:**

- **A follower:** Drive methods on a motor that follows another aren't offered, with a note. Commanding a follower directly can end its following, and the leader drives it. Followers are found as in `followersIn` (Hardware device recipe).
- **Closed loop with no gains:** Go to a position or Run at a velocity on a TalonFX with no `Slot0` gains in the File, or a SparkMax with no `closedLoop` setting, says it needs PID gains. The motor won't move without them. The PID setup recipe (`commands-v3-plan.md` §4.5) is where to add them.
- **Drive in a method called once:** no warning. TalonFX and SparkMax keep the last request, and in WPILib 2027 motor safety is off by default for PWM controllers (§9).

## 4. The methods, per device (first set)

Each is checked against the 2027 vendor docs before it's built (§7). Reads return a plain `double` or `boolean`, with the unit in a comment.

| Device | Drive / act | Read | Reset |
|---|---|---|---|
| **TalonFX** (Phoenix 6) | percent `setControl(dutyCycle.withOutput(x))`; voltage `VoltageOut`; position `PositionVoltage`; velocity `VelocityVoltage`; Motion Magic `MotionMagicVoltage`; `stopMotor()` | `getPosition()`, `getVelocity()`, `getStatorCurrent()`, `getSupplyCurrent()`, `getMotorVoltage()`, each `.getValueAsDouble()` (rotations, rotations/s, amps, volts) | `setPosition(x)` |
| **SparkMax** (REVLib) | `set(x)`; `setVoltage(v)`; position / velocity with `getClosedLoopController().setSetpoint(x, ControlType.kPosition / kVelocity)` (REVLib 2026 renamed `setReference`; to check); `stopMotor()` | `getEncoder().getPosition()`, `getEncoder().getVelocity()` (rotations, RPM, unless conversion factors are set), `getOutputCurrent()`, `getBusVoltage()` | `getEncoder().setPosition(x)` |
| **PWMSparkMax** | `set(x)`, `setVoltage(v)`, `stopMotor()` | — | — |
| **CANcoder** | — | `getAbsolutePosition()`, `getPosition()`, `getVelocity()` (rotations, rotations/s) | `setPosition(x)` |
| **Pigeon2** | — | `getYaw()` (degrees), `getRotation2d()`, `getAngularVelocityZWorld()` | `setYaw(x)`, `reset()` |
| **DigitalInput** | — | `get()`. The hint says that most beam breaks and limit switches read `false` when triggered | — |
| **DutyCycleEncoder** | — | `get()` (the range set in its constructor), `isConnected()` | — |
| **DoubleSolenoid** | `set(Value.kForward / kReverse / kOff)`, `toggle()` | `get()` | — |
| **Compressor** | `enableDigital()`, `enableAnalog(min, max)`, `disable()` | `getPressure()`, `isEnabled()`, `getCurrent()` | — |
| **AddressableLED** | a solid color: `LEDPattern.solid(Color.kRed).applyTo(buffer)` then `setData(buffer)`. This needs an `AddressableLEDBuffer` field: the recipe adds one if the class has none, and it must be the strip's length | — | — |
| **PowerDistribution** | `clearStickyFaults()` | `getVoltage()`, `getTotalCurrent()`, `getCurrent(channel)` | — |

**TalonFX control requests:** CTRE recommends making each request once, as a field, and updating it with `withX(...)`, rather than `new VoltageOut(v)` on every call, which allocates every loop.

- The recipe reuses a field of that request type if the class has one, e.g. `private final VoltageOut voltageRequest = new VoltageOut(0);`.
- Otherwise it adds one. It goes after the last field (as the other recipes do now), in the same change.

## 5. How it's built

### 5.1 The method list: `deviceMethods.tsx`, pure code

The list goes in a new pure file next to `deviceCode.tsx`, keyed by device class like `CONFIG_RECIPES` and `FOLLOWABLE`. Each entry has:

- `id`, `group`, `label` (e.g. "Set voltage"), `hint` (one sentence);
- `args`: name, Java type, units hint, example;
- `returns`: `"void"`, `"double"` or `"boolean"`, plus the unit;
- `call(field, args)`: the Java for the call;
- `needs`:
  - a request field (TalonFX), e.g. `{ type: "VoltageOut", name: "voltageRequest", init: "new VoltageOut(0)" }`;
  - for AddressableLED, a buffer field;
- `motorOnly` / `closedLoop`: flags for the warnings.

`scripts/check-recipes.mjs` writes every method of every device into a fixture class. That class goes into the hand compile step (`fixtures/README.md`), so a wrong method name shows up when the fixtures are compiled against the season's libraries.

**Decision for you (§8, question 1):** keep the list in code, or put it in the catalog (Convex and `seed/catalog.json`) next to Device Parameters.

### 5.2 The recipe in `codeRecipes.tsx`

`deviceMethod`, with ordinary recipe fields: `device`, `method`, `arg1`…`argN`, `use` and `name`. Fields appear as the choices are made. This is the Coroutine methods pattern, so no new editor kind is needed.

- **`fits`:** in a Subsystem / Mechanism; `scope.kind` is `"method"`, or `"lambda"` with a member that's a method; and the class has at least one field whose type is in the list.
- **`render`:**
  - **The call itself:** the call line, or the variable / return line for a read.
  - **Fields it needs:** request or buffer fields go in `newFields`. This uses the field placement the Hardware device recipe added.
  - **Imports:** come from the names in the code. Add to `DEVICE_IMPORTS` in `javaImports.tsx`: `DutyCycleOut`, `VoltageOut`, `PositionVoltage`, `VelocityVoltage`, `MotionMagicVoltage` (`com.ctre.phoenix6.controls`); `ControlType` (REVLib); `DoubleSolenoid.Value`; `LEDPattern`, `Color`, `AddressableLEDBuffer` (WPILib 2027 packages, to check).
- **Empty arguments:** they don't block Insert. They become a placeholder that compiles plus a TODO, e.g. `0 /* TODO: volts */`, as today's recipes do.
- **Names:** a variable name that's taken in the method gets a number, using the same search through the member's text as the config variable in the Hardware device recipe.

### 5.3 "Is at target" uses the same list

**Is at target** has its own copy of the position reads today: TalonFX, SparkMax, CANcoder and DutyCycleEncoder. It moves to the list's Read › Position entries, so there's one place to fix a method name.

## 6. Checks

- **Pure-code check:** every entry renders a call that passes `checkFile` (braces, imports, no duplicates). Every device class in `seed/catalog.json` that has a Drive or Read method has at least one entry, so a device added to the catalog without methods is reported.
- **Recipe tries:**
  - a TalonFX voltage call in a v2 `run(() -> …)` and in a v3 `runRepeatedly`;
  - a SparkMax position in a coroutine;
  - a CANcoder read returned from a `double` method;
  - a Pigeon2 yaw into a variable whose name is taken (it gets a number);
  - a request field that exists already (reused, not added twice);
  - a follower (no Drive methods offered);
  - a constructor and the class body (not offered).
- **Compile fixture:** `DeviceMethods.java`, every method of every device, for the hand compile step.

## 7. To check against the 2027 libraries before building

1. REVLib: `SparkClosedLoopController.setSetpoint` vs `setReference`, and the `ControlType` package.
2. Phoenix 6 2027: whether the `withX` names have changed (`withOutput`, `withPosition`, `withVelocity`), and whether `getValueAsDouble()` is still the plain-number read.
3. WPILib 2027 packages: `LEDPattern`, `Color`, `AddressableLEDBuffer`, `DoubleSolenoid.Value`; whether PWM motor safety is on by default.
4. Pigeon2: `getRotation2d()` in 2027 (WPILib's geometry package moved to `org.wpilib`).

These go into the Beta 1 list in `fixtures/README.md`.

## 8. Decisions for you

1. **Where the method list lives:** - Live in the code
   - **In code** (`deviceMethods.tsx`; recommended). Each entry can carry logic, such as TalonFX request fields or the LED buffer, and the repo checks and compile step test it.
   - **In the catalog** (a `deviceMethods` table in Convex and `seed/catalog.json`), edited like Device Parameters. That's easier to add to without a code change, but templates with logic are harder to express there, and a wrong entry reaches teams before any check runs.
2. **TalonFX requests:** reuse or add a request field (recommended, CTRE's advice), or write `new VoltageOut(v)` inline (simpler code, an allocation every loop)? - reuse the field when possible
3. **Reads:** offer **A variable** and **Return it** (recommended), or only a variable? - offer a variable and to return it
4. **Followers:** hide Drive methods on followers (recommended), or show them with a warning? - hide the drive methods on followers
5. **The first set:** all eleven catalog devices as in §4 (recommended), or motors and encoders first (TalonFX, SparkMax, PWMSparkMax, CANcoder, DutyCycleEncoder) and the rest later? - do it for all devices

## 9. What the 2027 docs changed (checked 2026-12-09)

Checked against Phoenix 6 26.3.1, the REVLib codedocs and allwpilib `main`. These replace the calls in §4 where they differ:

- **SparkMax (REVLib):**
  - Percent output is `setThrottle(x)`; `set(double)` is gone.
  - Closed loop is `getClosedLoopController().setSetpoint(x, ControlType.kPosition)`, with `ControlType` from `com.revrobotics.spark.SparkLowLevel`.
  - Reads (`getEncoder().getPosition()`, `getOutputCurrent()`…) return a `Signal<Double>`, read with `.get()`.
  - The codedocs show no version number, so this is checked again at Beta 1.
- **PWM motor controllers (WPILib 2027):**
  - Output is `setThrottle(x)`, and `getThrottle()` reads it.
  - `stopMotor()` is protected, so **Stop** writes `setThrottle(0)`. FormWork's v3 `stop()` command (Create Mechanism, Hardware device) now does the same for PWM motors; it used to write `stopMotor()`, which wouldn't compile.
  - Motor safety is off by default, so the PWM warning in §3 was dropped.
  - `PWMSparkMax` itself isn't in allwpilib `main`, so its package (`org.wpilib.drivers.motor`) is still a Beta 1 check.
- **WPILib 2027 constants:**
  - `DoubleSolenoid.Value` is `FORWARD` / `REVERSE` / `OFF`.
  - `Color` is `org.wpilib.util.Color`, with `Color.RED`…
  - `LEDPattern` and `AddressableLEDBuffer` are in `org.wpilib.hardware.led`.
- **Pigeon2:** `getRotation2d()` returns WPILib's `Rotation2d`. FormWork imports `org.wpilib.math.geometry.Rotation2d`, to check with Phoenix 6 2027.
- **TalonFX, CANcoder, Pigeon2:** the calls in §4 are as listed (`withOutput` / `withPosition` / `withVelocity`, `getValueAsDouble()`).
