// Turns a Framer CMS export (scripts/framer-export-cms.js) into seed/catalog.json,
// the argument for the catalog:seed internal mutation.
//
//   node scripts/build-catalog-seed.mjs <cms-export.json> [seed/catalog.json]
//   npx convex run catalog:seed "$(cat seed/catalog.json)"
//
// The CMS stays the place to edit the catalog. Derived fields:
// - Hardware Device shortTitle: the title up to " (", e.g. "DutyCycleEncoder".
// - Common Class tooltip: the formatted text as plain text.
// - Common Class qualifiedName: the last fully qualified class name in the tooltip's code.
// - Common Class commandsStyle: the "Commands Style" option (v2, v3 or both; empty means both).
// Draft items are left out.
import fs from "node:fs"
import path from "node:path"

const [input, output = "seed/catalog.json"] = process.argv.slice(2)
if (!input) {
    console.error("usage: node scripts/build-catalog-seed.mjs <cms-export.json> [output.json]")
    process.exit(1)
}
const cms = JSON.parse(fs.readFileSync(input, "utf8"))

/** Reads items as { slug, [field name]: value }, skipping drafts. */
function itemsOf(name) {
    const collection = cms[name]
    if (!collection) throw new Error(`Missing collection in export: ${name}`)
    return collection.items
        .filter((item) => !item.draft)
        .map((item) => {
            const row = { slug: item.slug }
            for (const field of collection.fields) {
                const cell = item.fieldData[field.id]
                const value = cell && typeof cell === "object" && "value" in cell ? cell.value : cell
                // An option field's value is a case id: use the case's name
                row[field.name] = field.cases?.find((c) => c.id === value)?.name ?? value
            }
            return row
        })
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " }
export function plainText(html = "") {
    return html
        .replace(/<\/p>\s*<p[^>]*>/g, " ")
        .replace(/<[^>]+>/g, "")
        .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (match, code) => {
            if (code in ENTITIES) return ENTITIES[code]
            if (code.startsWith("#x")) return String.fromCodePoint(parseInt(code.slice(2), 16))
            if (code.startsWith("#")) return String.fromCodePoint(parseInt(code.slice(1), 10))
            return match
        })
        .replace(/\s+/g, " ")
        .replace(/\s+([.,;:!?)])/g, "$1")
        .trim()
}

export function qualifiedNameFrom(html = "") {
    const codes = [...html.matchAll(/<code[^>]*>([\s\S]*?)<\/code>/g)].map((m) => plainText(m[1]))
    const names = codes.filter((code) => /^(?:[a-z_]\w*\.)+[A-Z]\w*(?:\.[A-Z]\w*)*$/.test(code))
    return names.at(-1) ?? ""
}

// The Common Class "Commands Style" option: "v2", "v3" or "both" (anything else, or empty, is "both").
export function commandsStyleFrom(value) {
    const style = String(value ?? "").trim().toLowerCase()
    return style === "v2" || style === "v3" ? style : "both"
}

const devices = itemsOf("Hardware Device")
const params = itemsOf("Device Parameter")
const classes = itemsOf("Common Class")

const hardwareDevices = devices.map((d) => ({
    slug: d.slug,
    title: d.Title ?? "",
    shortTitle: (d.Title ?? "").split(" (")[0].trim(),
    tooltip: plainText(d.Tooltip ?? ""),
    constructorStyle: d["Constructor Style"] ?? "",
}))

// Parameters in each device's "Device Parameters" order, then any that only point at their device.
const paramBySlug = new Map(params.map((p) => [p.slug, p]))
const deviceParameters = []
const placed = new Set()
for (const device of devices) {
    const ordered = (device["Device Parameters"] ?? []).map((slug) => paramBySlug.get(slug)).filter(Boolean)
    const extra = params.filter((p) => p["Hardware Device"] === device.slug && !ordered.includes(p))
    for (const p of [...ordered, ...extra]) {
        if (placed.has(p.slug)) continue
        placed.add(p.slug)
        deviceParameters.push({
            slug: p.slug,
            hardwareDeviceSlug: device.slug,
            title: p.Title ?? "",
            configuredInInitialConstructor: Boolean(p["Configured in Initial Constructor"]),
            configurationStyle: p["Configuration Style"] ?? "",
        })
    }
}
const orphans = params.filter((p) => !placed.has(p.slug))
if (orphans.length) console.warn(`Skipped Device Parameters with no Hardware Device: ${orphans.map((p) => p.slug).join(", ")}`)

const commonClasses = classes.map((c) => ({
    slug: c.slug,
    title: c.Title ?? "",
    tooltip: plainText(c.Tooltip ?? ""),
    qualifiedName: qualifiedNameFrom(c.Tooltip ?? ""),
    commandsStyle: commandsStyleFrom(c["Commands Style"]),
}))

const seed = { hardwareDevices, deviceParameters, commonClasses }
fs.mkdirSync(path.dirname(output), { recursive: true })
fs.writeFileSync(output, JSON.stringify(seed, null, 2) + "\n")
console.log(
    `${output}: ${hardwareDevices.length} Hardware Devices, ${deviceParameters.length} Device Parameters, ${commonClasses.length} Common Classes`,
)
