const http = require('node:http');
const { BlockList } = require('node:net');
const { createLobbyServer } = require('../lobbyServer');

function createLobbyTransport({ network, testMode, createMapping, publicWsOrigin }) {
  const rooms = new Map();
  const allowed = new BlockList();
  allowed.addAddress('127.0.0.1');
  if (network?.cidr && !testMode) {
    const [, prefix] = network.cidr.split('/');
    allowed.addSubnet(network.address, Number(prefix));
  }

  const server = http.createServer((_req, res) => res.writeHead(404).end());
  server.on('upgrade', (req, socket, head) => {
    const id = /^\/ws\/(?:lobbies|wan)\/([\w-]+)$/.exec(req.url)?.[1];
    const room = rooms.get(id);
    if (!room || req.url !== room.path || (room.mode === 'LAN' && !allowed.check(socket.remoteAddress))) {
      socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      return;
    }
    room.transport.upgrade(req, socket, head);
  });

  let mapping;
  let wanIp;
  let pending = Promise.resolve();
  let stopped = false;

  const run = (task) => {
    const result = pending.then(task);
    pending = result.catch(() => {});
    return result;
  };

  async function closeMapping() {
    const current = mapping;
    mapping = undefined;
    wanIp = undefined;
    await current?.close();
  }

  async function closeRooms(selection) {
    for (const room of selection) rooms.delete(room.id);
    await Promise.all(selection.map((room) => room.transport.close()));
    if (![...rooms.values()].some((room) => room.mode === 'WAN')) await closeMapping();
  }

  function onMappingLost(error) {
    console.warn(`WAN lobby mapping lost: ${error.message}`);
    return run(() => closeRooms([...rooms.values()].filter((room) => room.mode === 'WAN')));
  }

  function create(room, canCreate) {
    return run(async () => {
      if (stopped || !canCreate()) return { status: 409, error: 'Lobby creation was cancelled' };
      if ([...rooms.values()].some((active) => active.hostUserId === room.hostUserId)) {
        return { status: 409, error: 'You are already hosting an active lobby' };
      }
      const port = server.address().port;
      if (room.mode === 'WAN' && !wanIp) {
        if (testMode || !network) return { status: 400, error: 'WAN is unavailable on this server' };
        mapping = createMapping({ port, address: network.address, name: 'lobby', onLost: onMappingLost });
        try {
          wanIp = await mapping.open();
        } catch (error) {
          await closeMapping();
          return { status: 400, error: `WAN 외부 포트를 개방할 수 없습니다 (${error.message})` };
        }
      }
      if (stopped || !canCreate()) {
        if (![...rooms.values()].some((active) => active.mode === 'WAN')) await closeMapping();
        return { status: 409, error: 'Lobby creation was cancelled' };
      }
      room.ip = room.mode === 'WAN' ? wanIp : (testMode ? '127.0.0.1' : network?.address || '127.0.0.1');
      room.port = port;
      room.path = `/ws/${room.mode === 'WAN' ? 'wan' : 'lobbies'}/${room.id}`;
      if (room.mode === 'WAN' && publicWsOrigin) room.wsUrl = `${publicWsOrigin}${room.path}`;
      room.transport = createLobbyServer({ ...room, lobbyId: room.id, onStateChange: (patch) => Object.assign(room, patch) });
      rooms.set(room.id, room);
      return { room };
    });
  }

  function remove(id, userId) {
    return run(async () => {
      const room = rooms.get(id);
      if (!room) return 404;
      if (room.hostUserId !== userId) return 403;
      await closeRooms([room]);
      return 200;
    });
  }

  return {
    server,
    list: () => [...rooms.values()],
    create,
    remove,
    clear: () => run(() => closeRooms([...rooms.values()])),
    async stop() {
      stopped = true;
      await run(() => closeRooms([...rooms.values()]));
    },
  };
}

module.exports = { createLobbyTransport };
