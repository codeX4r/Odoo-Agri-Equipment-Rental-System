import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'

// Keep Vite's hashed shell and lazy operator routes together across releases.
const assets = readdirSync('dist/assets').filter(file =>
  /\.css$|^poppins-(latin|devanagari)-.*\.woff2$/.test(file) ||
  (file.endsWith('.js') && !/^([a-z]{2,3}(?=-[\w-]{8}\.js$)|StaffPortal|LandingPage|RequestPage)-/.test(file)),
).map(file => '/assets/' + file)
const manifest = ['/index.html', '/favicon.svg', ...assets]
const hash = createHash('sha256').update(JSON.stringify(manifest)).update(readFileSync('dist/index.html'))
const worker = readFileSync('public/sw.js', 'utf8')
const build = { assets: manifest, version: hash.update(worker).digest('hex').slice(0, 16) }
writeFileSync('dist/sw.js', worker.replace('const operatorBuild = null', 'const operatorBuild = ' + JSON.stringify(build)))
