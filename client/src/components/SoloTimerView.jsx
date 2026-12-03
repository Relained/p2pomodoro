import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Play, Pause, RotateCcw, Coffee, Flame } from 'lucide-react';
import { Button, Card, Input, Badge } from './ui';
import { formatClock, formatLocalDate } from '../lib/utils';

export function SoloTimerView({ categories = [], onCompleteFocus }) {
  const [phase, setPhase] = useState('FOCUS'); // 'FOCUS' | 'BREAK'
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [memo, setMemo] = useState('');

  const totalSeconds = (phase === 'FOCUS' ? focusMinutes : breakMinutes) * 60;
  const progress = totalSeconds > 0 ? (totalSeconds - secondsLeft) / totalSeconds : 0;

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (phase === 'FOCUS') {
            onCompleteFocus?.({
              sessionDate: formatLocalDate(),
              minutes: focusMinutes,
              categoryId: categoryId ? Number(categoryId) : null,
              memo: memo.trim() || '개인 포모도로 집중 완료',
            });
            setPhase('BREAK');
            return breakMinutes * 60;
          } else {
            setPhase('FOCUS');
            return focusMinutes * 60;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, phase, focusMinutes, breakMinutes, categoryId, memo, onCompleteFocus]);

  const switchPhase = (nextPhase) => {
    setRunning(false);
    setPhase(nextPhase);
    setSecondsLeft((nextPhase === 'FOCUS' ? focusMinutes : breakMinutes) * 60);
  };

  const handleReset = () => {
    setRunning(false);
    setSecondsLeft((phase === 'FOCUS' ? focusMinutes : breakMinutes) * 60);
  };

  const radius = 116;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  return (
    <div className="mx-auto max-w-xl">
      <Card className="p-8">
        <div className="flex items-center justify-between">
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={phase === 'FOCUS' ? 'primary' : 'secondary'}
              onClick={() => switchPhase('FOCUS')}
            >
              <Flame className="h-3.5 w-3.5" />
              집중 ({focusMinutes}분)
            </Button>
            <Button
              size="sm"
              variant={phase === 'BREAK' ? 'emerald' : 'secondary'}
              onClick={() => switchPhase('BREAK')}
            >
              <Coffee className="h-3.5 w-3.5" />
              휴식 ({breakMinutes}분)
            </Button>
          </div>
          <Badge tone={phase === 'FOCUS' ? 'focus' : 'break'}>
            {running
              ? phase === 'FOCUS'
                ? '집중 진행 중'
                : '휴식 진행 중'
              : '일시정지 / 대기'}
          </Badge>
        </div>

        {/* Circular SVG Progress Ring */}
        <div className="my-8 flex flex-col items-center justify-center">
          <div className="relative flex h-68 w-68 items-center justify-center">
            <svg className="h-full w-full -rotate-90 transform" viewBox="0 0 260 260">
              <circle
                cx="130"
                cy="130"
                r={radius}
                stroke="currentColor"
                strokeWidth="10"
                fill="transparent"
                className="text-zinc-800"
              />
              <motion.circle
                cx="130"
                cy="130"
                r={radius}
                stroke="currentColor"
                strokeWidth="10"
                strokeLinecap="round"
                fill="transparent"
                strokeDasharray={circumference}
                animate={{ strokeDashoffset }}
                transition={{ duration: 0.4, ease: 'easeOut' }}
                className={phase === 'FOCUS' ? 'text-rose-500' : 'text-emerald-500'}
              />
            </svg>
            <div className="absolute flex flex-col items-center">
              <span className="font-mono-timer text-5xl font-bold tracking-tight text-zinc-100">
                {formatClock(secondsLeft)}
              </span>
              <span className="mt-2 text-xs text-zinc-400">
                {phase === 'FOCUS' ? '목표에 몰입할 시간입니다' : '잠시 눈과 머리를 식히세요'}
              </span>
            </div>
          </div>

          <div className="mt-6 flex items-center gap-3">
            <Button
              size="lg"
              variant={phase === 'FOCUS' ? 'primary' : 'emerald'}
              onClick={() => setRunning((r) => !r)}
              className="min-w-[140px]"
            >
              {running ? (
                <>
                  <Pause className="h-4 w-4" /> 일시정지
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" /> 시작하기
                </>
              )}
            </Button>
            <Button size="lg" variant="secondary" onClick={handleReset}>
              <RotateCcw className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Timer Settings & Session Metadata */}
        <div className="grid grid-cols-2 gap-3 border-t border-zinc-800 pt-6">
          <div>
            <label className="mb-1 block text-xs text-zinc-400">집중 시간(분)</label>
            <Input
              type="number"
              min={1}
              max={180}
              disabled={running}
              value={focusMinutes}
              onChange={(e) => {
                const v = Math.max(1, Math.min(180, Number(e.target.value) || 1));
                setFocusMinutes(v);
                if (phase === 'FOCUS') setSecondsLeft(v * 60);
              }}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">휴식 시간(분)</label>
            <Input
              type="number"
              min={1}
              max={60}
              disabled={running}
              value={breakMinutes}
              onChange={(e) => {
                const v = Math.max(1, Math.min(60, Number(e.target.value) || 1));
                setBreakMinutes(v);
                if (phase === 'BREAK') setSecondsLeft(v * 60);
              }}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">카테고리</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950/80 px-3.5 py-2.5 text-sm text-zinc-100"
            >
              <option value="">카테고리 없음</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">집중 메모</label>
            <Input
              type="text"
              maxLength={200}
              placeholder="무엇에 집중하나요?"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
            />
          </div>
        </div>
      </Card>
    </div>
  );
}
