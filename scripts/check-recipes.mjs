// Checks the Code Wizard recipes and the command templates (commands-v3-plan.md §4.7).
//
// The templates live in Framer code files. Export them first (they're plain TypeScript, no Framer imports):
//
//   npx @framer/agent@latest exec -s <session> < scripts/framer-export-code.js     # prints a folder
//   node scripts/check-recipes.mjs <that folder> [fixtures/out]
//
// For Commands v2 and v3, this:
// 1. renders every command template (Create pages, including a method made a command factory) and every Code Wizard recipe into a small robot
//    project (Intake and Elevator subsystems, a RobotContainer and a few Commands), applying the
//    recipes one after another the way the wizard inserts them;
// 2. checks each result (and each recipe with its fields left empty, which must still insert): braces balance, the class still reads, every v3 loop yields, nothing is
//    imported twice, and each recipe changed the File;
// 3. writes the projects' Java files to <out>/robot-v2 and <out>/robot-v3.
//
// To compile them, copy src/ from each into a new WPILib 2027 command-based project (VS Code:
// "WPILib: Create a new project"; add Phoenix 6 and REVLib), and run ./gradlew compileJava. The v3
// build also runs WPILib's compiler plugin, which reports loops without a yield.
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"

const [source, outDir = "fixtures/out"] = process.argv.slice(2)
if (!source) {
    console.error("usage: node scripts/check-recipes.mjs <folder with the exported .tsx files> [out folder]")
    process.exit(1)
}

// Node runs TypeScript by stripping its types, but not .tsx: copy the pure modules as .ts
const MODULES = ["javaImports", "commandTemplates", "javaOutline", "methodDraft", "codeRecipes"]
const work = fs.mkdtempSync(path.join(os.tmpdir(), "formwork-recipes-"))
for (const name of MODULES) {
    const file = path.join(source, `${name}.tsx`)
    if (!fs.existsSync(file)) throw new Error(`Missing ${file}`)
    const text = fs.readFileSync(file, "utf8").replace(/from "\.\/(\w+)\.tsx"/g, 'from "./$1.ts"')
    fs.writeFileSync(path.join(work, `${name}.ts`), text)
}
const load = (name) => import(pathToFileURL(path.join(work, `${name}.ts`)).href)
const imports = await load("javaImports")
const templates = await load("commandTemplates")
const outline = await load("javaOutline")
const recipes = await load("codeRecipes")

let failures = 0
const fail = (where, message) => {
    failures++
    console.error(`  ✗ ${where}: ${message}`)
}

/** The checks every File passes. */
function checkFile(where, text, commands) {
    const o = outline.outlineOf(text)
    const lines = text.split("\n").length
    if ((o.depthAt[lines - 1] ?? 0) !== 0) fail(where, `braces don't balance (depth ${o.depthAt[lines - 1]} at the end)`)
    if (!o.className) fail(where, "no class found")
    if (commands === "v3" && !templates.loopsYield(text)) fail(where, "a while loop with no coroutine.yield(), wait or await")
    const seen = new Set()
    for (const line of text.split("\n")) {
        const m = line.match(/^\s*import\s+(.+);/)
        if (!m) continue
        if (seen.has(m[1])) fail(where, `imported twice: ${m[1]}`)
        seen.add(m[1])
    }
    if (commands === "v3" && /org\.wpilib\.command2|wpilibj2/.test(text)) fail(where, "a v2 import in v3 code")
    if (commands === "v2" && /org\.wpilib\.command3/.test(text)) fail(where, "a v3 import in v2 code")
    return o
}

/* ---------- The starting project, per style ---------- */

