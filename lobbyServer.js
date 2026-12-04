/**
 * lobbyServer.js — 임시 로비 WebSocket 서버 모듈
 * - 공유 리스너에서 로비별 소켓, 타이머와 휘발성 채팅을 관리합니다.
 */

const { WebSocketServer } = require('ws');

function createLobbyServer(options) {
  const {
    lobbyId,
    hostUserId,
    hostUsername,
    hostToken,
    title,
    mode,
    ip,
    port,
    focusMinutes,
    breakMinutes,
    onStateChange,
  } = options;
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16384 });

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
    ws.on('error', () => ws.terminate());

    ws.on('message', (rawBuffer) => {
      let msg;
      try {
        msg = JSON.parse(rawBuffer.toString());
      } catch (_) {
        return;
      }
      if (!msg || typeof msg !== 'object') return;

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
              ip,
              port,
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

    const disconnect = setTimeout(() => {
      for (const client of wss.clients) client.terminate();
    }, 500);
    await new Promise((resolve) => wss.close(resolve));
    clearTimeout(disconnect);
  }

  return {
    ip,
    port,
    mode,
    close,
    upgrade(req, socket, head) {
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws));
    },
  };
}

module.exports = { createLobbyServer };
