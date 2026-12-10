# LONG RUN

일에서 발생한 문제를 스스로 판단하고 대응할 수 있도록 돕는 개인 문제 해결 기록 서비스입니다.
답을 대신 제시하지 않고, 사용자가 자신의 답을 판단할 수 있도록 돕습니다.

브라우저 저장 모드와 PostgreSQL 계정 모드를 제공합니다. 구현 결과와 판단 기록은 [docs/implementation-notes.md](docs/implementation-notes.md)에 있습니다.

## 기술 스택

- React, TypeScript, Vite
- React Router
- Vitest, Playwright

## 시작하기

Node.js 20 이상이 필요합니다. 계정 모드의 환경 변수는 아래를 참고하세요.

```bash
npm install
npm run dev
```

## 테스트

```bash
npm test
```

E2E 테스트는 처음 한 번 브라우저 설치가 필요합니다.

```bash
npx playwright install chromium
npm run test:e2e
```

## 프로젝트 구조

```
src/
├── components/  공통 UI
├── domain/      PLAY 타입과 상태·완료 규칙
├── pages/       라우트별 화면
└── storage/     localStorage 저장과 백업
e2e/             Playwright E2E 테스트
```

## PostgreSQL 계정 모드

회원 기능은 Java 17 이상, Maven, PostgreSQL이 필요합니다. Flyway가 `users`와 `plays` 테이블을 생성합니다. 전용 Long Run 데이터베이스와 사용자를 먼저 준비하고, 아래 환경 변수는 각 프로세스를 시작하는 터미널에 설정합니다.

| 변수 | 용도 |
| --- | --- |
| `LONGRUN_DB_URL` | JDBC URL. 기본값 `jdbc:postgresql://localhost:5432/longrun` |
| `LONGRUN_DB_USER` | DB 사용자. 기본값 `longrun` |
| `LONGRUN_DB_PASSWORD` | DB 비밀번호 |
| `LONGRUN_SECURE_COOKIE` | 기본값 `true`. 로컬 HTTP 테스트에서만 `false` |
| `VITE_LONGRUN_ACCOUNTS` | Vite 실행 및 빌드 시 회원 기능을 켜려면 `true` |
| `LONGRUN_API_ORIGIN` | Vite 개발 프록시의 API 주소. 기본값 `http://127.0.0.1:8080` |

`mvn -f server/pom.xml spring-boot:run`으로 API를 시작하고 별도 터미널에서 `npm run dev`를 실행합니다. 정적 배포에서는 프런트와 `/api`를 같은 HTTPS 호스트에서 제공하도록 프록시를 구성합니다.

로그인 전 PLAY는 기존 브라우저 저장소를 사용합니다. 로그인 후 **내 정보 → 기록 가져오기**를 사용하면 브라우저 PLAY가 서버 계정에 복사됩니다. 같은 ID는 건너뜁니다. 탈퇴는 비밀번호로 확인하며 계정과 서버 PLAY가 함께 삭제됩니다.

계정 자동화는 API와 테스트용 PostgreSQL을 실행한 상태에서 `VITE_LONGRUN_ACCOUNTS=true`를 설정하고 `npm run test:e2e`로 검증합니다. GitHub Actions의 `postgres-e2e` 잡에서도 실행됩니다.
