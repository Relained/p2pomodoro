const http = require('node:http');
const os = require('node:os');
const { randomInt } = require('node:crypto');
const { createLobbyTransport } = require('./lobbyTransport');
const { createPortMapping } = require('./portMapping');

function listen(server, port, host) {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      server.off('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}

function stopListening(server) {
  if (!server?.listening) return Promise.resolve();
  return new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections?.();
  });
}

function getLanInterface() {
  return Object.values(os.networkInterfaces()).flat().find((iface) =>
    iface.family === 'IPv4' && !iface.internal && !iface.address.startsWith('169.254.'));
}

async function startServers(app, {
  configuredPort = process.env.PORT,
  testMode = false,
  network = getLanInterface(),
  pickPort = () => randomInt(20000, 49151),
  createMapping = createPortMapping,
  publicWsOrigin = process.env.PUBLIC_LOBBY_WS_ORIGIN,
} = {}) {
  const fixedPort = configuredPort ? Number(configuredPort) : null;
  if (fixedPort !== null && (!Number.isInteger(fixedPort) || fixedPort < 1024 || fixedPort > 65534)) {
    throw new Error('PORT must be an integer from 1024 to 65534');
  }

  if (publicWsOrigin && !testMode) {
    const endpoint = new URL(publicWsOrigin);
    if (endpoint.protocol !== 'wss:' || endpoint.pathname !== '/' || endpoint.search ||
      endpoint.hash || endpoint.username || endpoint.password) {
      throw new Error('PUBLIC_LOBBY_WS_ORIGIN must be a wss:// origin');
    }
    publicWsOrigin = 'wss://' + endpoint.host;
  }
  const local = http.createServer(app);
  const lobby = createLobbyTransport({ network, testMode, createMapping, publicWsOrigin });
  const lobbyHost = testMode || !network ? '127.0.0.1' : '0.0.0.0';
  let port;
  for (let remaining = fixedPort === null ? 20 : 1; remaining > 0; remaining--) {
    port = fixedPort ?? pickPort();
    try {
      await listen(local, port, '127.0.0.1');
      await listen(lobby.server, port + 1, lobbyHost);
      break;
    } catch (error) {
      await stopListening(local);
      if (remaining === 1 || !['EADDRINUSE', 'EACCES'].includes(error.code)) throw error;
    }
  }

  app.locals.lobbyTransport = lobby;
  const localUrl = `http://127.0.0.1:${port}`;
  console.log(`p2pomodoro main: ${localUrl} | lobby port: ${port + 1}`);

  // LAN/WAN traffic uses a separate listener, so a failed UPnP request never exposes the local listener.
  const external = http.createServer(app);
  let mapping;
  let stopping = false;

  async function localOnly(error) {
    const previous = mapping;
    mapping = undefined;
    await stopListening(external);
    if (error && !stopping) console.warn(`Main UPnP unavailable (${error.message}). Local only: ${localUrl}`);
    await previous?.close();
  }

  const ready = (async () => {
    if (testMode) return;
    if (!network) {
      await localOnly(new Error('No LAN IPv4 interface found'));
      return;
    }
    try {
      mapping = createMapping({ port, address: network.address, name: 'main', onLost: localOnly });
      const ip = await mapping.open();
      if (stopping) return;
      await listen(external, port, network.address);
      if (!stopping) console.log(`p2pomodoro main WAN: http://${ip}:${port}`);
    } catch (error) {
      await localOnly(error);
    }
  })();

  let shutdown;
  function stop() {
    stopping = true;
    shutdown ??= (async () => {
      const stoppingLocal = stopListening(local);
      await Promise.all([ready, lobby.stop(), stoppingLocal]);
      await Promise.all([localOnly(), stopListening(lobby.server)]);
    })();
    return shutdown;
  }

  return { port, lobbyPort: port + 1, localUrl, ready, stop };
}

module.exports = { startServers };
