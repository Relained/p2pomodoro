/**
 * lobbyServer.js — 임시 로비 WebSocket 서버 모듈
 * - 호스트 요청 시 임시 포트를 열어 타이머 동기화 및 휘발성 채팅을 처리하고,
 *   로비 해체 시 포트·소켓·채팅 기록을 모두 메모리에서 소멸시킵니다.
 */

const http = require('http');
const os = require('os');
const { WebSocketServer } = require('ws');
const natUpnp = require('nat-upnp');

function getLocalIp() {
  const interfaces = os.networkInterfaces();
  for (const list of Object.values(interfaces)) {
    if (!list) continue;
    for (const iface of list) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

function isPrivateIp(ip) {
  if (!ip || typeof ip !== 'string') return true;
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  return false;
}

function openWanPort(port) {
  return new Promise((resolve, reject) => {
    const client = natUpnp.createClient();
    let settled = false;

    const finish = (err, externalIp) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        client.close();
      } catch (_) {}
      if (err) reject(err);
      else resolve(externalIp);
    };

    const timer = setTimeout(() => {
      finish(new Error('WAN 외부 포트를 개방할 수 없는 네트워크 환경입니다 (UPnP 응답 시간 초과).'));
    }, 4500);

    client.portMapping(
      {
        public: port,
        private: port,
        ttl: 1800,
        description: 'p2pomodoro-lobby',
      },
      (mapErr) => {
        if (mapErr) {
          return finish(
            new Error('WAN 외부 포트를 개방할 수 없는 네트워크 환경입니다 (공유기 UPnP 미지원).')
          );
        }

        client.externalIp((ipErr, ip) => {
          if (ipErr || isPrivateIp(ip)) {
            const unmapClient = natUpnp.createClient();
            unmapClient.portUnmapping({ public: port }, () => {
              try {
                unmapClient.close();
              } catch (_) {}
            });
            return finish(
              new Error('WAN 공인 IP를 할당받을 수 없는 환경입니다 (사설망/CGNAT).')
            );
          }
          finish(null, ip);
        });
      }
    );
  });
}

function closeWanPort(port) {
  return new Promise((resolve) => {
    const client = natUpnp.createClient();
    const timer = setTimeout(() => {
      try {
        client.close();
      } catch (_) {}
      resolve();
    }, 1500);

    client.portUnmapping({ public: port }, () => {
      clearTimeout(timer);
      try {
        client.close();
      } catch (_) {}
      resolve();
    });
  });
}

