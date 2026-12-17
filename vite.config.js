import { attachRaces } from './rooms.js'

function setup(server) {
  if (server.httpServer) attachRaces(server.httpServer)
}

export default {
  plugins: [{ name: 'rally', configureServer: setup, configurePreviewServer: setup }],
}
