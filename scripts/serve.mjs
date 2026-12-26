import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('../public/', import.meta.url))
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.wasm': 'application/wasm', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json', '.ttf': 'font/ttf'
}

export async function serve(port = 0, prefix = '/') {
  const server = createServer(async (req, res) => {
    try {
      const { pathname } = new URL(req.url, 'http://localhost')
      if (!pathname.startsWith(prefix)) throw new Error()
      const name = decodeURIComponent(pathname.slice(prefix.length)) || 'index.html'
      const path = resolve(root, name)
      if (!path.startsWith(resolve(root) + sep)) throw new Error()
      const data = await readFile(path)
      res.writeHead(200, {
        'Content-Type': mime[extname(path)] || 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff'
      })
      res.end(data)
    } catch { res.writeHead(404).end() }
  })
  await new Promise((accept, reject) => server.once('error', reject).listen(port, '127.0.0.1', accept))
  const url = 'http://127.0.0.1:' + server.address().port + prefix
  const stop = () => new Promise(resolve => {
    server.close(resolve)
    server.closeAllConnections()
  })
  return { url, stop }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const app = await serve(Number(process.env.PORT || 4173))
  console.log('Pocketwave · ' + app.url)
}
