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
const MODULES = ["javaImports", "deviceMethods", "commandTemplates", "javaOutline", "methodDraft", "deviceCode", "codeRecipes"]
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
const deviceCode = await load("deviceCode")
const deviceMethods = await load("deviceMethods")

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
        ...(commands === "v3" ? ["", ...templates.v3StopFactory("Lift", [{ field: "leftLift", deviceClass: "TalonFX" }, { field: "leftArm", deviceClass: "SparkMax" }, { field: "leftRoller", deviceClass: "PWMSparkMax" }, { field: "invertedRoller", deviceClass: "PWMSparkMax" }])] : []),
        "}",
    ]
    add("frc.robot.subsystems", "Lift", liftBody)
    // Every catalog device, each setting filled with its example value, as Create Subsystem and the Hardware device recipe write it
    const all = DEVICES.map((d) => deviceCode.deviceBlock(d, Object.fromEntries(d.params.map((p) => [p.id, deviceCode.exampleValue(d, p)])), { field: `${d.id}Device` }))
    add("frc.robot.subsystems", "AllDevices", [
        commands === "v3" ? "public class AllDevices implements Mechanism {" : "public class AllDevices extends SubsystemBase {",
        ...all.map((b) => `    ${b.fieldLine}`),
        "",
        "    public AllDevices() {",
        ...all.flatMap((b, i) => [...(i && b.setup.length ? [""] : []), ...b.setup.map((l) => `        ${l}`)]),
        "    }",
        "}",
    ])
    // Every Device method (deviceMethods.tsx) of every catalog device, with its example arguments, for the compile step
    const needed = new Map()
    const calls = []
    for (const d of DEVICES) {
        const cls = deviceCode.deviceClassOf(d)
        const methods = deviceMethods.methodsOfDevice(cls)
        if (!methods.length) fail(`${commands} DeviceMethods`, `${cls} is in the catalog but has no Device methods`)
        for (const m of methods) {
            if (m.needs && !needed.has(m.needs.type)) needed.set(m.needs.type, `    private final ${m.needs.type} ${m.needs.name} = ${m.needs.init({ length: "60" })};`)
            const code = m.call(`${d.id}Device`, m.args.map((a) => a.example), m.needs?.name ?? "")
            calls.push(`        // ${cls}: ${m.label}`)
            if (m.returns === "void") calls.push(...code.map((c) => `        ${c};`))
            else calls.push(`        ${m.returns} ${d.id}${m.id[0].toUpperCase()}${m.id.slice(1)} = ${code[0]};`)
        }
    }
    add("frc.robot.subsystems", "DeviceMethods", [
        commands === "v3" ? "public class DeviceMethods implements Mechanism {" : "public class DeviceMethods extends SubsystemBase {",
        ...all.map((b) => `    ${b.fieldLine}`),
        ...needed.values(),
        "",
        "    public void everyMethod() {",
        ...calls,
        "    }",
        "}",
    ])
    const lift = files["src/main/java/frc/robot/subsystems/Lift.java"]
    // A PWM motor's stopMotor() isn't public in WPILib 2027: stop() sets its output to 0
    if (commands === "v3" && (!lift.includes("leftRoller.setThrottle(0);") || lift.includes("leftRoller.stopMotor()"))) fail("v3 Lift stop()", "a PWM motor isn't stopped with setThrottle(0)")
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

// The catalog's hardware devices (seed/catalog.json, as catalog.tsx reads them from Convex), for the Hardware device recipe
const seedCatalog = JSON.parse(fs.readFileSync(new URL("../seed/catalog.json", import.meta.url), "utf8"))
const DEVICES = seedCatalog.hardwareDevices.map((d) => ({
    id: d.slug, title: d.title, shortTitle: d.shortTitle ?? d.title, tooltip: d.tooltip ?? "", constructorStyle: d.constructorStyle,
    params: seedCatalog.deviceParameters.filter((p) => p.hardwareDeviceSlug === d.slug)
        .map((p) => ({ id: p.slug, title: p.title, inConstructor: p.configuredInInitialConstructor, configurationStyle: p.configurationStyle })),
}))

/** What the wizard reads from the project when it opens. */
function projectContext(files) {
    return { ...recipes.projectContextOf(Object.entries(files).map(([id, text]) => ({ id, text }))), devices: DEVICES }
}

