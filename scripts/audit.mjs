import { execFileSync } from 'node:child_process'
import { checkContent, safeSite } from './policy.mjs'

// Inspect Git objects, not just files on disk. Do not print rejected paths or contents.
const allowed = new Set([
  ...[...safeSite].map(name => 'public/' + name),
  '.gitattributes', '.gitignore', '.github/workflows/pages.yml',
  'README.md', 'package.json', 'package-lock.json',
  'docs/INSTALLATION.md', 'docs/DEPLOIEMENT.md', 'docs/LICENCES.md', 'docs/MOTEURS.md', 'docs/TECHNIQUE.md',
  'scripts/art.mjs', 'scripts/audit.mjs', 'scripts/build.mjs', 'scripts/package.py',
  'scripts/policy.mjs', 'scripts/serve.mjs', 'scripts/worker.js',
  'tests/browser.mjs', 'tests/core.test.mjs', 'tests/pages.mjs', 'tests/install.mjs', 'tests/update.mjs',
  'tests/fixtures/build-rom.mjs', 'tests/fixtures/README.md',
  'tests/codes.test.mjs', 'tests/gen1.test.mjs', 'tests/inventory.test.mjs', 'tests/trainer.test.mjs',
  'tests/cheats.mjs', 'tests/tutorial.mjs', 'tests/safety.test.mjs', 'docs/TRICHES.md',
  'tests/patch.test.mjs',
  'tests/art.test.mjs', 'tests/hd.test.mjs', 'tests/pack.test.mjs', 'tests/packs.mjs',
  'docs/HD.md', 'docs/PACKS.md', 'scripts/wasm.mjs', 'scripts/pack.mjs',
  'source/binjgb/CMakeLists.txt', 'source/binjgb/LICENSE',
  ...['builtin-palettes.def', 'common.c', 'common.h', 'emulator.c', 'emulator.h', 'joypad.c',
    'joypad.h', 'memory.c', 'memory.h', 'rewind.c', 'rewind.h', 'emscripten/exported.json',
    'emscripten/wrapper.c'].map(name => 'source/binjgb/src/' + name)
])
const git = (...args) => execFileSync('git', args, { maxBuffer: 8 * 1024 * 1024 })
const records = (...args) => git(...args).toString().split('\0').filter(Boolean)
const inspected = new Set()
function verify(entries, historical = false) {
  for (const entry of entries) {
    const [info, name] = entry.split('\t')
    if (!allowed.has(name) || !/^100644 (?:blob )?[a-f0-9]+(?: 0)?$/.test(info)) {
      throw new Error('Fichier, lien ou mode absent de la liste de publication')
    }
    const hash = info.split(' ').find(word => word.length >= 40)
    if (inspected.has(name + hash)) continue
    checkContent(name, git('cat-file', 'blob', hash), historical)
    inspected.add(name + hash)
  }
}
const staged = records('ls-files', '-s', '-z')
verify(staged)
if (!staged.length) throw new Error('Aucun fichier suivi')
const revisions = git('rev-list', '--all').toString().trim().split('\n').filter(Boolean)
for (const revision of revisions) {
  verify(records('ls-tree', '-r', '-z', revision), true)
  checkContent('message', git('log', '-1', '--format=%B', revision))
}
console.log(staged.length, 'fichiers suivis,', revisions.length, 'révisions,', inspected.size, 'contenus vérifiés.')