function startingProject(commands) {
    const v3 = commands === "v3"
    const style = { commands, packageRoot: "org.wpilib" }
    const sub = (name, extra) => {
        const body = [
            v3 ? `public class ${name} implements Mechanism {` : `public class ${name} extends SubsystemBase {`,
            `    private final TalonFX roller = new TalonFX(new CANBus(CANPort.CAN_S0), 12);`,
            `    private final DigitalInput beamBreak = new DigitalInput(0);`,
            "",
            `    public ${name}() {`,
            "    }",
            "",
            "    public void setSpeed(double speed) {",
            "        roller.set(speed);",
            "    }",
            "",
            "    public void stop() {",
            "        roller.stopMotor();",
            "    }",
            "",
            "    public boolean hasGamePiece() {",
            "        return !beamBreak.get();",
            "    }",
            ...extra,
            "}",
        ]
        return imports.assemble("frc.robot.subsystems", imports.importsFor(body.join("\n"), "frc.robot.subsystems", name, style), body)
    }
    const factory = (name, display) =>
        templates.factoryMethod({ methodName: "setSpeed", params: [{ type: "double", name: "speed" }], factoryName: name, displayName: display, shape: "thenStop", stopMethod: "stop" }, commands)
    const files = {
        "src/main/java/frc/robot/subsystems/Intake.java": sub("Intake", ["", ...templates.factoryMethod({ methodName: "stop", params: [], factoryName: "stopCommand", displayName: "Stop Intake", shape: "once" }, commands)]),
        "src/main/java/frc/robot/subsystems/Elevator.java": sub("Elevator", ["", ...factory("raise", "Raise").map((l) => l.replace("setSpeed(speed)", "setSpeed(0.5)").replace("(double speed)", "()"))]),
    }
    const container = [
        "public class RobotContainer {",
        "    private final Intake intake = new Intake();",
        "    private final Elevator elevator = new Elevator();",
        "",
        "    public RobotContainer() {",
        "        configureBindings();",
        "    }",
        "",
        "    private void configureBindings() {",
        "    }",
        "}",
    ]
    files["src/main/java/frc/robot/RobotContainer.java"] = imports.assemble("frc.robot", ["frc.robot.subsystems.Elevator", "frc.robot.subsystems.Intake"], container)
    return files
}

/* ---------- 1. Command templates (Create pages) ---------- */

