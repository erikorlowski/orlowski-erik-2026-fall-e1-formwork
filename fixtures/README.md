# Code Wizard and command template fixtures

`scripts/check-recipes.mjs` renders the Java that FormWork writes, for Commands v2 and v3, and checks it.
The renders go to `fixtures/out/`, which git ignores.

## Run the checks

The templates live in the Framer project's code files. Export them, then run the checks:

```bash
npx @framer/agent@latest exec -s <session> < scripts/framer-export-code.js   # prints a folder
node scripts/check-recipes.mjs <that folder>
```

It needs Node 22.18 or later, which runs TypeScript directly. It exits with an error if something fails.

What it does:

- Builds a small robot project for each style: Intake and Elevator subsystems and a RobotContainer.
- Applies every Code Wizard recipe to it, at the kind of line where the wizard offers that recipe, one after another, the way **Insert** does.
- Adds what the Create pages write: Command classes of every v3 shape, a subsystem with a factory of every shape, a Trigger, and the v3 `stop()` default command.
- Adds `DeviceMethods`: every Device method (`deviceMethods.tsx`) of every catalog device, with example arguments. If a device in the catalog has no Device methods, the check fails.
- Adds hardware devices: `AllDevices` has every device in `seed/catalog.json` with its example settings, and `Lift` has followers of each kind. The **Hardware device** recipe adds devices to Intake, Elevator and (v3) Shooter.
- Tries the Hardware device recipe on the constructor styles of `existing-class-devices-plan.md` §2 (checks only, not written out: they use classes of their own). It checks where the code goes, and that every line already in the File is still there, in order.
- Checks every File:
  - braces balance;
  - the class still reads;
  - every v3 `while` loop has a `coroutine.yield()` (or a wait or await);
  - nothing is imported twice;
  - no v2 imports appear in v3 code, and no v3 imports in v2 code.
- Writes the projects to `fixtures/out/robot-v2` and `fixtures/out/robot-v3`.

## Compile them (by hand, each season)

The checks above don't compile the Java. To find out whether WPILib really has the classes and methods FormWork writes:

1. In VS Code, run **WPILib: Create a new project**: a command-based Java project for the current year.
2. Add the Phoenix 6 and REVLib vendor libraries.
3. Copy `src/` from `fixtures/out/robot-v2` (or `robot-v3`) over the new project's `src/`.
4. Run `./gradlew compileJava`.

In 2027, the v3 build also runs WPILib's compiler plugin, which reports loops that have no yield.

Fix any errors in the Framer code files:

- `javaImports.tsx` for packages.
- `commandTemplates.tsx` or `codeRecipes.tsx` for code.

Then export and run the checks again. These were written against WPILib 2027 alpha 8. Check them at Beta 1 (they're marked in those files):

- Coroutine's package.
- The v3 controller class and its button names.
- The v2 2027 Trigger and controller packages.

And the motor followers (motor-followers-plan.md §2), against the 2027 vendor libraries:

- Whether a TalonFX follower must be on the same CAN bus as its leader (FormWork warns; make it an error if so).
- Whether a TalonFX or SPARK follower stops following when it's sent another request, such as stopMotor().
- The package of PWMSparkMax / PWMMotorController in WPILib 2027 (addFollower).
- Device methods (device-methods-plan.md §9): the REVLib version of `setThrottle`, `setSetpoint` and `Signal.get()`; the WPILib `Color` constant names and `org.wpilib.util.Color`; Pigeon2's `getRotation2d()` returning `org.wpilib.math.geometry.Rotation2d`; `PWMSparkMax`'s class and `setThrottle` / `getThrottle`.
- `Follower(int, MotorAlignmentValue)` (Phoenix 6) and `SparkBaseConfig.follow(SparkBase, boolean)` (REVLib) are unchanged.
