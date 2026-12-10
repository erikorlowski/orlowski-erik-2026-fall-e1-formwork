Add additional info to AI tools
    What versions of library to use
    What to do if additional context is needed
    How to look at 3rd party and WPIlib APIs
    Consider an easy way for an admin to update the boiler plate prompt
    Have it link to resources (e.g. how do I zero my swerve modules)

Confirm hardware devices are using 2027 libraries (multiple CAN busses)

If a folder is created, you need to refresh to see it

No longer used in Framer, consider deleting:
- CMS collections: Computers, Folders, Files, Projects and Team. Team has a "Password Hash" field, which shouldn't stay around.
- Keep Hardware Device, Device Parameter and Common Class: they're still where you edit the catalog before re-seeding.
- Possibly unused: the canvas Text Input component. Home now uses Text Field, so check whether anything else uses it.

Add PID configurations
Add tuneables
Add core Java recipes
Add encoder selection
Add command compositions
Add Thrifty motors
Add Opmode wizard

Feature ideas for beginner programmers (brainstorm, not yet planned)
Starred (*) ideas look like the best value for the effort.

Understanding the code
    * Explain on hover: hovering a WPILib or vendor call (setControl, whileTrue, run...) shows a one-sentence explanation and a docs link, from the same catalog the Code Wizard uses
    * "What does this file do?" button: a plain-language tour of the open File (its devices, commands, what runs when), with Location Links, using Ask AI
    Robot map: a diagram of the project: Subsystems/Mechanisms, their devices, the commands that use them and the buttons that run them, each box opening its File
    Glossary panel: subsystem, command, trigger, default command, follower, PID, feedforward, setpoint, CAN ID... each with a short example from the team's own code when there is one
    Beginner / advanced mode: beginner hides rarely used options (Motion Magic, coroutine forks, custom constructor arguments) and adds more explanation text

Finding mistakes before the robot does
    * Project health check: a list of likely problems, each with a Fix button where possible:
        the same CAN ID (on the same bus) or PWM/DIO port used twice
        a motor driven from two Subsystems, or a device created inside periodic() or a command
        a command that uses a Subsystem without requiring it
        Thread.sleep or while loops in periodic() / commands (freezes the robot)
        comparing doubles with ==, or a motor with no current limit
        a Subsystem never created in RobotContainer, a binding to a command that's never used
    * Build error helper: paste the Gradle / VS Code build output; FormWork links each error to its line and explains it in plain language (AI, or a list of common errors without AI)
    Vendordep check: read vendordeps/*.json and warn when a device in the code needs a vendor library that isn't installed, or the versions don't match the catalog's year
    RioLog / Driver Station message helper: explain common runtime messages (CAN timeouts, "Loop time overrun", "Output not updated often enough", brownouts)

Hardware and wiring
    * Device table: every device in the project with its type, CAN ID / port, bus and the File it's in, sortable, with duplicates highlighted; printable / exportable for the electrical team
    Move numbers to Constants: a Code Wizard recipe that moves a CAN ID, port or gain into Constants.java (or a nested constants class) and replaces it with the name
    Safe defaults on new motors: current limits and brake/coast mode on by default in Create Subsystem, with an explanation of why
    *** Soft limits / limit switch recipe for elevators and arms

Controls and tuning
    *** Tunable values: a recipe that puts a gain or setpoint on the dashboard (SmartDashboard / NetworkTables) so it can be changed while the robot runs, and a reminder to copy the final value back into the code
    *** PID / feedforward guide: what kP, kI, kD, kS, kV, kG do, the order to tune them in, links to SysId; warn when gains are all 0
    ** Units helper: suggest WPILib units (Seconds.of, Rotations, Meters) and conversion factors (gear ratio, wheel size) when creating a device
    ** Simulation recipe: add WPILib simulation for a simple mechanism (flywheel, elevator, arm) so code can be tried without a robot

Driver controls
    * Controller map: a picture of the Xbox/PS controller showing what each button does (read from the bindings in the code), with conflicts (two commands on one button) marked; printable for the drive team
    Joystick deadband and squaring recipe for driving

Autonomous
    ** Auto chooser recipe: a SendableChooser (or AutoChooser) with the team's autos, set up in RobotContainer
    Simple auto builder: put commands in order ("drive 2 m, raise elevator, shoot") and FormWork writes the sequence
    ** PathPlanner / Choreo setup guide and named-command registration recipe

Logging and dashboards
    ** Telemetry recipe: log a value (position, current, sensor state) with Epilogue (@Logged) or SmartDashboard, chosen from a device's Read methods
    "Why isn't my mechanism moving?" checklist: enabled? command scheduled? default command overriding it? follower? inverted? current limit? CAN ID right?

Project and team
    * Save points (Git for beginners): a Save point button that commits with a message, a list of earlier save points, see what changed, and go back to one; warn before deploying with unsaved changes
    What changed since last meeting: list of Files changed (from Git), so the next student can catch up
    Rename across files: renaming a Subsystem, method or command factory updates every File that uses it
    Notes for mentors / students: comments on a line of code, kept in Convex with the Project (not in the code), to review later
    ** Guided first project: a step-by-step tutorial that builds a working intake (Create Subsystem, add a motor, a command factory, a button binding), checking each step
    Season checklist: update WPILib and vendor libraries for the new year, set the team number, re-check CAN IDs
