# 카페 주문 앱 (cafe-node)

커피 프랜차이즈용 모바일 주문 앱입니다. 손님은 매장 QR을 찍어 메뉴를 고르고 결제하며, 주문은 그 매장 직원 화면에 실시간으로 뜹니다.

| 화면 | 주소 | 하는 일 |
| --- | --- | --- |
| 손님 | `/` (`/?shop=매장코드`) | 매장 선택, 메뉴·옵션, 장바구니, 매장/포장, 요청사항, 결제 |
| 내 주문 | `/orders.html` | 픽업 번호, 실시간 진행 상태, 접수 단계 취소(결제 시 자동 환불) |
| 결제 | `/checkout.html` | 토스페이먼츠 결제위젯 |
| 직원 | `/console/staff` | 매장 PIN 로그인, 주문 현황판, 품절 관리, 주문 일시중지, 매장 매출 |
| 본사 | `/console/admin` | 매출(기간·매장별, CSV), 매장(추가·영업시간·PIN·QR 코드), 메뉴·가격·사진, 옵션 |

예전 주소 `/staff.html`, `/admin.html` 은 새 주소로 넘어갑니다.

## 기술 구성

- **Node.js 22.18+** (TypeScript를 빌드 없이 바로 실행) · **Express 5** · **SQLite** (`node:sqlite`)
- 손님 화면: TypeScript + Vite (여러 페이지), 실시간 갱신은 Server-Sent Events
- 직원·본사 화면(`console/`): Next.js 14 + React + Tailwind + rizzui, Isomorphic 관리자 템플릿의 레이아웃·디자인. 정적 파일로 내보내(`console/out`) 같은 서버가 `/console` 에서 제공합니다.
- 결제: 토스페이먼츠 결제위젯 v2 (키가 없으면 카운터 결제)
- 배포: Docker Compose + Caddy (HTTPS 자동) — [DEPLOY.md](DEPLOY.md)

## 내 PC에서 실행

```bash
npm install
npm --prefix console install   # 직원·본사 화면(Next.js) 패키지
cp .env.example .env      # PIN 등을 채우세요 (설명은 파일 안에)
npm start                 # 화면 빌드 후 http://localhost:3000 (직원·본사: /console)
npm run dev               # 개발 모드: 손님 화면을 저장하면 바로 반영
npm run dev:console       # 직원·본사 화면 개발: http://localhost:3001/console (API는 3000번 서버로)
```

`.env` 에 `ADMIN_PIN`, `STAFF_PIN` 이 없으면 실행할 때마다 임시 PIN을 만들어 화면에 출력합니다.

## 검사

```bash
npm run check             # 타입 검사 + 화면 빌드 + 테스트 전체
```

## 폴더

```
src/
  server.ts        실행 시작점 (설정 읽기, 결제·백업 준비)
  app.ts           API와 화면 제공 (손님 / 직원 / 본사)
  store.ts         주문·결제·환불·품절 (SQLite)
  shops.ts         매장, 영업시간, 직원 PIN
  catalog.ts       메뉴·가격·옵션 (본사 관리)
  sales.ts         매출 집계와 CSV
  payments.ts      토스페이먼츠 연동
  backup.ts        매일 자동 백업
  db.ts            데이터베이스 구조와 자동 업그레이드
  client/          화면 (HTML, TypeScript, CSS, 메뉴 사진)
test/              자동 테스트 (node --test)
```

## 데이터

주문·매장·메뉴는 `data/cafe.db`, 본사가 올린 사진은 `data/uploads`, 매일 백업은 `data/backups` 에 저장됩니다. `data/` 와 `.env` 는 저장소에 올리지 않습니다.

기본 메뉴 사진의 출처와 라이선스는 [src/client/public/menus/CREDITS.txt](src/client/public/menus/CREDITS.txt)에 있습니다.
