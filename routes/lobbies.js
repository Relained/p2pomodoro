const express = require('express');
const crypto = require('node:crypto');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();

function formatLobby({ transport, hostToken, ...lobby }, currentUserId) {
  if (lobby.hostUserId === currentUserId) lobby.hostToken = hostToken;
  return lobby;
}

router.get('/lobbies', requireAuth, (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const active = req.app.locals.lobbyTransport?.list() || [];
  const lobbies = active
    .filter((room) => room.title.toLowerCase().includes(q) || room.hostUsername.toLowerCase().includes(q))
    .map((room) => formatLobby(room, req.session.userId));
  return res.json({ lobbies });
});

router.post('/lobbies/host', requireAuth, async (req, res, next) => {
  const { title, mode, port, focusMinutes, breakMinutes } = req.body || {};

  if (typeof title !== 'string' || title.trim() === '' || title.trim().length > 60) {
    return res.status(400).json({ error: 'Invalid lobby title' });
  }
  if (mode !== 'LAN' && mode !== 'WAN') {
    return res.status(400).json({ error: 'Mode must be LAN or WAN' });
  }
  if (!Number.isInteger(focusMinutes) || focusMinutes < 1 || focusMinutes > 180) {
    return res.status(400).json({ error: 'Invalid focusMinutes (1-180)' });
  }
  if (!Number.isInteger(breakMinutes) || breakMinutes < 1 || breakMinutes > 60) {
    return res.status(400).json({ error: 'Invalid breakMinutes (1-60)' });
  }
  if (port !== undefined && port !== 0) {
    return res.status(400).json({ error: 'Lobby port is assigned by the server' });
  }

  const transport = req.app.locals.lobbyTransport;
  if (!transport) return res.status(503).json({ error: 'Lobby server is unavailable' });

  const { userId, username, authEpoch } = req.session;
  const newRoom = {
    id: `${mode === 'WAN' ? 'wan-' : ''}${crypto.randomUUID()}`,
    hostUserId: userId,
    hostUsername: username || `User-${userId}`,
    hostToken: crypto.randomBytes(16).toString('hex'),
    title: title.trim(),
    mode,
    focusMinutes,
    breakMinutes,
    memberCount: 0,
    phase: 'WAITING',
    createdAt: new Date().toISOString(),
  };

  try {
    const { room, status, error } = await transport.create(newRoom, () =>
      !res.destroyed && authEpoch === req.app.locals.authEpoch);
    if (!room) return res.status(status).json({ error });
    return res.status(201).json({ lobby: formatLobby(room, userId) });
  } catch (error) {
    return next(error);
  }
});

router.delete('/lobbies/:id', requireAuth, async (req, res, next) => {
  try {
    const status = await req.app.locals.lobbyTransport?.remove(req.params.id, req.session.userId);
    if (!status || status === 404) return res.status(404).json({ error: 'Lobby not found' });
    if (status === 403) return res.status(403).json({ error: 'Forbidden' });
    return res.json({ message: 'Lobby closed' });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
