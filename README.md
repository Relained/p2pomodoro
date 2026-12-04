# p2pomodoro — P2P Multi-User Web Pomodoro

혼자 공부할 때 집중력을 유지하기 어려운 학생들을 위해, **일시적인 외부/내부(WAN/LAN) P2P 로비를 열어 함께 포모도로를 돌리고 GitHub 커밋 잔디처럼 집중 기록을 시각화하는 풀스택 웹 애플리케이션**입니다.

---

## 주요 기능

1. **사용자 인증 및 데이터 보호**: `bcrypt` 비밀번호 해싱, `express-session` (`httpOnly`, `sameSite`) 세션 관리 및 사용자별 데이터 격리(`owner_id`).
2. **집중 통계 및 GitHub 스타일 잔디 그래프**: 전체 포모도로 횟수, 최근 한 달 기준 일평균 포모도로 횟수, 일자별 완료 횟수 잔디(Contribution Graph) 시각화 및 CRUD.
3. **일시적 P2P 로비 호스팅 (LAN / WAN 선택)**: 여러 로비에서 동일한 WebSocket 포트 공유. LAN 로비는 로컬 네트워크에서 접속, WAN 로비는 UPnP 매핑 성공 시 개방.
4. **로비 검색과 직접 접속**: 로비 목록에서 선택하거나 초대 링크 또는 IP·포트·로비 ID로 직접 접속.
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

# 3. 프론트엔드 빌드 및 서버 실행
npm start
```
*(로컬에 Bun 환경을 사용하는 경우 `bun start`로도 동일하게 실행됩니다.)*

시작 로그에 메인 앱의 `http://127.0.0.1:<포트>`와 로비 포트가 표시됩니다. 기본 실행에서는 비어 있는 연속 포트 두 개를 무작위로 할당합니다. `.env`에 `PORT=3000`을 지정하면 메인은 `3000`, 로비는 `3001`을 사용합니다. 기존 `.env`에서 무작위 할당을 사용하려면 `PORT`를 비우거나 주석 처리하시기 바랍니다.

메인 서버는 UPnP 매핑을 자동으로 요청합니다. 매핑과 공인 IPv4 확인에 성공하면 WAN 주소가 출력됩니다. 요청이나 갱신에 실패하면 메인 앱은 `127.0.0.1`에서만 열립니다. 첫 WAN 로비를 열 때 두 번째 포트도 매핑되며, 마지막 WAN 로비를 닫으면 해당 매핑이 해제됩니다.

개발 서버를 분리해 실행할 때 Vite 프록시는 `API_PROXY_TARGET`에 지정한 메인 서버 주소를 사용합니다. 이 값을 생략하면 `PORT` 또는 `3000`을 사용합니다. 무작위 포트를 사용하는 경우 시작 로그의 메인 URL을 `API_PROXY_TARGET`에 지정하시기 바랍니다.

외부에서 로그인할 수 있도록 공개할 때는 HTTPS를 구성하고, 공용 프록시가 `/ws/wan/` 접속을 로비 포트로 전달하도록 설정해 주세요. `PUBLIC_LOBBY_WS_ORIGIN=wss://pomodoro.example.com`을 지정하면 WAN 초대 링크에 해당 주소가 들어갑니다.

### 테스트 콘솔

1. .env에서 APP_MODE=test를 지정합니다. 관리자 이름의 기본값은 admin이며, CONSOLE_ADMIN_USERNAME 항목에서 변경할 수 있습니다.
2. 아래 명령어를 통해 임의의 관리자 암호와 Base64로 인코딩된 bcrypt 해시를 생성합니다. 출력된 Hash 값을 .env의 CONSOLE_ADMIN_PASSWORD_HASH에 입력하고, Password는 콘솔 로그인 시 사용하시기 바랍니다. Bun 환경에서는 node를 bun으로 대체하여 실행할 수 있습니다.

   ```sh
   node -e "const password = require('node:crypto').randomBytes(18).toString('hex'); console.log('Password', password); console.log('Hash', Buffer.from(require('bcrypt').hashSync(password, 12)).toString('base64'));"
   ```

3. 프런트엔드를 빌드하고 메인 서버를 실행한 뒤, 시작 로그에 표시된 로컬 URL 뒤에 /console을 붙여 접속합니다. 관리자 로그인 후 테스트 계정 로그인을 누르면 샘플 계정으로 앱에 진입합니다. DB 초기화를 누르면 기존 테스트 데이터, 앱 세션, 로비가 모두 삭제되고 샘플 계정과 기록이 다시 생성됩니다.

Windows PowerShell 환경에서 npm start 실행에 필요한 POSIX 셸을 구동할 수 없는 경우, npx vite build --configLoader runner와 node server.js를 차례로 실행하시기 바랍니다. Bun 환경에서는 bun --bun node_modules/vite/bin/vite.js build --configLoader runner와 bun server.js를 사용합니다.

테스트 모드는 인메모리 SQLite와 루프백 주소를 사용하며 UPnP 요청을 생략합니다. 일반 모드로 복귀하려면 APP_MODE=test 설정을 제거한 뒤 서버를 재시작하시기 바랍니다.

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
