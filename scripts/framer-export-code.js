// Exports the FormWork Framer project's code files to <tmp>/framer-code/ and prints that folder.
// Run with the Framer CLI against a session on the FormWork project (on the branch you want to check):
//
//   npx @framer/agent@latest exec -s <session> < scripts/framer-export-code.js
//
// Then check the Code Wizard recipes and command templates: node scripts/check-recipes.mjs <that folder>
const fs = require("fs")
const os = require("os")
const path = require("path")

const folder = path.join(os.tmpdir(), "framer-code")
fs.rmSync(folder, { recursive: true, force: true })
fs.mkdirSync(folder, { recursive: true })
const files = await framer.getCodeFiles()
for (const file of files) fs.writeFileSync(path.join(folder, file.name), file.content)
console.log(folder)
