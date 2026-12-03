import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Flame,
  TrendingUp,
  CalendarCheck2,
  Plus,
  Pencil,
  Trash2,
  Tag,
  Clock,
} from 'lucide-react';
import { Heatmap } from './Heatmap';
import { Button, Card, Input, Modal, Badge } from './ui';
import { formatLocalDate } from '../lib/utils';

const PRESET_COLORS = ['#ef4444', '#f97316', '#eab308', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899'];

export function DashboardView({
  stats,
  pomodoros,
  categories,
  onCreateCategory,
  onDeleteCategory,
  onCreatePomodoro,
  onUpdatePomodoro,
  onDeletePomodoro,
}) {
  const [selectedDate, setSelectedDate] = useState(null);

  // Category Form
  const [catName, setCatName] = useState('');
  const [catColor, setCatColor] = useState(PRESET_COLORS[0]);

  // Add / Edit Pomodoro Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formDate, setFormDate] = useState(formatLocalDate());
  const [formMinutes, setFormMinutes] = useState(25);
  const [formCategoryId, setFormCategoryId] = useState('');
  const [formMemo, setFormMemo] = useState('');

  const todayStr = formatLocalDate();
  const todayStat = useMemo(() => {
    const found = (stats.dailyCounts || []).find((d) => d.date === todayStr);
    return found || { count: 0, minutes: 0 };
  }, [stats.dailyCounts, todayStr]);

  const filteredPomodoros = useMemo(() => {
    if (!selectedDate) return pomodoros;
    return pomodoros.filter((p) => p.sessionDate === selectedDate);
  }, [pomodoros, selectedDate]);

  const openCreateModal = () => {
    setEditingItem(null);
    setFormDate(selectedDate || formatLocalDate());
    setFormMinutes(25);
    setFormCategoryId(categories[0]?.id ? String(categories[0].id) : '');
    setFormMemo('');
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setFormDate(item.sessionDate);
    setFormMinutes(item.minutes);
    setFormCategoryId(item.categoryId ? String(item.categoryId) : '');
    setFormMemo(item.memo || '');
    setModalOpen(true);
  };

  const handleSavePomodoro = async (e) => {
    e.preventDefault();
    const payload = {
      sessionDate: formDate,
      minutes: Number(formMinutes),
      categoryId: formCategoryId ? Number(formCategoryId) : null,
      memo: formMemo.trim(),
    };
    if (editingItem) {
      await onUpdatePomodoro(editingItem.id, payload);
    } else {
      await onCreatePomodoro(payload);
    }
    setModalOpen(false);
  };

  const handleAddCategory = async (e) => {
    e.preventDefault();
    if (!catName.trim()) return;
    await onCreateCategory({ name: catName.trim(), color: catColor });
    setCatName('');
  };

  return (
    <div className="space-y-6">
      {/* KPI Stats Cards (요구사항 2: 전체 횟수, 최근 한 달 일평균 횟수, 일자별 요약) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">전체 포모도로 횟수</span>
              <div className="rounded-xl bg-rose-500/15 p-2 text-rose-400">
                <Flame className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-bold tracking-tight text-zinc-100">
                {stats.totalCount}
              </span>
              <span className="text-sm text-zinc-400">회</span>
            </div>
            <p className="mt-1 text-xs text-zinc-500">
              누적 집중 시간 총 {stats.totalMinutes}분
            </p>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
        >
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">일평균 포모도로 횟수</span>
              <div className="rounded-xl bg-emerald-500/15 p-2 text-emerald-400">
                <TrendingUp className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-bold tracking-tight text-zinc-100">
                {stats.dailyAverage}
              </span>
              <span className="text-sm text-zinc-400">회 / 일</span>
            </div>
            <p className="mt-1 text-xs text-zinc-500">
              이전 한 달(30일) 및 최근 기록 구간 기준
            </p>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">오늘 완료한 포모도로</span>
              <div className="rounded-xl bg-sky-500/15 p-2 text-sky-400">
                <CalendarCheck2 className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-bold tracking-tight text-zinc-100">
                {todayStat.count}
              </span>
              <span className="text-sm text-zinc-400">회</span>
            </div>
            <p className="mt-1 text-xs text-zinc-500">
              {todayStr} · 오늘 {todayStat.minutes}분 집중
            </p>
          </Card>
        </motion.div>
      </div>

      {/* GitHub Contribution Heatmap Card */}
      <Card className="p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              연간 포모도로 집중 잔디 (Contribution Graph)
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              일자별 포모도로 완료 횟수가 GitHub 커밋 히스토리처럼 표시됩니다
            </p>
          </div>
          {selectedDate && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSelectedDate(null)}
            >
              날짜 필터 해제 ({selectedDate})
            </Button>
          )}
        </div>
        <Heatmap
          dailyCounts={stats.dailyCounts}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
        />
      </Card>

      {/* Bottom Grid: Categories + Pomodoro History CRUD */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Category Manager */}
        <Card className="p-5 lg:col-span-1 h-fit">
          <div className="mb-4 flex items-center gap-2">
            <Tag className="h-4 w-4 text-rose-400" />
            <h3 className="text-sm font-semibold text-zinc-100">학습 카테고리 관리</h3>
          </div>

          <form onSubmit={handleAddCategory} className="space-y-3">
            <Input
              placeholder="새 카테고리 (예: 웹프로그래밍)"
              maxLength={30}
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
            />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCatColor(c)}
                    className={`h-5 w-5 rounded-full transition-transform cursor-pointer ${
                      catColor === c ? 'scale-125 ring-2 ring-white' : 'opacity-70 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <Button type="submit" size="sm">
                <Plus className="h-3.5 w-3.5" />
                추가
              </Button>
            </div>
          </form>

          <div className="mt-5 space-y-2">
            {categories.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4 text-center">
                등록된 카테고리가 없습니다.
              </p>
            ) : (
              categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-950/60 px-3 py-2"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="text-sm text-zinc-200">{cat.name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteCategory(cat.id)}
                    className="rounded-lg p-1 text-zinc-500 hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
                    title="카테고리 삭제"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Pomodoro Logs CRUD List */}
        <Card className="p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                포모도로 완료 기록 {selectedDate ? `(${selectedDate})` : '(전체)'}
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                타이머 종료 시 자동 저장되며, 직접 기록을 추가·수정·삭제할 수도 있습니다
              </p>
            </div>
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="h-3.5 w-3.5" />
              기록 추가
            </Button>
          </div>

          {filteredPomodoros.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 py-12 text-center text-xs text-zinc-500">
              표시할 포모도로 기록이 없습니다.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {filteredPomodoros.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/80 bg-zinc-950/60 px-4 py-3 hover:border-zinc-700/80 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono text-zinc-400">
                        {item.sessionDate}
                      </span>
                      <Badge tone="focus">
                        <Clock className="h-3 w-3" />
                        {item.minutes}분
                      </Badge>
                      {item.categoryName && (
                        <span
                          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium bg-zinc-800 text-zinc-200"
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: item.categoryColor || '#ef4444' }}
                          />
                          {item.categoryName}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 truncate text-sm text-zinc-200">
                      {item.memo || '메모 없음'}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
                      title="기록 수정"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePomodoro(item.id)}
                      className="rounded-lg p-2 text-zinc-400 hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
                      title="기록 삭제"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Create / Update Pomodoro Modal */}
      <Modal
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={editingItem ? '포모도로 기록 수정' : '포모도로 기록 추가'}
        description="날짜, 집중 시간(분), 카테고리, 한 줄 메모를 입력하세요."
      >
        <form onSubmit={handleSavePomodoro} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                날짜 (YYYY-MM-DD)
              </label>
              <Input
                type="date"
                required
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                집중 시간 (1~180분)
              </label>
              <Input
                type="number"
                min={1}
                max={180}
                required
                value={formMinutes}
                onChange={(e) => setFormMinutes(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              카테고리 (선택)
            </label>
            <select
              value={formCategoryId}
              onChange={(e) => setFormCategoryId(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950/80 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-rose-500/70 focus:outline-none"
            >
              <option value="">카테고리 없음</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              한 줄 메모
            </label>
            <Input
              type="text"
              maxLength={200}
              placeholder="예: 데이터베이스 정규화 복습"
              value={formMemo}
              onChange={(e) => setFormMemo(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setModalOpen(false)}
            >
              취소
            </Button>
            <Button type="submit">
              {editingItem ? '수정 저장' : '기록 저장'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
