import React, { useEffect, useState } from 'react';
import {
  Search,
  RefreshCw,
  Radio,
  Globe,
  Wifi,
  PlugZap,
  Users,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';
import { api } from '../lib/api';
import { Button, Card, Input, Modal, Badge } from './ui';

export function LobbyBrowserView({
  isPreviewMode,
  currentUser,
  onJoinLobbyEndpoint,
}) {
  const [query, setQuery] = useState('');
  const [lobbies, setLobbies] = useState([]);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState('');

  // Direct IP + Port Join (요구사항 4)
  const [directIp, setDirectIp] = useState('');
  const [directPort, setDirectPort] = useState('');
  const [directError, setDirectError] = useState('');

  // Host Modal State (요구사항 3: WAN / LAN 선택, WAN 실패 시 폴백 없음)
  const [hostModalOpen, setHostModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState('LAN'); // 'LAN' | 'WAN'
  const [customPort, setCustomPort] = useState('');
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [hosting, setHosting] = useState(false);
  const [hostError, setHostError] = useState('');

  const fetchLobbies = async (search = query) => {
    if (isPreviewMode) {
      setLobbies([
        {
          id: 'preview-lobby-1',
          hostUserId: 99,
          hostUsername: 'Minjun',
          title: '기말고사 웹프 집중방 (미리보기)',
          mode: 'LAN',
          ip: '192.168.0.24',
          port: 54120,
          focusMinutes: 25,
          breakMinutes: 5,
          memberCount: 3,
          phase: 'FOCUS',
        },
      ]);
      return;
    }

    setLoading(true);
    setListError('');
    try {
      const { data } = await api.listLobbies(search);
      setLobbies(data.lobbies || []);
    } catch (err) {
      setListError(`[HTTP ${err.status}] ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLobbies('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPreviewMode]);

  const handleSearch = (e) => {
    e.preventDefault();
    fetchLobbies(query.trim());
  };

  const handleDirectConnect = (e) => {
    e.preventDefault();
    setDirectError('');
    const ip = directIp.trim();
    const portNum = Number(directPort);
    if (!ip || !Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      setDirectError('유효한 IP 주소와 포트 번호(1~65535)를 입력해주세요.');
      return;
    }
    onJoinLobbyEndpoint({
      id: null,
      ip,
      port: portNum,
      title: `${ip}:${portNum}`,
      mode: 'DIRECT',
    });
  };

  const handleCreateHost = async (e) => {
    e.preventDefault();
    setHostError('');

    if (isPreviewMode) {
      if (mode === 'WAN') {
        setHostError(
          'WAN 외부 포트를 개방할 수 없는 네트워크 환경입니다. (폴백 미적용 — 이전 화면으로 돌아가거나 LAN을 선택하세요)'
        );
        return;
      }
      setHostModalOpen(false);
      onJoinLobbyEndpoint({
        id: 'preview-hosted',
        hostUserId: currentUser.id,
        hostUsername: currentUser.username,
        hostToken: 'preview-host-token',
        title: title.trim() || `${currentUser.username}의 포모도로 로비`,
        mode: 'LAN',
        ip: '192.168.0.15',
        port: Number(customPort) || 53210,
        focusMinutes: Number(focusMinutes),
        breakMinutes: Number(breakMinutes),
      });
      return;
    }

    setHosting(true);
    try {
      const payload = {
        title: title.trim(),
        mode,
        port: customPort ? Number(customPort) : 0,
        focusMinutes: Number(focusMinutes),
        breakMinutes: Number(breakMinutes),
      };
      const { data } = await api.hostLobby(payload);
      setHostModalOpen(false);
      onJoinLobbyEndpoint(data.lobby);
    } catch (err) {
      // WAN 불가능 시 폴백하지 않고 에러 표시 후 그대로 호스트 선택 창/이전 화면에 머무름
      setHostError(`[HTTP ${err.status}] ${err.message}`);
    } finally {
      setHosting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Host Lobby Card */}
        <Card className="p-6 lg:col-span-2 flex flex-col justify-between bg-gradient-to-br from-zinc-900/90 to-rose-950/20">
          <div>
            <Badge tone="focus" className="mb-3">
              <Radio className="h-3 w-3" /> P2P Ephemeral Host
            </Badge>
            <h2 className="text-xl font-bold text-zinc-100">
              직접 포모도로 로비 호스팅하기
            </h2>
            <p className="mt-1.5 text-sm text-zinc-400 leading-relaxed">
              내 환경에 일시적인 로비 서버(LAN 또는 WAN)를 열고 포모도로 서버 목록에
              알립니다. 로비를 닫으면 열린 포트와 채팅 기록이 즉시 사라집니다.
            </p>
          </div>
          <div className="mt-6">
            <Button
              size="lg"
              onClick={() => {
                setHostError('');
                setTitle(`${currentUser.username}의 집중 스터디`);
                setHostModalOpen(true);
              }}
            >
              <Radio className="h-4 w-4" /> 새 로비 호스팅 열기
            </Button>
          </div>
        </Card>

        {/* Direct IP + Port Connect Card */}
        <Card className="p-6">
          <div className="flex items-center gap-2 mb-2">
            <PlugZap className="h-4 w-4 text-amber-400" />
            <h3 className="text-base font-semibold text-zinc-100">
              IP + Port 직접 접속
            </h3>
          </div>
          <p className="text-xs text-zinc-400 mb-4">
            서버 목록 검색 없이 호스트의 IP와 포트를 직접 입력해 들어갑니다.
          </p>

          <form onSubmit={handleDirectConnect} className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <Input
                placeholder="IP (예: 192.168.0.15)"
                value={directIp}
                onChange={(e) => setDirectIp(e.target.value)}
                className="col-span-2"
              />
              <Input
                placeholder="Port"
                type="number"
                min={1}
                max={65535}
                value={directPort}
                onChange={(e) => setDirectPort(e.target.value)}
              />
            </div>
            {directError && (
              <p className="text-xs text-red-400">{directError}</p>
            )}
            <Button type="submit" variant="secondary" className="w-full">
              직접 접속하기 <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </form>
        </Card>
      </div>

      {/* Server Lobby Directory & Search */}
      <Card className="p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-5">
          <div>
            <h3 className="text-base font-semibold text-zinc-100">
              열려 있는 포모도로 로비 검색
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              포모도로 서버에 등록된 활성 로비를 검색하여 바로 참가할 수 있습니다
            </p>
          </div>

          <form onSubmit={handleSearch} className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
              <Input
                placeholder="방 제목 또는 호스트 검색..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-9 w-56 sm:w-64 py-2"
              />
            </div>
            <Button type="submit" variant="secondary" size="md">
              검색
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={() => fetchLobbies(query.trim())}
              title="목록 새로고침"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </form>
        </div>

        {listError && (
          <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            {listError}
          </div>
        )}

        {lobbies.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 py-14 text-center text-sm text-zinc-500">
            현재 열려 있는 로비가 없습니다. 첫 번째 로비를 호스팅해보세요!
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {lobbies.map((lobby) => (
              <div
                key={lobby.id}
                className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-950/70 p-5 hover:border-zinc-700 transition-all"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <Badge tone={lobby.mode === 'WAN' ? 'wan' : 'lan'}>
                        {lobby.mode === 'WAN' ? (
                          <Globe className="h-3 w-3" />
                        ) : (
                          <Wifi className="h-3 w-3" />
                        )}
                        {lobby.mode}
                      </Badge>
                      <Badge
                        tone={
                          lobby.phase === 'FOCUS'
                            ? 'focus'
                            : lobby.phase === 'BREAK'
                            ? 'break'
                            : 'neutral'
                        }
                      >
                        {lobby.phase === 'FOCUS'
                          ? '집중 중'
                          : lobby.phase === 'BREAK'
                          ? '휴식 중'
                          : '대기 중'}
                      </Badge>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                      <Users className="h-3.5 w-3.5" />
                      {lobby.memberCount}명
                    </span>
                  </div>

                  <h4 className="text-base font-semibold text-zinc-100">
                    {lobby.title}
                  </h4>
                  <p className="mt-1 text-xs text-zinc-400">
                    호스트: <span className="text-zinc-200">{lobby.hostUsername}</span> ·{' '}
                    집중 {lobby.focusMinutes}분 / 휴식 {lobby.breakMinutes}분
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-zinc-800/80 pt-3">
                  <code className="text-xs text-zinc-400">
                    {lobby.ip}:{lobby.port}
                  </code>
                  <Button
                    size="sm"
                    onClick={() => onJoinLobbyEndpoint(lobby)}
                  >
                    로비 입장
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Host Lobby Modal (WAN / LAN explicit selection without fallback) */}
      <Modal
        open={hostModalOpen}
        onOpenChange={setHostModalOpen}
        title="포모도로 로비 호스팅 설정"
        description="외부에 일시적으로 열 네트워크 방식(LAN 또는 WAN)과 기본 타이머를 설정하세요."
      >
        <form onSubmit={handleCreateHost} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              로비 이름
            </label>
            <Input
              required
              maxLength={60}
              placeholder="예: 알고리즘 2시간 뽀개기"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          {/* Explicit LAN vs WAN Mode Selection */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              네트워크 개방 모드 선택 (폴백 없음)
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setMode('LAN');
                  setHostError('');
                }}
                className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                  mode === 'LAN'
                    ? 'border-amber-500/70 bg-amber-500/10 text-amber-100'
                    : 'border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <Wifi className="h-4 w-4 text-amber-400" />
                  LAN 호스팅
                </div>
                <p className="mt-1 text-[11px] leading-relaxed opacity-85">
                  같은 로컬 네트워크(공유기/캠퍼스망) 내 사용자들과 빠르게 연결합니다.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('WAN');
                  setHostError('');
                }}
                className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                  mode === 'WAN'
                    ? 'border-sky-500/70 bg-sky-500/10 text-sky-100'
                    : 'border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <Globe className="h-4 w-4 text-sky-400" />
                  WAN 호스팅
                </div>
                <p className="mt-1 text-[11px] leading-relaxed opacity-85">
                  UPnP로 외부 공인 포트를 개방합니다. 개방 불가 시 LAN으로 전환하지 않고 중단합니다.
                </p>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                집중 시간(분)
              </label>
              <Input
                type="number"
                min={1}
                max={180}
                required
                value={focusMinutes}
                onChange={(e) => setFocusMinutes(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                휴식 시간(분)
              </label>
              <Input
                type="number"
                min={1}
                max={60}
                required
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                포트 (비우면 자동)
              </label>
              <Input
                type="number"
                min={1024}
                max={65535}
                placeholder="자동 할당"
                value={customPort}
                onChange={(e) => setCustomPort(e.target.value)}
              />
            </div>
          </div>

          {hostError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-500/35 bg-red-500/10 p-3.5 text-xs text-red-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
              <div>
                <p className="font-semibold text-red-300">호스팅 개방 실패</p>
                <p className="mt-0.5">{hostError}</p>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setHostModalOpen(false)}
            >
              돌아가기
            </Button>
            <Button type="submit" disabled={hosting}>
              {hosting ? `${mode} 포트 개방 중...` : `${mode} 로비 열기`}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
