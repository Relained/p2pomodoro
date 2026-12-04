import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crown,
  LogOut,
  Power,
  Play,
  Pause,
  RotateCcw,
  Coffee,
  Flame,
  Copy,
  Check,
  Users,
  Sliders,
} from 'lucide-react';
import { api } from '../lib/api';
import { SoftLockChat } from './SoftLockChat';
import { Button, Card, Input, Switch, Badge } from './ui';
import { formatClock, formatLocalDate } from '../lib/utils';

export function LobbyRoomView({
  targetLobby,
  currentUser,
  isPreviewMode,
  onCompleteFocus,
  onLeaveRoom,
}) {
  const wsRef = useRef(null);
  const prevHostPhaseRef = useRef('WAITING');

  const [connState, setConnState] = useState(isPreviewMode ? 'CONNECTED' : 'CONNECTING');
  const [connError, setConnError] = useState('');
  const [copied, setCopied] = useState(false);
  const [showInvite, setShowInvite] = useState(false);

  const [lobbyInfo, setLobbyInfo] = useState({
    id: targetLobby.id || null,
    title: targetLobby.title || `${targetLobby.ip}:${targetLobby.port}`,
    hostUserId: targetLobby.hostUserId ?? null,
    hostUsername: targetLobby.hostUsername || 'Host',
    mode: targetLobby.mode || 'LAN',
    ip: targetLobby.ip,
    port: targetLobby.port,
  });

  // Shared Host Timer State
  const [hostTimer, setHostTimer] = useState({
    phase: 'WAITING', // 'WAITING' | 'FOCUS' | 'BREAK'
    focusMinutes: targetLobby.focusMinutes || 25,
    breakMinutes: targetLobby.breakMinutes || 5,
    endsAt: null,
    remainingSeconds: (targetLobby.focusMinutes || 25) * 60,
    isPaused: false,
  });
  const [hostDisplaySeconds, setHostDisplaySeconds] = useState(
    (targetLobby.focusMinutes || 25) * 60
  );

  // Personal Pomodoro Toggle State (요구사항 5)
  const [usePersonalTimer, setUsePersonalTimer] = useState(false);
  const [personalPhase, setPersonalPhase] = useState('FOCUS'); // 'FOCUS' | 'BREAK'
  const [personalFocusMins, setPersonalFocusMins] = useState(25);
  const [personalBreakMins, setPersonalBreakMins] = useState(5);
  const [personalSeconds, setPersonalSeconds] = useState(25 * 60);
  const [personalRunning, setPersonalRunning] = useState(false);

  const [members, setMembers] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);

  const isHost = Boolean(targetLobby.hostToken);
  const wsUrl = targetLobby.wsUrl ||
    `ws://${targetLobby.ip}:${targetLobby.port}${targetLobby.path || `/ws/lobbies/${targetLobby.id}`}`;

  const sendWs = useCallback((payload) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  // Connect to the selected room, or initialize preview data.
  useEffect(() => {
    if (isPreviewMode) {
      setMembers([
        {
          clientId: 'preview-1',
          userId: currentUser.id,
          username: currentUser.username,
          isHost: isHost,
          usePersonalTimer: false,
          activePhase: 'WAITING',
        },
        {
          clientId: 'preview-2',
          userId: 999,
          username: 'Jisoo',
          isHost: !isHost,
          usePersonalTimer: false,
          activePhase: 'WAITING',
        },
      ]);
      setChatMessages([
        {
          id: 'p-msg-1',
          userId: 999,
          username: 'Jisoo',
          text: '안녕하세요! 쉬는 시간마다 여기서 진행 상황 공유해요 :)',
          sentAt: new Date().toISOString(),
        },
      ]);
      return;
    }

    let ws;
    try {
      ws = new WebSocket(wsUrl);
      wsRef.current = ws;
    } catch (err) {
      setConnState('ERROR');
      setConnError(`WebSocket 연결 생성 실패 (${wsUrl}): ${err.message}`);
      return;
    }

    ws.onopen = () => {
      setConnState('CONNECTED');
      const joinPayload = {
        type: 'JOIN',
        userId: currentUser.id,
        username: currentUser.username,
      };
      if (targetLobby.hostToken) {
        joinPayload.hostToken = targetLobby.hostToken;
      }
      ws.send(JSON.stringify(joinPayload));
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'WELCOME') {
          if (msg.lobby) setLobbyInfo((prev) => ({ ...prev, ...msg.lobby }));
          if (msg.timer) {
            prevHostPhaseRef.current = msg.timer.phase;
            setHostTimer(msg.timer);
          }
          if (Array.isArray(msg.members)) setMembers(msg.members);
          if (Array.isArray(msg.chatHistory)) setChatMessages(msg.chatHistory);
        } else if (msg.type === 'TIMER_SYNC' && msg.timer) {
          // Host 타이머가 FOCUS -> BREAK로 자연 완료된 경우 동기화 모드 유저의 포모도로 기록 저장
          if (
            prevHostPhaseRef.current === 'FOCUS' &&
            msg.timer.phase === 'BREAK'
          ) {
            onCompleteFocus?.({
              sessionDate: formatLocalDate(),
              minutes: msg.timer.focusMinutes,
              categoryId: null,
              memo: `[멀티 로비] ${lobbyInfo.title}`,
            });
          }
          prevHostPhaseRef.current = msg.timer.phase;
          setHostTimer(msg.timer);
        } else if (msg.type === 'MEMBERS_SYNC' && Array.isArray(msg.members)) {
          setMembers(msg.members);
        } else if (msg.type === 'CHAT_MESSAGE' && msg.message) {
          setChatMessages((prev) => [...prev, msg.message]);
        } else if (msg.type === 'LOBBY_CLOSED') {
          alert(msg.reason || '호스트가 로비를 종료했습니다.');
          onLeaveRoom();
        }
      } catch (_) {}
    };

    ws.onerror = () => {
      setConnState('ERROR');
      setConnError(`로비 서버(${wsUrl})에 연결할 수 없습니다. 로비 주소와 ID를 확인해주세요.`);
    };

    ws.onclose = () => {
      setConnState((prev) => (prev === 'ERROR' ? 'ERROR' : 'CLOSED'));
    };

    return () => {
      ws.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wsUrl, isPreviewMode]);

  // Tick Host Synced Timer smoothly from endsAt
  useEffect(() => {
    const updateRemaining = () => {
      if (hostTimer.endsAt && !hostTimer.isPaused && hostTimer.phase !== 'WAITING') {
        const diff = Math.max(0, Math.ceil((hostTimer.endsAt - Date.now()) / 1000));
        setHostDisplaySeconds(diff);

        // Preview mode local phase transition
        if (isPreviewMode && diff <= 0) {
          if (hostTimer.phase === 'FOCUS') {
            onCompleteFocus?.({
              sessionDate: formatLocalDate(),
              minutes: hostTimer.focusMinutes,
              categoryId: null,
              memo: `[멀티 로비] ${lobbyInfo.title}`,
            });
            const nextSecs = hostTimer.breakMinutes * 60;
            setHostTimer((t) => ({
              ...t,
              phase: 'BREAK',
              endsAt: Date.now() + nextSecs * 1000,
              remainingSeconds: nextSecs,
            }));
          } else {
            const nextSecs = hostTimer.focusMinutes * 60;
            setHostTimer((t) => ({
              ...t,
              phase: 'WAITING',
              endsAt: null,
              remainingSeconds: nextSecs,
            }));
          }
        }
      } else {
        setHostDisplaySeconds(hostTimer.remainingSeconds ?? hostTimer.focusMinutes * 60);
      }
    };

    updateRemaining();
    const id = setInterval(updateRemaining, 300);
    return () => clearInterval(id);
  }, [hostTimer, isPreviewMode, lobbyInfo.title, onCompleteFocus]);

  // Tick Personal Timer when toggled ON
  useEffect(() => {
    if (!usePersonalTimer || !personalRunning) return;
    const id = setInterval(() => {
      setPersonalSeconds((prev) => {
        if (prev <= 1) {
          setPersonalRunning(false);
          if (personalPhase === 'FOCUS') {
            onCompleteFocus?.({
              sessionDate: formatLocalDate(),
              minutes: personalFocusMins,
              categoryId: null,
              memo: `[로비 개인 타이머] ${lobbyInfo.title}`,
            });
            setPersonalPhase('BREAK');
            return personalBreakMins * 60;
          } else {
            setPersonalPhase('FOCUS');
            return personalFocusMins * 60;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [
    usePersonalTimer,
    personalRunning,
    personalPhase,
    personalFocusMins,
    personalBreakMins,
    lobbyInfo.title,
    onCompleteFocus,
  ]);

  // Determine current user's effective phase for Chat Soft-lock & Member badge
  const myActivePhase = usePersonalTimer
    ? personalRunning
      ? personalPhase
      : 'WAITING'
    : hostTimer.phase === 'FOCUS' && !hostTimer.isPaused
    ? 'FOCUS'
    : hostTimer.phase === 'BREAK'
    ? 'BREAK'
    : 'WAITING';

  // Broadcast member mode update when toggle or personal phase changes
  useEffect(() => {
    sendWs({
      type: 'MEMBER_MODE_UPDATE',
      usePersonalTimer,
      activePhase: myActivePhase,
    });

    if (isPreviewMode) {
      setMembers((prev) =>
        prev.map((m) =>
          m.userId === currentUser.id
            ? { ...m, usePersonalTimer, activePhase: myActivePhase }
            : m
        )
      );
    }
  }, [usePersonalTimer, myActivePhase, sendWs, isPreviewMode, currentUser.id]);

  // Host Controls Handler
  const handleHostAction = (action, extra = {}) => {
    if (isPreviewMode) {
      if (action === 'START_FOCUS') {
        const secs = hostTimer.focusMinutes * 60;
        setHostTimer((t) => ({
          ...t,
          phase: 'FOCUS',
          isPaused: false,
          remainingSeconds: secs,
          endsAt: Date.now() + secs * 1000,
        }));
      } else if (action === 'START_BREAK') {
        const secs = hostTimer.breakMinutes * 60;
        setHostTimer((t) => ({
          ...t,
          phase: 'BREAK',
          isPaused: false,
          remainingSeconds: secs,
          endsAt: Date.now() + secs * 1000,
        }));
      } else if (action === 'PAUSE') {
        setHostTimer((t) => ({
          ...t,
          isPaused: true,
          remainingSeconds: hostDisplaySeconds,
          endsAt: null,
        }));
      } else if (action === 'RESUME') {
        setHostTimer((t) => ({
          ...t,
          isPaused: false,
          endsAt: Date.now() + t.remainingSeconds * 1000,
        }));
      } else if (action === 'RESET') {
        setHostTimer((t) => ({
          ...t,
          phase: 'WAITING',
          isPaused: false,
          endsAt: null,
          remainingSeconds: t.focusMinutes * 60,
        }));
      } else if (action === 'UPDATE_SETTINGS') {
        const fm = Number(extra.focusMinutes) || hostTimer.focusMinutes;
        const bm = Number(extra.breakMinutes) || hostTimer.breakMinutes;
        setHostTimer((t) => ({
          ...t,
          focusMinutes: fm,
          breakMinutes: bm,
          remainingSeconds: t.phase === 'WAITING' ? fm * 60 : t.remainingSeconds,
        }));
      }
      return;
    }

    sendWs({ type: 'HOST_CONTROL', action, ...extra });
  };

  const handleSendChat = (text) => {
    if (isPreviewMode) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `p-msg-${Date.now()}`,
          userId: currentUser.id,
          username: currentUser.username,
          text,
          sentAt: new Date().toISOString(),
        },
      ]);
      return;
    }
    sendWs({ type: 'CHAT_SEND', text });
  };

  const handleDisbandLobby = async () => {
    if (!isPreviewMode && lobbyInfo.id) {
      try {
        await api.closeLobby(lobbyInfo.id);
      } catch (_) {}
    }
    onLeaveRoom();
  };

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(wsUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setShowInvite(true);
    }
  };

  const shownSeconds = usePersonalTimer ? personalSeconds : hostDisplaySeconds;
  const shownPhase = usePersonalTimer ? personalPhase : hostTimer.phase;

  return (
    <div className="space-y-6">
      {/* Top Room Status Bar */}
      <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={lobbyInfo.mode === 'WAN' ? 'wan' : 'lan'}>
              {lobbyInfo.mode}
            </Badge>
            <h2 className="text-lg font-bold text-zinc-100">{lobbyInfo.title}</h2>
            <button
              type="button"
              onClick={copyAddress}
              aria-label="로비 초대 링크 복사"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs font-mono text-zinc-300 hover:border-zinc-700 cursor-pointer"
            >
              {lobbyInfo.ip}:{lobbyInfo.port}
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-zinc-500" />
              )}
            </button>
          </div>
          {showInvite && (
            <input aria-label="로비 초대 링크" className="mt-2 w-full rounded bg-zinc-950 p-1 text-xs text-zinc-200"
              value={wsUrl} readOnly onFocus={(event) => event.target.select()} />
          )}
          <p className="mt-1 text-xs text-zinc-400">
            호스트: <span className="text-zinc-200">{lobbyInfo.hostUsername}</span> ·{' '}
            연결 상태:{' '}
            <span
              className={
                connState === 'CONNECTED' ? 'text-emerald-400' : 'text-amber-400'
              }
            >
              {connState}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isHost && lobbyInfo.id && (
            <Button variant="danger" size="sm" onClick={handleDisbandLobby}>
              <Power className="h-3.5 w-3.5" /> 로비 해체 (서버 닫기)
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={onLeaveRoom}>
            <LogOut className="h-3.5 w-3.5" /> 나가기
          </Button>
        </div>
      </Card>

      {connError && (
        <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-4 text-sm text-red-200">
          {connError}
        </div>
      )}

      {/* Main 12-Col Layout: Left (Dual Timer + Members) / Right (SoftLockChat) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {/* Timer Card */}
          <Card className="p-6">
            {/* Mode Switch Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">
                  {usePersonalTimer
                    ? '나만의 개별 포모도로 타이머'
                    : '호스트 동기화 포모도로 타이머'}
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {usePersonalTimer
                    ? '호스트 설정과 무관하게 내 페이스대로 타이머가 동작합니다'
                    : '호스트가 설정하고 시작한 포모도로 타임에 맞춰 함께 진행합니다'}
                </p>
              </div>

              <label className="flex items-center gap-2.5 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 py-2 cursor-pointer">
                <Sliders className="h-3.5 w-3.5 text-rose-400" />
                <span className="text-xs font-medium text-zinc-200">
                  개별 포모도로 토글
                </span>
                <Switch
                  checked={usePersonalTimer}
                  onCheckedChange={(checked) => {
                    setUsePersonalTimer(checked);
                    if (!checked) setPersonalRunning(false);
                  }}
                />
              </label>
            </div>

            {/* Big Digital Countdown */}
            <div className="my-8 flex flex-col items-center text-center">
              <Badge
                tone={
                  shownPhase === 'FOCUS'
                    ? 'focus'
                    : shownPhase === 'BREAK'
                    ? 'break'
                    : 'neutral'
                }
                className="mb-3 px-3 py-1 text-xs"
              >
                {shownPhase === 'FOCUS'
                  ? 'FOCUS · 집중 시간'
                  : shownPhase === 'BREAK'
                  ? 'BREAK · 휴식 시간'
                  : 'WAITING · 시작 대기'}
              </Badge>

              <div className="font-mono-timer text-6xl font-bold tracking-tight text-zinc-100 sm:text-7xl">
                {formatClock(shownSeconds)}
              </div>

              {/* Controls depending on Personal Mode vs Host Sync Mode */}
              {usePersonalTimer ? (
                <div className="mt-6 space-y-4 w-full max-w-md">
                  <div className="flex justify-center gap-2">
                    <Button
                      variant={personalPhase === 'FOCUS' ? 'primary' : 'emerald'}
                      onClick={() => setPersonalRunning((r) => !r)}
                    >
                      {personalRunning ? (
                        <>
                          <Pause className="h-4 w-4" /> 일시정지
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4" /> 내 타이머 시작
                        </>
                      )}
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setPersonalRunning(false);
                        const next = personalPhase === 'FOCUS' ? 'BREAK' : 'FOCUS';
                        setPersonalPhase(next);
                        setPersonalSeconds(
                          (next === 'FOCUS' ? personalFocusMins : personalBreakMins) * 60
                        );
                      }}
                    >
                      {personalPhase === 'FOCUS' ? '휴식으로 전환' : '집중으로 전환'}
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setPersonalRunning(false);
                        setPersonalSeconds(
                          (personalPhase === 'FOCUS'
                            ? personalFocusMins
                            : personalBreakMins) * 60
                        );
                      }}
                    >
                      <RotateCcw className="h-4 w-4" />
                    </Button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2 text-left">
                    <div>
                      <label className="mb-1 block text-xs text-zinc-400">
                        내 집중 시간(분)
                      </label>
                      <Input
                        type="number"
                        min={1}
                        max={180}
                        disabled={personalRunning}
                        value={personalFocusMins}
                        onChange={(e) => {
                          const v = Math.max(1, Math.min(180, Number(e.target.value) || 1));
                          setPersonalFocusMins(v);
                          if (personalPhase === 'FOCUS') setPersonalSeconds(v * 60);
                        }}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-zinc-400">
                        내 휴식 시간(분)
                      </label>
                      <Input
                        type="number"
                        min={1}
                        max={60}
                        disabled={personalRunning}
                        value={personalBreakMins}
                        onChange={(e) => {
                          const v = Math.max(1, Math.min(60, Number(e.target.value) || 1));
                          setPersonalBreakMins(v);
                          if (personalPhase === 'BREAK') setPersonalSeconds(v * 60);
                        }}
                      />
                    </div>
                  </div>
                </div>
              ) : isHost ? (
                <div className="mt-6 space-y-4 w-full max-w-md">
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button
                      variant="primary"
                      onClick={() => handleHostAction('START_FOCUS')}
                    >
                      <Flame className="h-4 w-4" /> 집중 시작 ({hostTimer.focusMinutes}분)
                    </Button>
                    <Button
                      variant="emerald"
                      onClick={() => handleHostAction('START_BREAK')}
                    >
                      <Coffee className="h-4 w-4" /> 휴식 시작 ({hostTimer.breakMinutes}분)
                    </Button>
                    {hostTimer.phase !== 'WAITING' && (
                      <Button
                        variant="secondary"
                        onClick={() =>
                          handleHostAction(hostTimer.isPaused ? 'RESUME' : 'PAUSE')
                        }
                      >
                        {hostTimer.isPaused ? (
                          <>
                            <Play className="h-4 w-4" /> 재개
                          </>
                        ) : (
                          <>
                            <Pause className="h-4 w-4" /> 일시정지
                          </>
                        )}
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      onClick={() => handleHostAction('RESET')}
                    >
                      <RotateCcw className="h-4 w-4" />
                    </Button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2 text-left">
                    <div>
                      <label className="mb-1 block text-xs text-zinc-400">
                        호스트 집중 설정(분)
                      </label>
                      <Input
                        type="number"
                        min={1}
                        max={180}
                        value={hostTimer.focusMinutes}
                        onChange={(e) =>
                          handleHostAction('UPDATE_SETTINGS', {
                            focusMinutes: Number(e.target.value) || 25,
                            breakMinutes: hostTimer.breakMinutes,
                          })
                        }
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-zinc-400">
                        호스트 휴식 설정(분)
                      </label>
                      <Input
                        type="number"
                        min={1}
                        max={60}
                        value={hostTimer.breakMinutes}
                        onChange={(e) =>
                          handleHostAction('UPDATE_SETTINGS', {
                            focusMinutes: hostTimer.focusMinutes,
                            breakMinutes: Number(e.target.value) || 5,
                          })
                        }
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <p className="mt-4 text-xs text-zinc-400">
                  호스트({lobbyInfo.hostUsername})의 타이머 제어에 맞춰 자동 동기화됩니다.
                  따로 진행하려면 우측 상단의 <strong>개별 포모도로 토글</strong>을 켜세요.
                </p>
              )}
            </div>
          </Card>

          {/* Connected Lobby Members */}
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-zinc-400" />
                <h3 className="text-sm font-semibold text-zinc-100">
                  접속 중인 인원 ({members.length}명)
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {members.map((m) => (
                <div
                  key={m.clientId || m.userId}
                  className="flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-950/60 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2">
                    {m.isHost && <Crown className="h-3.5 w-3.5 text-amber-400" />}
                    <span className="text-sm font-medium text-zinc-200">
                      {m.username}
                    </span>
                    {m.usePersonalTimer && (
                      <span className="text-[10px] rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-400">
                        개인 타이머
                      </span>
                    )}
                  </div>
                  <Badge
                    tone={
                      m.activePhase === 'FOCUS'
                        ? 'focus'
                        : m.activePhase === 'BREAK'
                        ? 'break'
                        : 'neutral'
                    }
                  >
                    {m.activePhase === 'FOCUS'
                      ? '집중 중'
                      : m.activePhase === 'BREAK'
                      ? '휴식 중'
                      : '대기'}
                  </Badge>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Right Col: SoftLockChat (요구사항 6, 7) */}
        <div className="lg:col-span-5">
          <SoftLockChat
            messages={chatMessages}
            currentUserId={currentUser.id}
            isFocusPhase={myActivePhase === 'FOCUS'}
            onSendMessage={handleSendChat}
          />
        </div>
      </div>
    </div>
  );
}