async function createLobbyServer(options) {
  const {
    lobbyId,
    hostUserId,
    hostUsername,
    hostToken,
    title,
    mode,
    port = 0,
    focusMinutes,
    breakMinutes,
    onStateChange,
  } = options;

  const httpServer = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ lobbyId, title, status: 'ok' }));
  });
  const wss = new WebSocketServer({ server: httpServer });

  // 1. 지정 포트(또는 빈 포트 0) 바인딩
  const actualPort = await new Promise((resolve, reject) => {
    httpServer.once('error', () => {
      reject(new Error('해당 포트를 열 수 없습니다. 다른 포트 번호를 사용해주세요.'));
    });
    httpServer.listen(port, '0.0.0.0', () => {
      resolve(httpServer.address().port);
    });
  });

  // 2. LAN / WAN 네트워크 주소 확정 (WAN 실패 시 폴백 없이 즉시 서버 닫고 에러 반환)
  let publicIp = '';
  let wanMapped = false;

  if (mode === 'LAN') {
    publicIp = getLocalIp();
  } else {
    try {
      publicIp = await openWanPort(actualPort);
      wanMapped = true;
    } catch (err) {
      wss.close();
      await new Promise((r) => httpServer.close(r));
      throw err;
    }
  }

  // 3. 로비 런타임 메모리 상태 (로비 해체 시 클로저와 함께 자동 소멸)
  const timer = {
    phase: 'WAITING', // 'WAITING' | 'FOCUS' | 'BREAK'
    focusMinutes,
    breakMinutes,
    endsAt: null,
    remainingSeconds: focusMinutes * 60,
    isPaused: false,
  };

  const members = new Map(); // key: ws, value: 참가자 객체
  const chatHistory = [];    // 휴식 채팅 기록 (DB 미저장, 로비 종료 시 삭제)
  let clientSeq = 1;
  let msgSeq = 1;
  let closed = false;

  function broadcast(payload) {
    const raw = JSON.stringify(payload);
    for (const client of wss.clients) {
      if (client.readyState === 1) {
        client.send(raw);
      }
    }
  }

  function getMembersList() {
    return Array.from(members.values());
  }

  function syncLobbyMeta() {
    if (onStateChange) {
      onStateChange({
        memberCount: members.size,
        phase: timer.phase,
        focusMinutes: timer.focusMinutes,
        breakMinutes: timer.breakMinutes,
      });
    }
  }

  function refreshSyncedMemberPhases() {
    const hostEffectivePhase =
      timer.phase === 'FOCUS' && !timer.isPaused
        ? 'FOCUS'
        : timer.phase === 'BREAK'
        ? 'BREAK'
        : 'WAITING';

    for (const m of members.values()) {
      if (!m.usePersonalTimer) {
        m.activePhase = hostEffectivePhase;
      }
    }
  }

  const tickInterval = setInterval(() => {
    if (!timer.endsAt || timer.isPaused || timer.phase === 'WAITING') return;

    const remaining = Math.max(0, Math.ceil((timer.endsAt - Date.now()) / 1000));
    timer.remainingSeconds = remaining;

    if (remaining <= 0) {
      if (timer.phase === 'FOCUS') {
        timer.phase = 'BREAK';
        timer.remainingSeconds = timer.breakMinutes * 60;
        timer.endsAt = Date.now() + timer.remainingSeconds * 1000;
      } else {
        timer.phase = 'WAITING';
        timer.remainingSeconds = timer.focusMinutes * 60;
        timer.endsAt = null;
      }
      refreshSyncedMemberPhases();
      syncLobbyMeta();
      broadcast({ type: 'TIMER_SYNC', timer });
      broadcast({ type: 'MEMBERS_SYNC', members: getMembersList() });
    }
  }, 1000);

  wss.on('connection', (ws) => {
    ws.isHost = false;

    ws.on('message', (rawBuffer) => {
      let msg;
      try {
        msg = JSON.parse(rawBuffer.toString());
      } catch (_) {
        return;
      }

      if (msg.type === 'JOIN') {
        const verifiedHost = Boolean(hostToken && msg.hostToken === hostToken);
        ws.isHost = verifiedHost;

        const hostEffectivePhase =
          timer.phase === 'FOCUS' && !timer.isPaused
            ? 'FOCUS'
            : timer.phase === 'BREAK'
            ? 'BREAK'
            : 'WAITING';

        const member = {
          clientId: `c-${clientSeq++}`,
          userId: Number(msg.userId) || 0,
          username:
            typeof msg.username === 'string' && msg.username.trim()
              ? msg.username.trim().slice(0, 30)
              : 'Guest',
          isHost: verifiedHost,
          usePersonalTimer: false,
          activePhase: hostEffectivePhase,
        };
        members.set(ws, member);
        syncLobbyMeta();

        if (timer.endsAt && !timer.isPaused) {
          timer.remainingSeconds = Math.max(
            0,
            Math.ceil((timer.endsAt - Date.now()) / 1000)
          );
        }

        ws.send(
          JSON.stringify({
            type: 'WELCOME',
            lobby: {
              id: lobbyId,
              title,
              hostUserId,
              hostUsername,
              mode,
              ip: publicIp,
              port: actualPort,
            },
            timer,
            members: getMembersList(),
            chatHistory,
          })
        );

        broadcast({ type: 'MEMBERS_SYNC', members: getMembersList() });
        return;
      }

      const sender = members.get(ws);
      if (!sender) return;

      if (msg.type === 'HOST_CONTROL') {
        if (!ws.isHost) return;

        const action = msg.action;
        if (action === 'START_FOCUS') {
          timer.phase = 'FOCUS';
          timer.isPaused = false;
          timer.remainingSeconds = timer.focusMinutes * 60;
          timer.endsAt = Date.now() + timer.remainingSeconds * 1000;
        } else if (action === 'START_BREAK') {
          timer.phase = 'BREAK';
          timer.isPaused = false;
          timer.remainingSeconds = timer.breakMinutes * 60;
          timer.endsAt = Date.now() + timer.remainingSeconds * 1000;
        } else if (action === 'PAUSE') {
          if (timer.endsAt && !timer.isPaused) {
            timer.remainingSeconds = Math.max(
              0,
              Math.ceil((timer.endsAt - Date.now()) / 1000)
            );
            timer.isPaused = true;
            timer.endsAt = null;
          }
        } else if (action === 'RESUME') {
          if (timer.isPaused && timer.phase !== 'WAITING') {
            timer.isPaused = false;
            timer.endsAt = Date.now() + timer.remainingSeconds * 1000;
          }
        } else if (action === 'RESET') {
          timer.phase = 'WAITING';
          timer.isPaused = false;
          timer.endsAt = null;
          timer.remainingSeconds = timer.focusMinutes * 60;
        } else if (action === 'UPDATE_SETTINGS') {
          const fm = Number(msg.focusMinutes);
          const bm = Number(msg.breakMinutes);
          if (Number.isInteger(fm) && fm >= 1 && fm <= 180) {
            timer.focusMinutes = fm;
            if (timer.phase === 'WAITING') {
              timer.remainingSeconds = fm * 60;
            }
          }
          if (Number.isInteger(bm) && bm >= 1 && bm <= 60) {
            timer.breakMinutes = bm;
          }
        }

        refreshSyncedMemberPhases();
        syncLobbyMeta();
        broadcast({ type: 'TIMER_SYNC', timer });
        broadcast({ type: 'MEMBERS_SYNC', members: getMembersList() });
        return;
      }

      if (msg.type === 'MEMBER_MODE_UPDATE') {
        sender.usePersonalTimer = Boolean(msg.usePersonalTimer);
        if (['WAITING', 'FOCUS', 'BREAK'].includes(msg.activePhase)) {
          sender.activePhase = msg.activePhase;
        }
        broadcast({ type: 'MEMBERS_SYNC', members: getMembersList() });
        return;
      }

      if (msg.type === 'CHAT_SEND') {
        if (typeof msg.text !== 'string') return;
        const cleanText = msg.text.trim();
        if (!cleanText || cleanText.length > 500) return;

        const message = {
          id: `m-${Date.now()}-${msgSeq++}`,
          userId: sender.userId,
          username: sender.username,
          text: cleanText,
          sentAt: new Date().toISOString(),
        };
        chatHistory.push(message);
        broadcast({ type: 'CHAT_MESSAGE', message });
      }
    });

    ws.on('close', () => {
      if (members.has(ws)) {
        members.delete(ws);
        syncLobbyMeta();
        broadcast({ type: 'MEMBERS_SYNC', members: getMembersList() });
      }
    });
  });

  async function close() {
    if (closed) return;
    closed = true;

    clearInterval(tickInterval);
    broadcast({ type: 'LOBBY_CLOSED', reason: 'Host closed the lobby' });

    for (const client of wss.clients) {
      try {
        client.close();
      } catch (_) {}
    }

    members.clear();
    chatHistory.length = 0;

    await new Promise((resolve) => wss.close(resolve));
    await new Promise((resolve) => httpServer.close(resolve));

    if (wanMapped) {
      await closeWanPort(actualPort);
    }
  }

  return {
    ip: publicIp,
    localIp: '127.0.0.1',
    port: actualPort,
    mode,
    close,
  };
}

module.exports = { createLobbyServer };
