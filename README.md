# p2pomodoro — P2P Multi-User Web Pomodoro

혼자 공부할 때 집중력을 유지하기 어려운 학생들을 위해, **일시적인 외부/내부(WAN/LAN) P2P 로비를 열어 함께 포모도로를 돌리고 GitHub 커밋 잔디처럼 집중 기록을 시각화하는 풀스택 웹 애플리케이션**입니다.

---

## 주요 기능

1. **사용자 인증 및 데이터 보호**: `bcrypt` 비밀번호 해싱, `express-session` (`httpOnly`, `sameSite`) 세션 관리 및 사용자별 데이터 격리(`owner_id`).
2. **집중 통계 및 GitHub 스타일 잔디 그래프**: 전체 포모도로 횟수, 최근 한 달 기준 일평균 포모도로 횟수, 일자별 완료 횟수 잔디(Contribution Graph) 시각화 및 CRUD.
3. **일시적 P2P 로비 호스팅 (LAN / WAN 선택)**: 호스트가 `LAN` 또는 `WAN`(UPnP 포트 매핑, 개방 불가 시 폴백 없이 중단)으로 임시 WebSocket 로비 서버를 열고 메인 포모도로 서버에 등록.
4. **로비 검색 및 `IP + Port` 직접 접속**: 서버 로비 목록에서 검색해 입장하거나 `IP:Port`를 직접 입력해 접속 가능.
5. **호스트 동기화 & 개별 포모도로 토글**: 호스트가 설정한 포모도로 타임에 맞춰 함께 시작하거나, 토글 하나로 자신만의 포모도로 타이머 운영 가능.
6. **집중 시간 Soft-lock 휘발성 채팅**: 집중 진행 중에는 채팅창이 블러(Soft-lock)로 가려지고 마우스 커서를 올릴 때만 보이며, 휴식 시간에는 선명하게 표시. 대화 기록은 로비 메모리에만 유지되다가 로비 해체 시 즉시 삭제.

---

## 기술 스택 및 AI 활용 명시

- **Backend**: Node.js, Express, SQLite (`better-sqlite3`), `bcrypt`, `express-session`, `ws`, `nat-upnp`
- **Frontend**: React 18, Vite, Tailwind CSS v4, Radix UI, Framer Motion, Lucide Icons
  - **AI Tools Used**: 프론트엔드 React UI 컴포넌트 설계 및 디자인 라이브러리(Tailwind CSS, Radix UI, Framer Motion, 잔디 히트맵 시각화) 스타일링에 AI 코딩 어시스턴트를 활용했습니다.

---

## 실행 방법 (Setup Steps)

```bash
# 1. 패키지 설치
npm install

# 2. 환경 변수 파일(.env) 생성 (.env.example 참고, SESSION_SECRET 32자 이상)
cp .env.example .env

# 3. 프론트엔드 빌드 및 서버 실행 (기본 http://localhost:3000)
npm start
```
*(로컬에 Bun 환경을 사용하는 경우 `bun start`로도 동일하게 실행됩니다.)*

---

## 데이터베이스 스키마 (SQLite)

- **`users`**: `id` (PK), `email` (UNIQUE), `username`, `password_hash`, `created_at`
- **`categories`**: `id` (PK), `owner_id` (FK → `users.id`), `name`, `color`
- **`pomodoros`**: `id` (PK), `owner_id` (FK → `users.id`), `category_id` (FK → `categories.id`), `session_date` (`YYYY-MM-DD`), `minutes`, `memo`, `created_at`

---

## API 엔드포인트 요약

| Method | Path | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/register` | No | 계정 회원가입 (`201`, 중복 이메일 `409`) |
| `POST` | `/api/login` | No | 세션 로그인 (`200`, 실패 시 동일 메시지 `401`) |
| `POST` | `/api/logout` | Yes | 세션 파기 로그아웃 (`200`) |
| `GET` | `/api/me` | Yes | 현재 로그인 사용자 조회 (`200`) |
| `GET` | `/api/categories` | Yes | 내 학습 카테고리 목록 조회 (`200`) |
| `POST` | `/api/categories` | Yes | 새 학습 카테고리 생성 (`201`) |
| `PUT` | `/api/categories/:id` | Yes (Owner) | 내 학습 카테고리 수정 (`200`, 타인 `403`) |
| `DELETE` | `/api/categories/:id` | Yes (Owner) | 내 학습 카테고리 삭제 (`200`, 타인 `403`) |
| `GET` | `/api/pomodoros/stats` | Yes | 전체 횟수, 최근 한 달 일평균, 잔디용 일자별 통계 (`200`) |
| `GET` | `/api/pomodoros` | Yes | 내 포모도로 기록 목록 조회 (`200`) |
| `GET` | `/api/pomodoros/:id` | Yes (Owner) | 내 포모도로 단건 조회 (`200`, 타인 `403`) |
| `POST` | `/api/pomodoros` | Yes | 포모도로 완료 기록 생성 (`201`) |
| `PUT` | `/api/pomodoros/:id` | Yes (Owner) | 포모도로 기록 수정 (`200`, 타인 `403`) |
| `DELETE` | `/api/pomodoros/:id` | Yes (Owner) | 포모도로 기록 삭제 (`200`, 타인 `403`) |
| `GET` | `/api/lobbies` | Yes | 열려 있는 멀티 포모도로 로비 검색 (`200`) |
| `POST` | `/api/lobbies/host` | Yes | 임시 LAN/WAN 로비 서버 개방 및 등록 (`201`) |
| `DELETE` | `/api/lobbies/:id` | Yes (Owner) | 로비 해체 및 임시 서버·채팅 기록 삭제 (`200`) |

---

## 보안 테스트 실행 방법 (Security Tests)

```bash
npm test
```

1. `tests/01-login-401.test.js`: 미등록 이메일과 틀린 비밀번호 모두 동일한 메시지와 `401`을 반환하는지 검증
2. `tests/02-isolation.test.js`: User B가 User A의 포모도로 기록을 조회·수정·삭제할 수 없는지(`403`/`404`) 검증
3. `tests/03-logout-cookie.test.js`: 로그아웃 후 기존 세션 쿠키 재사용 시 `401`로 차단되는지 검증

---

## 알려진 제한사항 (Known Limitations)

- `WAN` 모드는 공유기의 UPnP 포트 매핑이 활성화되어 있고 공인 IP가 할당된 환경에서만 열리며, CGNAT·캠퍼스 방화벽 환경에서는 폴백 없이 개방 불가로 안내됩니다.
- 로비 내 채팅 기록은 의도적으로 영구 DB가 아닌 로비 호스트 메모리에만 유지되므로 로비가 해체되면 복구할 수 없습니다.