/** The Hardware device recipe's values: the device as JSON (its leader is a field name), plus the recipe's own fields. */
const device = (d, extra = {}) => ({ device: JSON.stringify({ typeId: "", name: "", values: {}, follows: { enabled: false, leaderId: "", opposed: false }, ...d }), ...extra })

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
        // The constructor styles of existing-class-devices-plan.md §2, for the Hardware device recipe
        [`${CHECKS_ONLY}devices/CtreLift.java`]: [
            "package frc.robot.subsystems;", "",
            commands === "v3" ? "public class CtreLift implements Mechanism {" : "public class CtreLift extends SubsystemBase {",
            "    private final TalonFX leader = new TalonFX(10, new CANBus(\"rio\"));",
            "    private final MotionMagicVoltage request = new MotionMagicVoltage(0);", "",
            "    public CtreLift() {",
            "        var cfg = new TalonFXConfiguration(); // shared config { not a block }",
            "        cfg.Slot0.kP = 2.4;",
            "        leader.getConfigurator().apply(cfg);",
            "        String note = \"braces { in strings }\";",
            "    }", "",
            "    public void setHeight(double h) { leader.setControl(request.withPosition(h)); }",
            "}", "",
        ].join("\n"),
        [`${CHECKS_ONLY}devices/RevArm.java`]: [
            "package frc.robot.subsystems;", "",
            commands === "v3" ? "public class RevArm implements Mechanism {" : "public class RevArm extends SubsystemBase {",
            "    private final SparkMax armMotor;",
            "    private final RelativeEncoder encoder;", "",
            "    public RevArm() {",
            "        armMotor = new SparkMax(CANPort.CAN_S0, 5, MotorType.kBrushless);",
            "        armMotor.configure(Configs.Arm.armConfig, ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);",
            "        encoder = armMotor.getEncoder();",
            "    }",
            "}", "",
        ].join("\n"),
        [`${CHECKS_ONLY}devices/Feeder.java`]: [
            "package frc.robot.subsystems;", "",
            commands === "v3" ? "public class Feeder implements Mechanism {" : "public class Feeder extends SubsystemBase {",
            "    private final TalonFX belt;", "",
            "    public Feeder() {",
            "        this(new TalonFX(20, new CANBus(CANPort.CAN_S0)));",
            "    }", "",
            "    Feeder(TalonFX belt) {",
            "        this.belt = belt;",
            "        configureMotors();",
            "    }", "",
            "    private void configureMotors() {",
            "        TalonFXConfiguration config = new TalonFXConfiguration();",
            "        belt.getConfigurator().apply(config);",
            "    }", "",
            "    private void unused() {",
            "    }",
            "}", "",
        ].join("\n"),
        [`${CHECKS_ONLY}devices/Climber.java`]: [
            "package frc.robot.subsystems;", "",
            "@Logged",
            commands === "v3" ? "public class Climber implements Mechanism {" : "public class Climber extends SubsystemBase {",
            "    private final List<DoubleSolenoid> pistons = new ArrayList<>();",
            "    public boolean isUp() {",
            "        return false;",
            "    }",
            "}", "",
        ].join("\n"),
        [`${CHECKS_ONLY}devices/Leds.java`]: [
            "package frc.robot.subsystems;", "",
            commands === "v3" ? "public class Leds implements Mechanism {" : "public class Leds extends SubsystemBase {",
            "    private static final int LENGTH;",
            "    static { LENGTH = 60; }",
            "    private final PWMSparkMax left = new PWMSparkMax(0);",
            "    public Leds() { left.setInverted(true); }",
            "}", "",
        ].join("\n"),
        [`${CHECKS_ONLY}devices/Wrist.java`]: [
            "package frc.robot.subsystems;", "",
            commands === "v3" ? "public class Wrist<T> implements Mechanism" : "public class Wrist<T> extends SubsystemBase",
            "{",
            "    private final TalonFX motor = new TalonFX(3, new CANBus(CANPort.CAN_S0));", "",
            "    @SuppressWarnings(\"unused\")",
            "    public Wrist()",
            "    {",
            "        TalonFXConfiguration config = new TalonFXConfiguration();",
            "        motor.getConfigurator().apply(config);",
            "    }",
            "}", "",
        ].join("\n"),
        // For the Device method recipe: a read to return, a name that's taken, a lambda, a follower
        [`${CHECKS_ONLY}devices/Pivot.java`]: [
            "package frc.robot.subsystems;", "",
            commands === "v3" ? "public class Pivot implements Mechanism {" : "public class Pivot extends SubsystemBase {",
            "    private final SparkMax pivot = new SparkMax(CANPort.CAN_S1, 30, MotorType.kBrushless);",
            "    private final SparkMax pivotFollower = new SparkMax(CANPort.CAN_S1, 31, MotorType.kBrushless); // Follows pivot",
            "    private final CANcoder pivotEncoder = new CANcoder(32, new CANBus(CANPort.CAN_S0));",
            "    private final Pigeon2 gyro = new Pigeon2(33, new CANBus(CANPort.CAN_S0));", "",
            "    public Pivot() {",
            "    }", "",
            "    public double getAngle() {",
            "    }", "",
            "    public void zero() {",
            "        double yaw = 0;",
            "    }", "",
            "    public Command hold() {",
            commands === "v3" ? "        return run(coroutine -> {" : "        return run(() -> {",
            commands === "v3" ? "            coroutine.yield();" : "            // each loop",
            "        });",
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
            ? { file: "subsystems/Intake.java", after: /^\s*return run\(coroutine -> \{$/, recipe: "wait", values: { kind: "until", condition: "this::hasGamePiece", seconds: "1.5" } }
            : { file: "RobotContainer.java", after: /^\s*private void configureBindings\(\) \{$/, recipe: "wait", values: { kind: "until", condition: "intake::hasGamePiece", seconds: "1.5", name: "waitForPiece" } },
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
                { method: "yield" }, { method: "wait", seconds: "0.5" }, { method: "waitUntil", condition: "this::hasGamePiece", seconds: "2" },
                { method: "await", command1: "stopCommand()" }, { method: "awaitAll", command1: "stopCommand()", command2: "runOnceOnly()" },
                { method: "awaitAny", command1: "stopCommand()", command2: "runOnceOnly()" }, { method: "fork", command1: "runOnceOnly()" },
            ].map((values) => ({ file: "subsystems/Intake.java", after: /^\s*return run\(coroutine -> \{$/, recipe: "coroutine-methods", values }))
            : [{ file: "subsystems/Intake.java", after: /^\s*public Intake\(\) \{$/, recipe: "coroutine-methods", expectNoFit: true, values: {} }]),
        { file: "RobotContainer.java", after: /^\s*private void configureBindings\(\) \{$/, recipe: "coroutine-methods", expectNoFit: true, values: {} },
        // Device method (device-methods-plan.md). In the fixture project: a TalonFX voltage from the method's parameter
        // (adds a VoltageOut request field), then again (reuses it); not offered in a constructor
        { file: "subsystems/Intake.java", after: /^\s*public void setSpeed\(double speed\) \{$/, recipe: "device-method",
            values: { device: "roller", method: "voltage", arg1: "speed" },
            contains: ["        roller.setControl(voltageRequest.withOutput(speed));", "    private final VoltageOut voltageRequest = new VoltageOut(0);", "import com.ctre.phoenix6.controls.VoltageOut;"] },
        { file: "subsystems/Intake.java", after: /^\s*public void setSpeed\(double speed\) \{$/, recipe: "device-method",
            values: { device: "roller", method: "voltage", arg1: "-speed" }, once: ["new VoltageOut(0)"],
            contains: ["        roller.setControl(voltageRequest.withOutput(-speed));"] },
        { file: "subsystems/Elevator.java", after: /^\s*public Elevator\(\) \{$/, recipe: "device-method", expectNoFit: true, values: {} },
        // A read returned from a double method; a read into a variable whose name is taken; closed loop in a lambda
        // with no PID gains in the File (a warning); a follower, offered no Drive methods
        { file: "devices/Pivot.java", after: /^\s*public double getAngle\(\) \{$/, recipe: "device-method",
            values: { device: "pivotEncoder", method: "absolutePosition", use: "return" },
            contains: ["        return pivotEncoder.getAbsolutePosition().getValueAsDouble(); // rotations"] },
        { file: "devices/Pivot.java", after: /^\s*double yaw = 0;$/, recipe: "device-method",
            values: { device: "gyro", method: "yaw" },
            contains: ["        double yaw2 = gyro.getYaw().getValueAsDouble(); // degrees, counterclockwise positive"] },
        { file: "devices/Pivot.java", after: commands === "v3" ? /^\s*return run\(coroutine -> \{$/ : /^\s*return run\(\(\) -> \{$/, recipe: "device-method", expectWarnings: [""],
            values: { device: "pivot", method: "position", arg1: "0.25" },
            contains: ["            pivot.getClosedLoopController().setSetpoint(0.25, ControlType.kPosition);", "import com.revrobotics.spark.SparkLowLevel.ControlType;"] },
        { file: "devices/Pivot.java", after: /^\s*public void zero\(\) \{$/, recipe: "device-method", notOffered: { method: "throttle" },
            values: { device: "pivotFollower", method: "readPosition", name: "followerPosition" },
            contains: ["        double followerPosition = pivotFollower.getEncoder().getPosition().get(); // rotations"] },
        // Hardware device (existing-class-devices-plan.md). In the fixture project (compiled by hand): a TalonFX
        // follower from the class body, set up in the empty constructor; a SparkMax from inside the constructor
        { file: "subsystems/Elevator.java", after: /^\s*private final DigitalInput beamBreak/, recipe: "hardware-device",
            values: device({ typeId: "talonfx", name: "rightRoller", values: { "talonfx-device-id": "13", "talonfx-can-bus": "new CANBus(CANPort.CAN_S0)", "talonfx-stator-current-limit": "60", "talonfx-inverted": "InvertedValue.Clockwise_Positive" }, follows: { enabled: true, leaderId: "roller", opposed: true } }),
            contains: ["private final TalonFX rightRoller = new TalonFX(13, new CANBus(CANPort.CAN_S0)); // Follows roller", "rightRoller.setControl(new Follower(roller.getDeviceID(), MotorAlignmentValue.Opposed));", "import com.ctre.phoenix6.controls.Follower;"],
            absent: ["MotorOutput.Inverted"] },
        { file: "subsystems/Intake.java", after: /^\s*public Intake\(\) \{$/, recipe: "hardware-device",
            values: device({ typeId: "sparkmax", name: "pivot", values: { "sparkmax-can-port": "CANPort.CAN_S1", "sparkmax-can-id": "21", "sparkmax-motor-type": "MotorType.kBrushless", "sparkmax-idle-mode": "IdleMode.kBrake" } }),
            contains: ["    private final SparkMax pivot = new SparkMax(CANPort.CAN_S1, 21, MotorType.kBrushless);\n\n    public Intake() {\n        // pivot\n", "pivotConfig.idleMode(IdleMode.kBrake);"] },
        // v3: in a mechanism with FormWork's stop(): the setup goes before setDefaultCommand(stop()), the motor into stop()
        ...(commands === "v3" ? [{ file: "subsystems/Shooter.java", after: /^\s*private final SparkMax flywheel/, recipe: "hardware-device",
            values: device({ typeId: "sparkmax", name: "hood", values: { "sparkmax-can-port": "CANPort.CAN_S1", "sparkmax-can-id": "6", "sparkmax-motor-type": "MotorType.kBrushless", "sparkmax-smart-current-limit": "20" } }),
            contains: ["            hood.stopMotor();", "hoodConfig.smartCurrentLimit(20);\n        hood.configure(hoodConfig, ResetMode.kResetSafeParameters, PersistMode.kPersistParameters);\n\n        setDefaultCommand(stop());"] }] : []),
        // Refused: a name that's taken, a follower with no motor of its type to follow; warned: a duplicate ID
        { file: "subsystems/Intake.java", after: /^\s*private final DigitalInput beamBreak/, recipe: "hardware-device",
            values: device({ typeId: "talonfx", name: "roller" }), expectErrors: ["wizard.device.name"] },
        { file: "subsystems/Intake.java", after: /^\s*private final DigitalInput beamBreak/, recipe: "hardware-device",
            values: device({ typeId: "pwmsparkmax", follows: { enabled: true, leaderId: "", opposed: false } }), expectErrors: ["wizard.device.follows.leader"] },
        { file: "devices/CtreLift.java", after: /^\s*private final MotionMagicVoltage request/, recipe: "hardware-device", expectWarnings: ["wizard.device.param.talonfx-device-id"],
            values: device({ typeId: "talonfx", name: "follower", values: { "talonfx-device-id": "10", "talonfx-can-bus": "new CANBus(\"rio\")" }, follows: { enabled: true, leaderId: "leader", opposed: false } }),
            contains: ["        String note = \"braces { in strings }\";\n\n        // follower\n        follower.setControl(new Follower(leader.getDeviceID(), MotorAlignmentValue.Aligned));\n    }"] },
        // The constructor styles: REV (fields assigned in the constructor), this(...) delegation, a setup method no
        // constructor calls, no constructor, a one-line constructor, Allman braces with an annotation
        { file: "devices/RevArm.java", after: /^\s*private final RelativeEncoder encoder/, recipe: "hardware-device",
            values: device({ typeId: "sparkmax", name: "follower", values: { "sparkmax-can-port": "CANPort.CAN_S0", "sparkmax-can-id": "6", "sparkmax-motor-type": "MotorType.kBrushless" }, follows: { enabled: true, leaderId: "armMotor", opposed: true } }),
            contains: ["        encoder = armMotor.getEncoder();\n\n        // follower\n        SparkMaxConfig followerConfig = new SparkMaxConfig();\n        followerConfig.follow(armMotor, true);"] },
        { file: "devices/Feeder.java", after: /^\s*private final TalonFX belt/, recipe: "hardware-device",
            values: device({ typeId: "talonfx", name: "kicker", values: { "talonfx-device-id": "21", "talonfx-can-bus": "new CANBus(CANPort.CAN_S0)", "talonfx-neutral-mode": "NeutralModeValue.Brake" } }),
            contains: ["        configureMotors();\n\n        // kicker\n", "        this(new TalonFX(20, new CANBus(CANPort.CAN_S0)));\n    }"] },
        { file: "devices/Feeder.java", after: /^\s*private void unused\(\) \{$/, recipe: "hardware-device", expectWarnings: [""],
            values: device({ typeId: "pwmsparkmax", name: "agitator", values: { "pwmsparkmax-channel": "4", "pwmsparkmax-inverted": "true" } }),
            contains: ["    private void unused() {\n        // agitator\n        agitator.setInverted(true);"] },
        { file: "devices/Climber.java", after: /^\s*private final List<DoubleSolenoid> pistons/, recipe: "hardware-device",
            values: device({ typeId: "pwmsparkmax", name: "winch", values: { "pwmsparkmax-channel": "3", "pwmsparkmax-inverted": "true" } }),
            contains: ["    public Climber() {\n        // winch\n        winch.setInverted(true);\n    }\n\n    public boolean isUp()"] },
        { file: "devices/Leds.java", after: /^\s*private final PWMSparkMax left/, recipe: "hardware-device", keeps: false,
            values: device({ typeId: "pwmsparkmax", name: "right", values: { "pwmsparkmax-channel": "1" }, follows: { enabled: true, leaderId: "left", opposed: false } }),
            contains: ["    public Leds() {\n        left.setInverted(true);\n\n        // right\n        left.addFollower(right);\n        right.setInverted(true); // Inverted like left\n    }"] },
        { file: "devices/Wrist.java", after: /^\s*private final TalonFX motor/, recipe: "hardware-device",
            values: device({ typeId: "cancoder", name: "wristEncoder", values: { "cancoder-device-id": "4", "cancoder-can-bus": "new CANBus(CANPort.CAN_S0)", "cancoder-magnet-offset": "0.25" } }),
            contains: ["        motor.getConfigurator().apply(config);\n\n        // wristEncoder\n", "    }\n}"] },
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
            if (field.kind !== "select" && field.kind !== "choice") continue
            const offered = new Set((field.options ?? []).map((o) => o.value))
            if (t.values[field.key] && !offered.has(t.values[field.key])) fail(where, `${field.key} doesn't offer ${t.values[field.key]} (offers ${[...offered].join(", ") || "nothing"})`)
            if (t.notOffered?.[field.key] && offered.has(t.notOffered[field.key])) fail(where, `${field.key} offers ${t.notOffered[field.key]}, which it can't use`)
        }
        // Empty fields never block Insert: with every text and drop-down field empty, the recipe still
        // validates and writes code that passes the checks (with TODOs where the values would go)
        const choices = new Set(recipe.fields(ctx, values).filter((f) => f.kind === "choice" || f.kind === "check").map((f) => f.key))
        const blank = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, choices.has(k) ? v : ""]))
        // The device form left empty, except its type (a device with no type is refused, rightly)
        if (recipe.editor === "device") blank.device = JSON.stringify({ typeId: JSON.parse(values.device).typeId })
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
        const warnings = recipe.warnings ? recipe.warnings(ctx, values) : {}
        for (const key of t.expectWarnings ?? []) if (warnings[key] === undefined) fail(where, `no warning on "${key}" (warnings: ${JSON.stringify(warnings)})`)
        const { edits } = recipes.plan(ctx, recipe.render(ctx, values))
        const next = recipes.applyEdits(text, edits)
        if (next === text) fail(where, "changed nothing")
        checkFile(where, next, commands)
        for (const wanted of t.contains ?? []) if (!next.includes(wanted)) fail(where, `missing: ${JSON.stringify(wanted)}`)
        for (const unwanted of t.absent ?? []) if (next.includes(unwanted)) fail(where, `has: ${JSON.stringify(unwanted)}`)
        for (const single of t.once ?? []) if (next.split(single).length !== 2) fail(where, `${JSON.stringify(single)} appears ${next.split(single).length - 1} times, not once`)
        // Code outside the edits stays as it was: every line of the File is still there, in order
        if (t.keeps !== false) {
            const after = next.split("\n")
            let i = 0
            for (const l of text.split("\n").filter((l) => l.trim())) {
                while (i < after.length && after[i] !== l) i++
                if (i++ >= after.length) {
                    fail(where, `changed or moved: ${JSON.stringify(l)}`)
                    break
                }
            }
        }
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