function templateFiles(commands) {
    const style = { commands, packageRoot: "org.wpilib" }
    const files = {}
    const add = (pkg, name, body, extra = []) => {
        files[`src/main/java/${pkg.replace(/\./g, "/")}/${name}.java`] = imports.assemble(pkg, imports.importsFor(body.join("\n"), pkg, name, style, extra), body)
    }
    const subs = ["Elevator", "Intake"]
    const extra = subs.map((s) => `frc.robot.subsystems.${s}`)
    if (commands === "v2") add("frc.robot.commands", "ScoreV2", templates.v2CommandClass("ScoreV2", subs), extra)
    else {
        for (const body of ["until", "time", "repeat", "staged"]) {
            const name = `Score${body[0].toUpperCase()}${body.slice(1)}`
            add("frc.robot.commands", name, templates.v3CommandClass({ name, subsystems: subs, displayName: name, body, whenCanceled: body === "staged" }), extra)
        }
        add("frc.robot.commands", "ResetAll", templates.v3CommandClass({ name: "ResetAll", subsystems: [], displayName: "Reset All", body: "time", whenCanceled: false }))
        add("frc.robot.commands", "ScoreImplements", templates.v3ImplementsCommandClass({ name: "ScoreImplements", subsystems: subs, displayName: "Score", body: "until", whenCanceled: false }), extra)
    }
    // A subsystem with a factory of every shape, a Trigger and (v3) a stop() default command
    const shapes = ["once", "loop", "thenStop", "until"]
    const body = [
        commands === "v3" ? "public class Shooter implements Mechanism {" : "public class Shooter extends SubsystemBase {",
        "    private final SparkMax flywheel = new SparkMax(CANPort.CAN_S1, 5, MotorType.kBrushless);",
        ...templates.triggerField("atSpeedTrigger", "this::atSpeed", commands, 0.1),
        "",
        "    public Shooter() {",
        ...(commands === "v3" ? ["        setDefaultCommand(stop());"] : []),
        "    }",
        ...(commands === "v3" ? ["", ...templates.v3StopFactory("Shooter", ["flywheel"])] : []),
        "",
        "    public void spin(double speed, boolean reverse) {",
        "        flywheel.set(reverse ? -speed : speed);",
        "    }",
        "",
        "    public void halt() {",
        "        flywheel.stopMotor();",
        "    }",
        "",
        "    public boolean atSpeed() {",
        "        return true;",
        "    }",
        ...shapes.flatMap((shape) => ["", ...templates.factoryMethod({
            methodName: "spin", params: [{ type: "double", name: "speed" }, { type: "boolean", name: "reverse" }], factoryName: `spin${shape}`, displayName: `Spin ${shape}`,
            shape, stopMethod: "halt", condition: "this::atSpeed", suppliers: shape === "loop" ? ["speed"] : [],
        }, commands)]),
        // Create Subsystem's "Command factory" box: the method itself returns the command
        ...shapes.flatMap((shape) => ["", ...templates.commandFactoryMethod({
            name: `feed${shape}`, access: "public", params: [{ type: "double", name: "speed" }], displayName: `Feed ${shape}`,
            shape, stopMethod: "halt", condition: "this::atSpeed",
        }, commands)]),
        "}",
    ]
    add("frc.robot.subsystems", "Shooter", body)
    // Motor followers (motor-followers-plan.md), as Create Subsystem writes them: two TalonFX followers on one
    // leader (one opposed), a SparkMax follower in its config, and PWM followers of a plain and an inverted leader
    const follow = (spec) => templates.followerLines(spec)
    const rightLift = follow({ deviceClass: "TalonFX", follower: "rightLift", leader: "leftLift", opposed: true })
    const backLift = follow({ deviceClass: "TalonFX", follower: "backLift", leader: "leftLift", opposed: false })
    const rightArm = follow({ deviceClass: "SparkMax", follower: "rightArm", leader: "leftArm", opposed: true, configVar: "rightArmConfig" })
    const rightRoller = follow({ deviceClass: "PWMSparkMax", follower: "rightRoller", leader: "leftRoller", opposed: true, leaderInverted: false })
    const backRoller = follow({ deviceClass: "PWMSparkMax", follower: "backRoller", leader: "invertedRoller", opposed: false, leaderInverted: true })
    const liftBody = [
        commands === "v3" ? "public class Lift implements Mechanism {" : "public class Lift extends SubsystemBase {",
        "    private final TalonFX leftLift = new TalonFX(12, new CANBus(CANPort.CAN_S0));",
        "    private final TalonFX rightLift = new TalonFX(13, new CANBus(CANPort.CAN_S0)); // Follows leftLift",
        "    private final TalonFX backLift = new TalonFX(14, new CANBus(CANPort.CAN_S0)); // Follows leftLift",
        "    private final SparkMax leftArm = new SparkMax(CANPort.CAN_S1, 21, MotorType.kBrushless);",
        "    private final SparkMax rightArm = new SparkMax(CANPort.CAN_S1, 22, MotorType.kBrushless); // Follows leftArm",
        "    private final PWMSparkMax leftRoller = new PWMSparkMax(0);",
        "    private final PWMSparkMax rightRoller = new PWMSparkMax(1); // Follows leftRoller",
        "    private final PWMSparkMax invertedRoller = new PWMSparkMax(2);",
        "    private final PWMSparkMax backRoller = new PWMSparkMax(3); // Follows invertedRoller",
        "",
        "    public Lift() {",
        "        // invertedRoller",
        "        invertedRoller.setInverted(true);",
        "",
        "        // rightLift",
        ...rightLift.lines.map((l) => `        ${l}`),
        "",
        "        // backLift",
        ...backLift.lines.map((l) => `        ${l}`),
        "",
        "        // rightArm",
        "        SparkMaxConfig rightArmConfig = new SparkMaxConfig();",
        "        rightArmConfig.smartCurrentLimit(40);",
        ...rightArm.config.map((l) => `        ${l}`),
        "        rightArm.configure(rightArmConfig, ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);",
        "",
        "        // rightRoller",
        ...rightRoller.lines.map((l) => `        ${l}`),
        "",
        "        // backRoller",
        ...backRoller.lines.map((l) => `        ${l}`),
        ...(commands === "v3" ? ["", "        setDefaultCommand(stop());"] : []),
        "    }",
        // Only the leaders: stopping a leader stops its followers
        ...(commands === "v3" ? ["", ...templates.v3StopFactory("Lift", ["leftLift", "leftArm", "leftRoller", "invertedRoller"])] : []),
        "}",
    ]
    add("frc.robot.subsystems", "Lift", liftBody)
    const lift = files["src/main/java/frc/robot/subsystems/Lift.java"]
    for (const wanted of [
        "rightLift.setControl(new Follower(leftLift.getDeviceID(), MotorAlignmentValue.Opposed));",
        "backLift.setControl(new Follower(leftLift.getDeviceID(), MotorAlignmentValue.Aligned));",
        "rightArmConfig.follow(leftArm, true);",
        "leftRoller.addFollower(rightRoller);",
        "rightRoller.setInverted(true);",
        "invertedRoller.addFollower(backRoller);",
        "backRoller.setInverted(true);",
        "import com.ctre.phoenix6.controls.Follower;",
        "import com.ctre.phoenix6.signals.MotorAlignmentValue;",
    ]) if (!lift.includes(wanted)) fail(`${commands} Lift (followers)`, `missing: ${wanted}`)
    if (commands === "v3") {
        // "Add as a factory" on a mechanism
        const target = startingProject("v3")["src/main/java/frc/robot/subsystems/Intake.java"]
        const factory = templates.v3MechanismFactory({ factoryName: "scoreCoral", displayName: "Score Coral", body: "until", whenCanceled: true })
        const o = outline.outlineOf(target)
        const lines = target.split("\n")
        const before = lines.slice(0, o.classCloseLine - 1)
        const text = [...before, "", ...factory, ...lines.slice(o.classCloseLine - 1)].join("\n")
        const change = imports.importChange(text, "frc.robot.subsystems", imports.importsFor(factory.join("\n"), "frc.robot.subsystems", "Intake", style))
        files["src/main/java/frc/robot/subsystems/IntakeWithFactory.java"] = (change ? text.slice(0, change.from) + change.insert + text.slice(change.to ?? change.from) : text).replace(/\bIntake\b/g, "IntakeWithFactory")
    }
    return files
}

