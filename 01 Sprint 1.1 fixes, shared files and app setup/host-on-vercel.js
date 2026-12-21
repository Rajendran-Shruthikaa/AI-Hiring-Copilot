// HOSTING: Vercel runs this file to put the app on the web.
// In Vercel, set the Build Command to:
//   node "01 Sprint 1.1 fixes, shared files and app setup/host-on-vercel.js"
// It builds the app and places the result in .vercel/output, which Vercel publishes.
const { execSync } = require('child_process')
const fs = require('fs')
const path = require('path')

const here = __dirname
const output = path.join(here, '..', '.vercel', 'output')
const website = path.join(output, 'static')
const server = path.join(output, 'functions', 'api', 'index.func')

// Writes a settings file
const save = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2))

async function build() {
  // 1. Install the tools
  execSync('npm ci --include=dev', { cwd: here, stdio: 'inherit' })

  // 2. Build the app. The hosted server has the same address as the website.
  const address = process.env.VERCEL_PROJECT_PRODUCTION_URL
  const env = { ...process.env }
  if (address) env.VITE_API_URL = `https://${address}`
  execSync('npm run build', { cwd: here, stdio: 'inherit', env })

  // 3. The website
  fs.rmSync(output, { recursive: true, force: true })
  fs.cpSync(path.join(here, 'dist', 'website'), website, { recursive: true })

  // 4. The server: join its files into one
  const bundle = path.join(here, 'dist', 'hosted', 'index.js')
  await require('esbuild').build({
    entryPoints: [path.join(here, 'hosted-server.js')],
    outfile: bundle,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    packages: 'external',
    keepNames: true,
  })

  // 5. Copy the server and only the tools it uses
  const { nodeFileTrace } = require('@vercel/nft')
  const { fileList } = await nodeFileTrace([bundle], { base: here })
  fs.mkdirSync(server, { recursive: true })
  fs.copyFileSync(bundle, path.join(server, 'index.js'))
  for (const file of fileList) {
    const from = path.join(here, file)
    if (!file.startsWith('node_modules') || fs.statSync(from).isDirectory()) continue
    fs.mkdirSync(path.dirname(path.join(server, file)), { recursive: true })
    fs.copyFileSync(from, path.join(server, file))
  }

  // 6. Tell Vercel how to run it
  save(path.join(server, '.vc-config.json'), {
    runtime: 'nodejs24.x',
    handler: 'index.js',
    launcherType: 'Nodejs',
    shouldAddHelpers: false,
    maxDuration: 300,
    regions: ['syd1'],
  })
  save(path.join(output, 'config.json'), {
    version: 3,
    routes: [
      { src: '/assets/(.*)', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
      { src: '/api/(.*)', dest: '/api/index?__path=$1' },
      { handle: 'filesystem' },
      { src: '/(.*)', dest: '/index.html' },
    ],
    crons: [{ path: '/api/cron/daily', schedule: '0 2 * * *' }],
  })
  console.log('Ready to publish.')
}

build().catch(error => {
  console.error(error)
  process.exit(1)
})
