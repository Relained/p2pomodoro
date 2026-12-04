/**
 * routes/lobbies.js — 로비 검색 및 임시 서버 호스팅 API
 */

const express = require('express');
const crypto = require('crypto');
const requireAuth = require('../middleware/requireAuth');
const { createLobbyServer } = require('../lobbyServer');

const router = express.Router();
router.use(requireAuth);

const activeLobbies = [];

function formatLobby(lobby, currentUserId) {
  const isHost = lobby.hostUserId === currentUserId;

  const result = {
    id: lobby.id,
    hostUserId: lobby.hostUserId,
    hostUsername: lobby.hostUsername,
    title: lobby.title,
    mode: lobby.mode,
    ip: lobby.ip,
    connectIp: isHost ? '127.0.0.1' : lobby.ip,
    port: lobby.port,
    focusMinutes: lobby.focusMinutes,
    breakMinutes: lobby.breakMinutes,
    memberCount: lobby.memberCount,
    phase: lobby.phase,
    createdAt: lobby.createdAt,
  };

  if (isHost) {
    result.hostToken = lobby.hostToken;
  }

  return result;
}

// 1. 열려 있는 로비 목록 조회 및 검색
router.get('/lobbies', (req, res) => {
  const userId = req.session.userId;
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

  const filtered = q
    ? activeLobbies.filter(
        (l) =>
          l.title.toLowerCase().includes(q) ||
          l.hostUsername.toLowerCase().includes(q)
      )
    : activeLobbies;

  const lobbies = filtered.map((l) => formatLobby(l, userId));
  return res.status(200).json({ lobbies });
});

// 2. 임시 로비 서버(LAN / WAN) 개방 및 목록 등록
router.post('/lobbies/host', async (req, res) => {
  const userId = req.session.userId;
  const username = req.session.username || `User-${userId}`;
  const { title, mode, port, focusMinutes, breakMinutes } = req.body;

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

  const targetPort = port === undefined || port === null || port === '' ? 0 : port;
  if (
    !Number.isInteger(targetPort) ||
    (targetPort !== 0 && (targetPort < 1024 || targetPort > 65535))
  ) {
    return res.status(400).json({ error: 'Invalid port (0 or 1024-65535)' });
  }

  const alreadyHosting = activeLobbies.find((l) => l.hostUserId === userId);
  if (alreadyHosting) {
    return res.status(409).json({ error: 'You are already hosting an active lobby' });
  }

  const lobbyId = `lobby-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const hostToken = crypto.randomBytes(16).toString('hex');

  const newLobby = {
    id: lobbyId,
    hostUserId: userId,
    hostUsername: username,
    hostToken,
    title: title.trim(),
    mode,
    ip: '',
    port: 0,
    focusMinutes,
    breakMinutes,
    memberCount: 0,
    phase: 'WAITING',
    createdAt: new Date().toISOString(),
    close: null,
  };

  try {
    // WAN 개방 실패 시 폴백하지 않고 catch 블록으로 이동하여 400 반환
    const serverInstance = await createLobbyServer({
      lobbyId,
      hostUserId: userId,
      hostUsername: username,
      hostToken,
      title: newLobby.title,
      mode,
      port: targetPort,
      focusMinutes,
      breakMinutes,
      onStateChange: (patch) => {
        Object.assign(newLobby, patch);
      },
    });

    newLobby.ip = serverInstance.ip;
    newLobby.port = serverInstance.port;
    newLobby.close = serverInstance.close;

    activeLobbies.push(newLobby);
    return res.status(201).json({ lobby: formatLobby(newLobby, userId) });
  } catch (err) {
    return res.status(400).json({
      error: err.message || 'Failed to open lobby server',
    });
  }
});

router.delete('/lobbies/:id', async (req, res) => {
  const userId = req.session.userId;
  const lobbyId = req.params.id;

  const idx = activeLobbies.findIndex((l) => l.id === lobbyId);
  if (idx === -1) {
    return res.status(404).json({ error: 'Lobby not found' });
  }

  const lobby = activeLobbies[idx];
  if (lobby.hostUserId !== userId) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  activeLobbies.splice(idx, 1);
  if (lobby.close) {
    await lobby.close();
  }

  return res.status(200).json({ message: 'Lobby closed' });
});

module.exports = router;
