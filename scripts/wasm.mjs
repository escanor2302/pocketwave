// Run from the repository root with Emscripten 4.0.10 activated.
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const src = 'source/binjgb/src'
const api = JSON.parse(readFileSync(src + '/emscripten/exported.json'))
const types = ['8', 'U8', '16', 'U16', '32', 'U32', 'F32', 'F64']
const args = [
  '-O3', '-DNDEBUG', '-I' + src,
  ...['memory', 'common', 'emulator', 'joypad', 'rewind', 'emscripten/wrapper'].map(name => src + '/' + name + '.c'),
  '-sEXPORTED_FUNCTIONS=' + api.join(','),
  '-sEXPORTED_RUNTIME_METHODS=' + types.map(t => 'HEAP' + t).join(','),
  '-sMALLOC=emmalloc', '-sASSERTIONS=0', '-sENVIRONMENT=web', '-sFILESYSTEM=0',
  '-sEXIT_RUNTIME=0', '-sMODULARIZE=1', '-sEXPORT_NAME=Binjgb',
  '-o', 'public/vendor/binjgb/binjgb.js'
]
const sdk = process.env.EMSDK
const result = sdk
  ? spawnSync(process.env.EMSDK_PYTHON || 'python', [sdk + '/upstream/emscripten/emcc.py', ...args], { stdio: 'inherit' })
  : spawnSync('emcc', args, { stdio: 'inherit' })
if (result.error) throw result.error
process.exitCode = result.status ?? 1
if (result.status === 0) {
  const file = 'public/vendor/binjgb/binjgb.js'
  writeFileSync(file, readFileSync(file, 'utf8').replaceAll('\r\n', '\n'))
}
