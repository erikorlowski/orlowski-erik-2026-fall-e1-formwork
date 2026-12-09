// Exports the Framer CMS catalog collections to <tmp>/framer-cms-catalog.json.
// Run with the Framer CLI against a session on the FormWork project:
//
//   npx @framer/agent@latest exec -s <session> < scripts/framer-export-cms.js
//
// Then build the seed: node scripts/build-catalog-seed.mjs <that file>
const fs = require("fs")
const os = require("os")
const path = require("path")

const wanted = ["Hardware Device", "Device Parameter", "Common Class"]
const out = {}
for (const collection of await framer.getCollections()) {
    if (!wanted.includes(collection.name)) continue
    const fields = await collection.getFields()
    const items = await collection.getItems()
    out[collection.name] = {
        // Option fields store a case id: keep the case names so the seed can read them
        fields: fields.map((f) => ({ id: f.id, name: f.name, type: f.type, cases: f.cases?.map((c) => ({ id: c.id, name: c.name })) })),
        items: items.map((i) => ({ slug: i.slug, draft: i.draft, fieldData: i.fieldData })),
    }
}
for (const name of wanted) if (!out[name]) throw new Error(`CMS collection not found: ${name}`)
const file = path.join(os.tmpdir(), "framer-cms-catalog.json")
fs.writeFileSync(file, JSON.stringify(out, null, 1))
console.log(file)
