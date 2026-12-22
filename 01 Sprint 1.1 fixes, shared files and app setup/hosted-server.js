// HOSTING: the server on the hosted website. Every /api address comes here.
// (On your own computer the server starts from backend/src/main.ts instead.)
require('reflect-metadata')
const { NestFactory } = require('@nestjs/core')
require('./dist/server/01 Sprint 1.1 fixes, shared files and app setup/backend/src/common/live-site-files')
const { AppModule } = require('./dist/server/01 Sprint 1.1 fixes, shared files and app setup/backend/src/app.module')

let ready

// Start the server once, then reuse it
async function start() {
  const app = await NestFactory.create(AppModule)
  app.setGlobalPrefix('api')
  await app.init()
  return app.getHttpAdapter().getInstance()
}

module.exports = async (request, response) => {
  // Put the address back the way the website asked for it
  const address = new URL(request.url, 'http://hosted')
  const asked = address.searchParams.get('__path')
  if (asked !== null) {
    address.searchParams.delete('__path')
    request.url = '/api/' + asked + address.search
  }

  ready = ready || start()
  const server = await ready
  server(request, response)
}
