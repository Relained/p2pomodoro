import React, { useCallback, useEffect, useState } from 'react';
import {
  Timer,
  LayoutDashboard,
  Users,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { api } from './lib/api';
import { formatLocalDate } from './lib/utils';
import { AuthView } from './components/AuthView';
import { DashboardView } from './components/DashboardView';
import { SoloTimerView } from './components/SoloTimerView';
import { LobbyBrowserView } from './components/LobbyBrowserView';
import { LobbyRoomView } from './components/LobbyRoomView';
import { Button, Badge } from './components/ui';

function buildPreviewSeed() {
  const dailyCounts = [];
  const today = new Date();
  let totalCount = 0;
  let totalMinutes = 0;
  let recentCount = 0;

  for (let i = 150; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const seed = (i * 17 + 11) % 10;
    const count = seed < 3 ? 0 : seed < 6 ? 2 : seed < 8 ? 4 : 7;
    if (count > 0) {
      const dateStr = formatLocalDate(d);
      const minutes = count * 25;
      dailyCounts.push({ date: dateStr, count, minutes });
      totalCount += count;
      totalMinutes += minutes;
      if (i < 30) recentCount += count;
    }
  }

  return {
    stats: {
      totalCount,
      totalMinutes,
      dailyAverage: Math.round((recentCount / 30) * 100) / 100,
      dailyCounts,
    },
    categories: [
      { id: 1, name: '웹프로그래밍', color: '#ef4444' },
      { id: 2, name: '알고리즘', color: '#10b981' },
      { id: 3, name: '영어 리딩', color: '#3b82f6' },
    ],
    pomodoros: [
      {
        id: 101,
        categoryId: 1,
        categoryName: '웹프로그래밍',
        categoryColor: '#ef4444',
        sessionDate: formatLocalDate(),
        minutes: 25,
        memo: 'Express 세션 및 파라미터 SQL 복습',
      },
      {
        id: 102,
        categoryId: 2,
        categoryName: '알고리즘',
        categoryColor: '#10b981',
        sessionDate: formatLocalDate(),
        minutes: 50,
        memo: '그래프 탐색 문제 풀이',
      },
    ],
  };
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [backendNotImplemented, setBackendNotImplemented] = useState(false);
  const [isPreviewMode, setIsPreviewMode] = useState(false);

  const [user, setUser] = useState(null);
  const [activeNav, setActiveNav] = useState('dashboard'); // 'dashboard' | 'solo' | 'lobby'
  const [activeLobbyTarget, setActiveLobbyTarget] = useState(null);

  const [stats, setStats] = useState({
    totalCount: 0,
    totalMinutes: 0,
    dailyAverage: 0,
    dailyCounts: [],
  });
  const [categories, setCategories] = useState([]);
  const [pomodoros, setPomodoros] = useState([]);
  const [banner, setBanner] = useState(null); // { type: 'ok'|'err', text: string }

  const notify = useCallback((type, text) => {
    setBanner({ type, text });
    setTimeout(() => {
      setBanner((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  }, []);

  const refreshDashboardData = useCallback(async () => {
    try {
      const [statsRes, pomosRes, catsRes] = await Promise.all([
        api.getStats(),
        api.listPomodoros(),
        api.listCategories(),
      ]);
      setStats(statsRes.data);
      setPomodoros(pomosRes.data.pomodoros || []);
      setCategories(catsRes.data.categories || []);
    } catch (err) {
      if (err.status === 401) {
        setUser(null);
      } else {
        notify('err', `[HTTP ${err.status}] ${err.message}`);
      }
    }
  }, [notify]);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.me();
        setUser(data.user);
      } catch (err) {
        if (err.status === 501) {
          setBackendNotImplemented(true);
        }
      } finally {
        setBooting(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (user && !isPreviewMode) {
      refreshDashboardData();
    }
  }, [user, isPreviewMode, refreshDashboardData]);

  const enterPreviewMode = () => {
    const seed = buildPreviewSeed();
    setIsPreviewMode(true);
    setUser({ id: 1, email: 'preview@test.com', username: 'PreviewUser' });
    setStats(seed.stats);
    setCategories(seed.categories);
    setPomodoros(seed.pomodoros);
    notify('ok', 'UI 미리보기 모드로 진입했습니다. (백엔드 연동 시 실데이터로 전환됨)');
  };

  const handleLogout = async () => {
    if (isPreviewMode) {
      setIsPreviewMode(false);
      setUser(null);
      setActiveLobbyTarget(null);
      return;
    }
    try {
      await api.logout();
      setUser(null);
      setActiveLobbyTarget(null);
    } catch (err) {
      notify('err', `[HTTP ${err.status}] ${err.message}`);
    }
  };

  // Recompute preview stats locally when in preview mode
  const recomputePreviewStats = (nextPomos, prevDailyCounts) => {
    const map = new Map();
    for (const d of prevDailyCounts) map.set(d.date, { ...d });
    // Simple incremental update is enough for UI preview
    const totalCount = nextPomos.length;
    const totalMinutes = nextPomos.reduce((s, p) => s + p.minutes, 0);
    return {
      totalCount: Math.max(stats.totalCount, totalCount),
      totalMinutes: Math.max(stats.totalMinutes, totalMinutes),
      dailyAverage: stats.dailyAverage,
      dailyCounts: Array.from(map.values()),
    };
  };

  const handleCreateCategory = async (payload) => {
    if (isPreviewMode) {
      setCategories((prev) => [...prev, { id: Date.now(), ...payload }]);
      notify('ok', '카테고리가 추가되었습니다 (미리보기).');
      return;
    }
    try {
      await api.createCategory(payload);
      await refreshDashboardData();
      notify('ok', '카테고리가 생성되었습니다.');
    } catch (err) {
      notify('err', `[HTTP ${err.status}] ${err.message}`);
    }
  };

  const handleDeleteCategory = async (id) => {
    if (isPreviewMode) {
      setCategories((prev) => prev.filter((c) => c.id !== id));
      return;
    }
    try {
      await api.deleteCategory(id);
      await refreshDashboardData();
      notify('ok', '카테고리가 삭제되었습니다.');
    } catch (err) {
      notify('err', `[HTTP ${err.status}] ${err.message}`);
    }
  };

  const handleCreatePomodoro = async (payload) => {
    if (isPreviewMode) {
      const cat = categories.find((c) => c.id === payload.categoryId);
      const created = {
        id: Date.now(),
        categoryId: cat?.id || null,
        categoryName: cat?.name || null,
        categoryColor: cat?.color || null,
        sessionDate: payload.sessionDate,
        minutes: payload.minutes,
        memo: payload.memo,
      };
      const next = [created, ...pomodoros];
      setPomodoros(next);
      setStats((prev) => ({
        ...recomputePreviewStats(next, prev.dailyCounts),
        totalCount: prev.totalCount + 1,
        totalMinutes: prev.totalMinutes + payload.minutes,
      }));
      notify('ok', `포모도로 ${payload.minutes}분 기록이 저장되었습니다 (미리보기).`);
      return;
    }
    try {
      await api.createPomodoro(payload);
      await refreshDashboardData();
      notify('ok', `포모도로 ${payload.minutes}분 집중 기록이 DB에 저장되었습니다!`);
    } catch (err) {
      notify('err', `[HTTP ${err.status}] ${err.message}`);
    }
  };

  const handleUpdatePomodoro = async (id, payload) => {
    if (isPreviewMode) {
      const cat = categories.find((c) => c.id === payload.categoryId);
      setPomodoros((prev) =>
        prev.map((p) =>
          p.id === id
            ? {
                ...p,
                ...payload,
                categoryName: cat?.name || null,
                categoryColor: cat?.color || null,
              }
            : p
        )
      );
      notify('ok', '기록이 수정되었습니다 (미리보기).');
      return;
    }
    try {
      await api.updatePomodoro(id, payload);
      await refreshDashboardData();
      notify('ok', '포모도로 기록이 수정되었습니다.');
    } catch (err) {
      notify('err', `[HTTP ${err.status}] ${err.message}`);
    }
  };

  const handleDeletePomodoro = async (id) => {
    if (isPreviewMode) {
      setPomodoros((prev) => prev.filter((p) => p.id !== id));
      notify('ok', '기록이 삭제되었습니다 (미리보기).');
      return;
    }
    try {
      await api.deletePomodoro(id);
      await refreshDashboardData();
      notify('ok', '포모도로 기록이 삭제되었습니다.');
    } catch (err) {
      notify('err', `[HTTP ${err.status}] ${err.message}`);
    }
  };

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-zinc-400">
        세션 확인 중...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthView
        onLoginSuccess={(u) => {
          setIsPreviewMode(false);
          setUser(u);
        }}
        backendNotImplemented={backendNotImplemented}
        onEnterPreview={enterPreviewMode}
      />
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-orange-500 shadow-md shadow-rose-500/20">
              <Timer className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold tracking-tight text-zinc-100">
                  P2Pomodoro
                </span>
                {isPreviewMode && (
                  <Badge tone="lan">
                    <Sparkles className="h-3 w-3" /> UI 미리보기
                  </Badge>
                )}
              </div>
              <p className="text-[11px] text-zinc-400">
                P2P Multi-Pomodoro & Contribution Tracker
              </p>
            </div>
          </div>

          {/* Navigation Pills */}
          <nav className="flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900/80 p-1">
            <button
              type="button"
              onClick={() => setActiveNav('dashboard')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                activeNav === 'dashboard'
                  ? 'bg-zinc-800 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              대시보드 & 잔디
            </button>
            <button
              type="button"
              onClick={() => setActiveNav('solo')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                activeNav === 'solo'
                  ? 'bg-zinc-800 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Timer className="h-3.5 w-3.5" />
              솔로 타이머
            </button>
            <button
              type="button"
              onClick={() => setActiveNav('lobby')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                activeNav === 'lobby'
                  ? 'bg-zinc-800 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              멀티 로비 {activeLobbyTarget ? '(접속 중)' : ''}
            </button>
          </nav>

          {/* User Profile & Logout */}
          <div className="flex items-center gap-3">
            <span className="text-xs text-zinc-300">
              <strong>{user.username}</strong> ({user.email})
            </span>
            <Button variant="ghost" size="sm" onClick={handleLogout}>
              <LogOut className="h-3.5 w-3.5" />
              로그아웃
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto max-w-6xl px-4 py-8">
        {banner && (
          <div
            className={`mb-6 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs ${
              banner.type === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : 'border-red-500/30 bg-red-500/10 text-red-200'
            }`}
          >
            {banner.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            )}
            <span>{banner.text}</span>
          </div>
        )}

        {activeNav === 'dashboard' && (
          <DashboardView
            stats={stats}
            pomodoros={pomodoros}
            categories={categories}
            onCreateCategory={handleCreateCategory}
            onDeleteCategory={handleDeleteCategory}
            onCreatePomodoro={handleCreatePomodoro}
            onUpdatePomodoro={handleUpdatePomodoro}
            onDeletePomodoro={handleDeletePomodoro}
          />
        )}

        {activeNav === 'solo' && (
          <SoloTimerView
            categories={categories}
            onCompleteFocus={handleCreatePomodoro}
          />
        )}

        {activeNav === 'lobby' &&
          (activeLobbyTarget ? (
            <LobbyRoomView
              targetLobby={activeLobbyTarget}
              currentUser={user}
              isPreviewMode={isPreviewMode}
              onCompleteFocus={handleCreatePomodoro}
              onLeaveRoom={() => setActiveLobbyTarget(null)}
            />
          ) : (
            <LobbyBrowserView
              isPreviewMode={isPreviewMode}
              currentUser={user}
              onJoinLobbyEndpoint={(lobby) => setActiveLobbyTarget(lobby)}
            />
          ))}
      </main>
    </div>
  );
}