/* ---------- 2. Code Wizard recipes ---------- */

/** Where to try each recipe: File, a line matching this text (the code goes after it), and values to use. */
// The "New method" recipe keeps its method as JSON, as the Create pages' method form edits it
const method = (m) => ({
    method: JSON.stringify({
        id: "m", name: "", returnType: "void", access: "public", params: [], collapsed: false,
        factory: { enabled: false, display: "", shape: "once", stopMethod: "", condition: "", returnTypeBefore: "void" },
        trigger: { enabled: false, name: "" },
        ...m,
        factory: { enabled: false, display: "", shape: "once", stopMethod: "", condition: "", returnTypeBefore: "void", ...(m.factory ?? {}) },
        trigger: { enabled: false, name: "", ...(m.trigger ?? {}) },
    }),
})

const TRIES = [
    // New method: a plain one with parameters, a command factory of every shape, a boolean with a Trigger,
    // one in RobotContainer (no factory or Trigger there), and one Java can't tell from an existing method
    { file: "subsystems/Intake.java", after: /^\s*public boolean hasGamePiece\(\) \{$/, endOfMember: true, recipe: "new-method",
        values: method({ name: "scaledSpeed", returnType: "double", params: [{ id: "p1", name: "scale", type: "double" }, { id: "p2", name: "", type: "" }] }) },
    ...["once", "loop", "thenStop", "until"].map((shape) => ({ file: "subsystems/Intake.java", after: /^\s*public boolean hasGamePiece\(\) \{$/, endOfMember: true, recipe: "new-method",
        values: method({ name: `feed${shape}`, returnType: "Command", params: [{ id: "p1", name: "volts", type: "double" }],
            factory: { enabled: true, shape, stopMethod: "stop", condition: shape === "until" ? "this::hasGamePiece" : "" } }) })),
    { file: "subsystems/Intake.java", after: /^\s*public boolean hasGamePiece\(\) \{$/, endOfMember: true, recipe: "new-method",
        values: method({ name: "isJammed", returnType: "boolean", trigger: { enabled: true, name: "" } }) },
    { file: "RobotContainer.java", after: /^\s*private void configureBindings\(\) \{$/, endOfMember: true, recipe: "new-method",
        values: method({ name: "configureAutos", access: "private" }) },
    { file: "subsystems/Intake.java", after: /^\s*public boolean hasGamePiece\(\) \{$/, endOfMember: true, recipe: "new-method",
        values: method({ name: "hasGamePiece", returnType: "boolean" }), expectErrors: ["name"] },
    // A command factory outside a Subsystem / Mechanism runs on one of its fields: intake.run(…), intake::stop
    ...["once", "loop", "thenStop", "until"].map((shape) => ({ file: "RobotContainer.java", after: /^\s*private void configureBindings\(\) \{$/, endOfMember: true, recipe: "new-method",
        values: method({ name: `intake${shape}`, returnType: "Command",
            factory: { enabled: true, on: "intake", shape, stopMethod: "stop", condition: shape === "until" ? "intake::hasGamePiece" : "" } }) })),
    { file: "RobotContainer.java", after: /^\s*private void configureBindings\(\) \{$/, endOfMember: true, recipe: "new-method",
        values: method({ name: "noTarget", returnType: "Command", factory: { enabled: true, on: "" } }), expectErrors: ["factory.on"] },
    // A factory the sequence below uses (factories are made with New method)
    { file: "subsystems/Intake.java", after: /^\s*public boolean hasGamePiece\(\) \{$/, endOfMember: true, recipe: "new-method",
        values: method({ name: "runOnceOnly", returnType: "Command", factory: { enabled: true, shape: "once" } }) },
    { file: "subsystems/Intake.java", after: /^\s*private final DigitalInput/, recipe: "trigger-from-sensor", values: { name: "loaded", debounce: "0.1" } },
    { file: "subsystems/Intake.java", after: /^\s*private final DigitalInput/, recipe: "trigger-from-method", values: { name: "gamePieceTrigger" } },
    { file: "subsystems/Intake.java", after: /^\s*public Intake\(\) \{$/, recipe: "default-command", values: { command: "stopCommand" } },
    { file: "subsystems/Intake.java", after: /^\s*public boolean hasGamePiece\(\) \{$/, endOfMember: true, recipe: "at-target", values: { name: "atAngle", reading: "roller.getPosition().getValueAsDouble()", tolerance: "0.1" } },
    { file: "subsystems/Intake.java", after: /^\s*public boolean hasGamePiece\(\) \{$/, endOfMember: true, recipe: "sequence", values: { name: "intakeTwice", step1: "stopCommand()", step2: "runOnceOnly()" } },
    { file: "RobotContainer.java", after: /^\s*private void configureBindings\(\) \{$/, recipe: "button-binding", values: { controller: "new", controllerName: "driver", port: "0", button: "a", binding: "whileTrue", subsystem: "intake", command: "stopCommand" } },
    { file: "RobotContainer.java", after: /^\s*private void configureBindings\(\) \{$/, recipe: "button-binding", values: { controller: "driver", button: "b", binding: "onTrue", subsystem: "elevator", command: "raise" } },
    { file: "RobotContainer.java", after: /^\s*public RobotContainer\(\) \{$/, recipe: "default-command", values: { subsystem: "elevator", command: "raise" } },
    ...["sequence", "parallel", "race"].map((kind) => ({ file: "RobotContainer.java", after: /^\s*public RobotContainer\(\) \{$/, endOfMember: true, recipe: "sequence", values: { kind, name: `auto${kind}`, step1: "intake.stopCommand()", step2: "elevator.raise()", step3: "intake.stopCommand()" } })),
    { file: "RobotContainer.java", after: /^\s*private void configureBindings\(\) \{$/, recipe: "sequence", values: { name: "local", step1: "intake.stopCommand()", step2: "elevator.raise()" } },
]

function lineOf(text, re, endOfMember) {
    const lines = text.split("\n")
    const index = lines.findIndex((l) => re.test(l))
    if (index < 0) return -1
    if (!endOfMember) return index + 1
    const o = outline.outlineOf(text)
    const member = o.members.find((m) => m.startLine === index + 1)
    return member ? member.endLine : index + 1
}

/** What the wizard reads from the project when it opens. */
function projectContext(files) {
    return recipes.projectContextOf(Object.entries(files).map(([id, text]) => ({ id, text })))
}

// Stand-ins for a WPILib 2027 Robot class and op mode, to check bindings there (and that a private controller
// of Robot isn't offered in an op mode). Not written to the fixtures: their base classes aren't known yet.
const CHECKS_ONLY = "checks-only/"
function checksOnlyFiles(commands) {
    const controller = commands === "v3" ? "CommandGamepad" : "CommandXboxController"
    return {
        [`${CHECKS_ONLY}Robot.java`]: [
            "package frc.robot;", "",
            "public class Robot {",
            `    public final ${controller} driver = new ${controller}(0);`,
            `    private final ${controller} hidden = new ${controller}(1);`,
            "    public final Intake intake = new Intake();",
            "    public final Arm arm = new Arm();", "",
            "    public Robot() {",
            "    }",
            "}", "",
        ].join("\n"),
        // A Mechanism outside the subsystems folder: found by what it is
        [`${CHECKS_ONLY}mechanisms/Arm.java`]: [
            "package frc.robot.mechanisms;", "",
            commands === "v3" ? "public class Arm implements Mechanism {" : "public class Arm extends SubsystemBase {",
            "    public Command raiseCommand() {",
            "        return null;",
            "    }",
            "}", "",
        ].join("\n"),
        [`${CHECKS_ONLY}DriveTeleop.java`]: [
            "package frc.robot.opmodes;", "",
            "@Teleop",
            "public class DriveTeleop {",
            "    public DriveTeleop(Robot robot) {",
            "    }",
            "}", "",
        ].join("\n"),
    }
}

function runRecipes(commands, files) {
    const style = { commands, packageRoot: "org.wpilib" }
    Object.assign(files, checksOnlyFiles(commands))
    const tries = [
        ...TRIES,
        // v3: a wait inside a coroutine; v2: a wait in a method
        commands === "v3"
            ? { file: "subsystems/Intake.java", after: /^\s*return run\(coroutine -> \{$/, recipe: "wait", values: { kind: "until", custom: "this::hasGamePiece", seconds: "1.5" } }
            : { file: "RobotContainer.java", after: /^\s*private void configureBindings\(\) \{$/, recipe: "wait", values: { kind: "until", custom: "intake::hasGamePiece", seconds: "1.5", name: "waitForPiece" } },
        // Button bindings to Command classes: v2's constructor, v3's create() and a v3 class that implements Command
        ...(commands === "v3" ? ["ScoreUntil.create", "new ScoreImplements#0"] : ["new ScoreV2#0"]).map((commandClass, i) => ({
            file: "RobotContainer.java", after: /^\s*private void configureBindings\(\) \{$/, recipe: "button-binding",
            values: { controller: "driver", button: ["x", "y"][i], binding: "onTrue", source: "class", commandClass },
        })),
        // Bindings in the RobotContainer constructor, the Robot constructor, and an op mode constructor that
        // reaches Robot's controller and mechanism through its parameter (but not Robot's private controller)
        { file: "RobotContainer.java", after: /^\s*public RobotContainer\(\) \{$/, recipe: "button-binding",
            values: { controller: "driver", button: "start", binding: "onTrue", subsystem: "intake", command: "stopCommand" } },
        { file: `${CHECKS_ONLY}Robot.java`, after: /^\s*public Robot\(\) \{$/, recipe: "button-binding",
            values: { controller: "driver", button: "a", binding: "whileTrue", subsystem: "intake", command: "stopCommand" } },
        { file: "DriveTeleop.java", after: /^\s*public DriveTeleop\(Robot robot\) \{$/, recipe: "button-binding", notOffered: { controller: "robot.hidden" },
            values: { controller: "robot.driver", button: "b", binding: "whileTrue", subsystem: "robot.intake", command: "stopCommand" } },
        { file: "DriveTeleop.java", after: /^\s*public DriveTeleop\(Robot robot\) \{$/, recipe: "button-binding",
            values: { controller: "robot.driver", button: "y", binding: "onTrue", subsystem: "robot.arm", command: "raiseCommand" } },
        // Coroutine methods: each one inside a v3 command's coroutine; never offered in v2, or in v3 outside a coroutine
        ...(commands === "v3"
            ? [
                { method: "yield" }, { method: "wait", seconds: "0.5" }, { method: "waitUntil", custom: "this::hasGamePiece", seconds: "2" },
                { method: "await", command1: "stopCommand()" }, { method: "awaitAll", command1: "stopCommand()", custom2: "runOnceOnly()" },
                { method: "awaitAny", command1: "stopCommand()", command2: "runOnceOnly()" }, { method: "fork", custom1: "runOnceOnly()" },
            ].map((values) => ({ file: "subsystems/Intake.java", after: /^\s*return run\(coroutine -> \{$/, recipe: "coroutine-methods", values }))
            : [{ file: "subsystems/Intake.java", after: /^\s*public Intake\(\) \{$/, recipe: "coroutine-methods", expectNoFit: true, values: {} }]),
        { file: "RobotContainer.java", after: /^\s*private void configureBindings\(\) \{$/, recipe: "coroutine-methods", expectNoFit: true, values: {} },
    ]
    for (const t of tries) {
        const id = Object.keys(files).find((f) => f.endsWith(t.file))
        const where = `${commands} ${t.recipe} in ${t.file}`
        const text = files[id]
        const line = lineOf(text, t.after, t.endOfMember)
        if (line < 0) {
            fail(where, `no line matching ${t.after}`)
            continue
        }
        const ctx = recipes.contextFor(text, line, path.basename(id), style, projectContext(files))
        const recipe = recipes.RECIPES.find((r) => r.id === t.recipe)
        if (t.expectNoFit) {
            // A place the recipe must not be offered
            if (recipes.recipesFor(ctx).includes(recipe)) fail(where, `is offered at line ${line} (scope ${ctx.scope.kind}), where it doesn't belong`)
            continue
        }
        if (!recipes.recipesFor(ctx).includes(recipe)) {
            fail(where, `doesn't fit at line ${line} (scope ${ctx.scope.kind}, role ${ctx.outline.role})`)
            continue
        }
        const values = { ...recipe.defaults(ctx), ...t.values }
        // Every drop-down value the try chose is one the field offers (and nothing in notOffered is)
        for (const field of recipe.fields(ctx, values)) {
            if (field.kind !== "select") continue
            const offered = new Set((field.options ?? []).map((o) => o.value))
            if (t.values[field.key] && !offered.has(t.values[field.key])) fail(where, `${field.key} doesn't offer ${t.values[field.key]} (offers ${[...offered].join(", ") || "nothing"})`)
            if (t.notOffered?.[field.key] && offered.has(t.notOffered[field.key])) fail(where, `${field.key} offers ${t.notOffered[field.key]}, which it can't use`)
        }
        // Empty fields never block Insert: with every text and drop-down field empty, the recipe still
        // validates and writes code that passes the checks (with TODOs where the values would go)
        const choices = new Set(recipe.fields(ctx, values).filter((f) => f.kind === "choice" || f.kind === "check").map((f) => f.key))
        const blank = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, choices.has(k) ? v : ""]))
        const blankErrors = recipe.validate(ctx, blank)
        if (Object.keys(blankErrors).length) fail(`${where} (fields empty)`, `blocks Insert: ${JSON.stringify(blankErrors)}`)
        else checkFile(`${where} (fields empty)`, recipes.applyEdits(text, recipes.plan(ctx, recipe.render(ctx, blank)).edits), commands)
        const errors = recipe.validate(ctx, values)
        if (t.expectErrors) {
            // A try that must be refused, with an error on each of these fields
            for (const key of t.expectErrors) if (!errors[key]) fail(where, `no error on ${key} (errors: ${JSON.stringify(errors)})`)
            continue
        }
        if (Object.keys(errors).length) {
            fail(where, `validation: ${JSON.stringify(errors)}`)
            continue
        }
        const { edits } = recipes.plan(ctx, recipe.render(ctx, values))
        const next = recipes.applyEdits(text, edits)
        if (next === text) fail(where, "changed nothing")
        checkFile(where, next, commands)
        files[id] = next
    }
    // The skeleton recipe works on an empty File
    const empty = "package frc.robot.commands;\n"
    const ctx = recipes.contextFor(empty, 1, "Skeleton.java", style, projectContext(files))
    const skeleton = recipes.RECIPES.find((r) => r.id === "command-class")
    if (!recipes.recipesFor(ctx).includes(skeleton)) fail(`${commands} command-class`, "doesn't fit an empty File")
    else {
        const values = { ...skeleton.defaults(ctx), sub1: "Intake", sub2: "Elevator" }
        files["src/main/java/frc/robot/commands/Skeleton.java"] = recipes.applyEdits(empty, recipes.plan(ctx, skeleton.render(ctx, values)).edits)
    }
}

/* ---------- Run ---------- */

for (const commands of ["v2", "v3"]) {
    console.log(`Commands ${commands}`)
    const files = { ...startingProject(commands), ...templateFiles(commands) }
    runRecipes(commands, files)
    const root = path.join(outDir, `robot-${commands}`)
    fs.rmSync(root, { recursive: true, force: true })
    for (const [id, text] of Object.entries(files)) {
        checkFile(`${commands} ${id}`, text, commands)
        if (id.startsWith(CHECKS_ONLY)) {
            delete files[id]
            continue
        }
        const file = path.join(root, id)
        fs.mkdirSync(path.dirname(file), { recursive: true })
        fs.writeFileSync(file, text)
    }
    console.log(`  ${Object.keys(files).length} files written to ${root}`)
}
fs.rmSync(work, { recursive: true, force: true })
if (failures) {
    console.error(`${failures} problem${failures === 1 ? "" : "s"}`)
    process.exit(1)
}
console.log("All recipes and templates passed")
