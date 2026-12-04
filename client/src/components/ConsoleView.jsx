import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Button, Card, Input, Modal } from './ui';

export function ConsoleView() {
  const [admin, setAdmin] = useState(null);
  const [checking, setChecking] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    api.consoleMe().then(({ data }) => {
      if (active) setAdmin(data.username);
    }).catch((err) => {
      if (active && err.status !== 401) setError(err.message);
    }).finally(() => {
      if (active) setChecking(false);
    });
    return () => { active = false; };
  }, []);

  async function run(action) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-6 px-5 py-8">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-semibold text-zinc-100">테스트 콘솔</h1>
        {admin && (
          <Button type="button" variant="ghost" disabled={busy} onClick={() => run(async () => {
            await api.consoleLogout();
            setAdmin(null);
          })}>관리자 로그아웃</Button>
        )}
      </header>

      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}

      {checking ? <p role="status" className="text-sm text-zinc-400">관리자 세션 확인 중…</p> : admin ? (
        <>
          <p className="text-sm text-zinc-300">{admin} 님으로 로그인했습니다. 이 실행에서 만든 테스트 데이터는 서버를 종료하면 사라집니다.</p>
          <div className="mt-auto flex flex-wrap justify-end gap-2">
            <Button type="button" variant="danger" disabled={busy} onClick={() => setConfirm(true)}>DB 초기화</Button>
            <Button type="button" disabled={busy} onClick={() => run(async () => {
              await api.loginAsDemo();
              window.location.assign('/');
            })}>테스트 계정 로그인</Button>
          </div>
        </>
      ) : (
        <Card className="mx-auto mt-12 w-full max-w-sm p-5">
          <form className="space-y-4" onSubmit={(event) => {
            event.preventDefault();
            run(async () => {
              const { data } = await api.consoleLogin({ username, password });
              setAdmin(data.username);
              setPassword('');
            });
          }}>
            <label className="block space-y-1 text-sm text-zinc-300">
              <span>관리자 이름</span>
              <Input required autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} />
            </label>
            <label className="block space-y-1 text-sm text-zinc-300">
              <span>비밀번호</span>
              <Input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
            <Button type="submit" disabled={busy} className="w-full">관리자 로그인</Button>
          </form>
        </Card>
      )}

      <Modal open={confirm} onOpenChange={(open) => { if (!busy) setConfirm(open); }} title="테스트 DB 초기화"
        description="테스트 데이터와 앱 세션 및 로비를 초기화합니다. 기본 테스트 계정과 샘플 기록이 다시 생성됩니다.">
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" disabled={busy} onClick={() => setConfirm(false)}>취소</Button>
          <Button type="button" variant="danger" disabled={busy} onClick={() => {
            setConfirm(false);
            run(async () => {
              await api.resetTestDb();
              setNotice('테스트 DB를 초기화했습니다.');
            });
          }}>초기화</Button>
        </div>
      </Modal>
    </main>
  );
}
