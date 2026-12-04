import React, { useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { motion } from 'framer-motion';
import { Timer, Lock, Mail, User, AlertCircle, Sparkles, CheckCircle2 } from 'lucide-react';
import { api } from '../lib/api';
import { Button, Card, Input } from './ui';

export function AuthView({ onLoginSuccess, backendNotImplemented, onEnterPreview }) {
  const [tab, setTab] = useState('login');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const { data } = await api.login({ email, password });
      onLoginSuccess(data.user);
    } catch (err) {
      setError(`[HTTP ${err.status}] ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      await api.register({ email, username, password });
      setSuccessMsg('회원가입이 완료되었습니다! 방금 만든 계정으로 로그인해주세요.');
      setTab('login');
      setPassword('');
    } catch (err) {
      setError(`[HTTP ${err.status}] ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-12 overflow-hidden">
      {/* Ambient Background Glow */}
      <div className="pointer-events-none absolute -top-40 left-1/2 h-96 w-[38rem] -translate-x-1/2 rounded-full bg-rose-600/15 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 right-10 h-72 w-72 rounded-full bg-emerald-600/10 blur-3xl" />

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="w-full max-w-md z-10"
      >
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-orange-500 shadow-lg shadow-rose-500/25">
            <Timer className="h-7 w-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
            P2Pomodoro
          </h1>
          <p className="mt-1.5 text-sm text-zinc-400">
            함께 집중하고 잔디로 기록하는 P2P 멀티 포모도로
          </p>
        </div>

        <Card className="p-6">
          <Tabs.Root
            value={tab}
            onValueChange={(v) => {
              setTab(v);
              setError('');
              setSuccessMsg('');
            }}
          >
            <Tabs.List className="grid grid-cols-2 rounded-xl bg-zinc-950/90 p-1 border border-zinc-800/80 mb-6">
              <Tabs.Trigger
                value="login"
                className="rounded-lg py-2 text-sm font-medium transition-all cursor-pointer data-[state=active]:bg-zinc-800 data-[state=active]:text-white text-zinc-400"
              >
                로그인
              </Tabs.Trigger>
              <Tabs.Trigger
                value="register"
                className="rounded-lg py-2 text-sm font-medium transition-all cursor-pointer data-[state=active]:bg-zinc-800 data-[state=active]:text-white text-zinc-400"
              >
                회원가입
              </Tabs.Trigger>
            </Tabs.List>

            {error && (
              <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-3 text-xs text-red-200">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-3 text-xs text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <Tabs.Content value="login">
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    이메일
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-zinc-500" />
                    <Input
                      type="email"
                      required
                      placeholder="alice@test.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    비밀번호
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-zinc-500" />
                    <Input
                      type="password"
                      required
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>
                <Button type="submit" className="w-full mt-2" disabled={loading}>
                  {loading ? '로그인 중...' : '로그인'}
                </Button>
              </form>
            </Tabs.Content>

            <Tabs.Content value="register">
              <form onSubmit={handleRegister} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    닉네임 (2~30자)
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-zinc-500" />
                    <Input
                      type="text"
                      required
                      minLength={2}
                      maxLength={30}
                      placeholder="Alice"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    이메일
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-zinc-500" />
                    <Input
                      type="email"
                      required
                      placeholder="alice@test.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    비밀번호 (8자 이상)
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-zinc-500" />
                    <Input
                      type="password"
                      required
                      minLength={8}
                      placeholder="8자 이상 입력"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>
                <Button type="submit" className="w-full mt-2" disabled={loading}>
                  {loading ? '가입 처리 중...' : '계정 만들기'}
                </Button>
              </form>
            </Tabs.Content>
          </Tabs.Root>

          {backendNotImplemented && (
            <div className="mt-6 border-t border-zinc-800 pt-4">
              <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3.5 text-xs text-amber-200/90 space-y-2.5">
                <p className="leading-relaxed">
                  현재 백엔드 API가 <strong>미연결(HTTP 501)</strong> 상태입니다.
                  백엔드 라우트를 연결하면 이 화면이 그대로 실서버와 동작합니다.
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={onEnterPreview}
                  className="w-full border-amber-500/30 text-amber-200 hover:bg-amber-500/20"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  백엔드 구현 전 프론트엔드 UI 미리보기
                </Button>
              </div>
            </div>
          )}
        </Card>
      </motion.div>
    </div>
  );
}
