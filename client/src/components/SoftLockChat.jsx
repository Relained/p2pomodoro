import React, { useEffect, useRef, useState } from 'react';
import { EyeOff, Eye, Send, MessageSquare } from 'lucide-react';
import { Button, Card, Input, Badge } from './ui';
import { cn } from '../lib/utils';

/**
 * SoftLockChat — 요구사항 6, 7 반영:
 * - 로비가 해체될 때까지 모든 채팅 기록(messages) 유지
 * - 채팅 송수신 기능은 집중/휴식 관계없이 정상 동작
 * - 단, 내 타이머가 집중 진행 중(isFocusPhase === true)일 때만 UI를 블러(Soft-lock)로 가리고,
 *   마우스 커서를 올리거나 입력창에 포커스하면 선명하게 보이도록 처리
 */
export function SoftLockChat({
  messages = [],
  currentUserId,
  isFocusPhase,
  onSendMessage,
}) {
  const [draft, setDraft] = useState('');
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const scrollRef = useRef(null);

  const isBlurred = isFocusPhase && !isHovered && !isFocused;

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setDraft('');
  };

  return (
    <Card
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="relative flex h-[500px] flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800/90 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-zinc-400" />
          <h3 className="text-sm font-semibold text-zinc-100">로비 채팅방</h3>
          <span className="text-xs text-zinc-500">
            (로비 해체 시 기록 자동 소멸)
          </span>
        </div>

        {isFocusPhase ? (
          <Badge tone="focus">
            {isBlurred ? (
              <>
                <EyeOff className="h-3 w-3" />
                집중 Soft-lock (커서 올리면 표시)
              </>
            ) : (
              <>
                <Eye className="h-3 w-3" />
                미리보기 중
              </>
            )}
          </Badge>
        ) : (
          <Badge tone="break">휴식 · 자유 대화 가능</Badge>
        )}
      </div>

      {/* Soft-lock Overlay Hint Pill (shown only when blurred) */}
      {isBlurred && (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 z-20 flex -translate-y-1/2 justify-center px-4">
          <div className="flex items-center gap-2 rounded-full border border-rose-500/30 bg-zinc-950/90 px-4 py-2 text-xs font-medium text-rose-200 shadow-xl">
            <EyeOff className="h-3.5 w-3.5 text-rose-400" />
            포모도로 집중 중입니다 · 마우스를 올리면 채팅이 보입니다
          </div>
        </div>
      )}

      {/* Messages List (Blurred during FOCUS unless hovered/focused) */}
      <div
        ref={scrollRef}
        className={cn(
          'flex-1 space-y-3 overflow-y-auto p-4 transition-all duration-250',
          isBlurred && 'blur-[7px] opacity-45 select-none'
        )}
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-xs text-zinc-500">
            <p>아직 대화가 없습니다.</p>
            <p className="mt-1">휴식 시간에 함께 공부하는 팀원들과 인사해보세요!</p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.userId === currentUserId;
            const timeLabel = msg.sentAt
              ? new Date(msg.sentAt).toLocaleTimeString('ko-KR', {
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : '';
            return (
              <div
                key={msg.id}
                className={cn(
                  'flex flex-col',
                  isMine ? 'items-end' : 'items-start'
                )}
              >
                <div className="mb-1 flex items-center gap-1.5 text-[11px] text-zinc-400">
                  <span className="font-medium text-zinc-300">{msg.username}</span>
                  <span>{timeLabel}</span>
                </div>
                <div
                  className={cn(
                    'max-w-[82%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed break-words',
                    isMine
                      ? 'bg-rose-600 text-white rounded-br-sm'
                      : 'bg-zinc-800/90 text-zinc-100 rounded-bl-sm border border-zinc-700/60'
                  )}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Input Form (Still functional even during Soft-lock when hovered/focused) */}
      <form
        onSubmit={handleSubmit}
        className={cn(
          'border-t border-zinc-800/90 p-3 flex items-center gap-2 transition-all duration-250',
          isBlurred && 'blur-[5px] opacity-50'
        )}
      >
        <Input
          type="text"
          maxLength={500}
          placeholder={
            isFocusPhase
              ? '집중 중입니다 (메시지 전송은 가능)...'
              : '메시지를 입력하세요...'
          }
          value={draft}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          onChange={(e) => setDraft(e.target.value)}
          className="flex-1"
        />
        <Button type="submit" size="md" className="shrink-0 px-3.5">
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </Card>
  );
}
