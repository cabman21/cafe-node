# 배포 안내 (실제 서비스로 올리기)

손님이 휴대폰으로 `https://주문.내도메인.kr` 에 들어와 주문·결제하도록 서버에 올리는 방법입니다.
서버 한 대에 **앱 + Caddy**(HTTPS 인증서를 자동으로 받고 갱신)를 Docker로 띄웁니다.

```
손님 휴대폰 ──https──▶ Caddy (443) ──▶ 앱 (3000) ──▶ /data (DB · 사진 · 백업)
```

## 1. 준비물

| 항목 | 내용 |
| --- | --- |
| 서버 | 리눅스(Ubuntu 24.04 등) 클라우드 서버 1대. **서울 리전** 권장. 매장 수십 곳까지는 vCPU 1~2개, 메모리 2GB, 디스크 25GB 정도면 충분합니다. (AWS Lightsail, 네이버클라우드, 가비아·카페24 클라우드 등) |
| 도메인 | 예: `mycafe.co.kr`. 주문 앱은 `order.mycafe.co.kr` 같은 하위 주소로 써도 됩니다. |
| 결제 | 토스페이먼츠 가맹 계약 후 받은 **결제위젯 운영 키** (`live_gck_…`, `live_gsk_…`). 계약 전에는 테스트 키로 먼저 올려 볼 수 있습니다. |

## 2. 도메인을 서버에 연결

도메인을 산 곳의 DNS 관리 화면에서 **A 레코드**를 추가합니다.

- 호스트: `order` (또는 `@`), 값: 서버의 공인 IP

몇 분~몇 시간 뒤 `ping order.mycafe.co.kr` 이 서버 IP로 응답하면 됩니다.

## 3. 서버 준비 (처음 한 번)

서버에 SSH로 접속해서:

```bash
# Docker 설치 (공식 설치 스크립트)
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER   # 한 번 로그아웃했다가 다시 접속
```

클라우드 콘솔의 방화벽(보안 그룹)에서 **TCP 80, 443** (그리고 UDP 443)을 열어 주세요. 22(SSH)는 본인 IP만 허용을 권합니다.

## 4. 앱 올리기

1) 코드를 서버로 가져옵니다.

GitHub 등 **비공개** 원격 저장소에 올려 두었다면 (권장):

```bash
git clone https://github.com/계정/cafe-node.git ~/cafe
```

아니면 폴더를 직접 복사합니다. `node_modules`, `web/node_modules`, `web/.next`, `web/out`, `data`, `.env` 는 빼고 복사하세요.

```bash
# 내 PC에서 (예시)
scp -r package.json package-lock.json src web tsconfig.json Dockerfile .dockerignore compose.yaml Caddyfile .env.example 사용자@서버IP:~/cafe/
```

2) 서버에서 설정 파일을 만듭니다.

```bash
cd ~/cafe
cp .env.example .env
nano .env
```

꼭 채울 값:

| 이름 | 값 |
| --- | --- |
| `DOMAIN` | `order.mycafe.co.kr` |
| `VITE_BRAND_NAME` | 손님 화면에 보일 브랜드 이름 |
| `ADMIN_PIN` | 본사 PIN. **8자리 이상, 남이 모르는 숫자** |
| `STAFF_PIN` | 본점 직원 PIN (다른 매장 PIN은 본사 화면에서 정합니다) |
| `TOSS_CLIENT_KEY`, `TOSS_SECRET_KEY` | 토스 결제위젯 키 (비우면 카운터 결제) |

`.env` 에는 PIN과 결제 시크릿 키가 들어 있습니다. 다른 사람에게 보내거나 공개 저장소에 올리지 마세요.

3) 실행합니다.

```bash
docker compose up -d --build
docker compose logs -f app      # "카페 앱 실행 중" 이 나오면 Ctrl+C
```

4) 확인합니다.

- `https://order.mycafe.co.kr/api/health` → `{"status":"ok"}`
- 주소창에 자물쇠(HTTPS)가 보이면 인증서까지 정상입니다. 처음엔 인증서를 받느라 1분쯤 걸릴 수 있습니다.

## 5. 오픈 준비

1. `https://도메인/admin` → 본사 PIN으로 로그인
2. 왼쪽 메뉴 **매장**: 매장을 추가하고(매장마다 직원 PIN), 매장 목록의 **QR 코드** 버튼 → **PNG 내려받기** → 인쇄해서 테이블·카운터에 붙이기
   - QR은 반드시 **배포한 https 주소로 접속한 본사 화면**에서 만드세요. 그래야 QR이 실제 주소를 가리킵니다.
3. 왼쪽 메뉴 **메뉴·가격**, **옵션** 에서 메뉴·가격·사진 확인
4. 매장 태블릿/PC에서 `https://도메인/staff` → 매장 선택 + 직원 PIN → 오른쪽 위 스피커 버튼으로 알림음 켜기
5. 휴대폰으로 QR을 찍어 직접 주문해 보고, 직원 화면에 뜨는지 확인

### 실제 결제로 바꿀 때

1. `.env` 의 토스 키를 운영 키(`live_…`)로 바꾸고 `docker compose up -d` (서버가 "운영 모드 (실제 결제)"라고 로그에 씁니다)
2. 소액 메뉴로 **실제 결제 1건** → 직원 화면에서 그 주문을 **취소** → 카드 승인 취소(환불) 문자가 오는지 확인
3. 정산·환불 내역은 토스페이먼츠 상점관리자에서도 볼 수 있습니다. 본사 화면의 **대시보드** · **주문** CSV와 맞춰 보세요.

## 6. 업데이트 (새 버전 올리기)

```bash
cd ~/cafe
git pull                        # Git으로 받았다면. 아니면 바뀐 파일을 덮어쓰기
docker compose up -d --build
```

데이터베이스 구조 변경은 시작할 때 자동으로 적용됩니다. 업데이트 전에 아래 백업을 한 번 받아 두면 안전합니다.

## 7. 백업과 복구

앱이 **매일 한 번**(한국 시간) `/data/backups` 에 DB 사본(`cafe-날짜.db`)과 업로드 사진을 저장하고, **14일**이 지난 사본은 지웁니다 (`BACKUP_KEEP_DAYS` 로 변경).

이 백업은 같은 서버 안에 있으므로 **서버가 통째로 망가지면 함께 사라집니다.** 다음 중 하나는 꼭 해 주세요.

- 클라우드의 **디스크 자동 스냅샷**(일 1회) 켜기 — 가장 간단합니다.
- 주 1회 이상 백업 폴더를 내 PC나 다른 저장소로 복사:

```bash
docker compose cp app:/data/backups ./backups-$(date +%F)
# 그 폴더를 내 PC로: scp -r 사용자@서버IP:~/cafe/backups-날짜 .
```

### 복구 (DB를 백업 시점으로 되돌리기)

```bash
docker compose stop app
docker compose cp ./backups-날짜/cafe-2026-12-16.db app:/data/cafe.db
docker compose run --rm --entrypoint sh app -c "rm -f /data/cafe.db-wal /data/cafe.db-shm"
docker compose start app
```

되돌린 시점 이후의 주문은 사라집니다. 이미 결제·환불된 건은 토스 상점관리자 기록과 맞춰 처리하세요.

### 지금 PC에서 쓰던 데이터를 서버로 옮기기

내 PC의 `data/cafe.db` 와 `data/uploads` 를 서버로 복사한 뒤, 앱을 처음 띄우기 전에:

```bash
docker compose create app
docker compose cp ./cafe.db app:/data/cafe.db
docker compose cp ./uploads app:/data/uploads
docker compose up -d
```

## 8. 평소 운영

| 하고 싶은 것 | 방법 |
| --- | --- |
| 로그 보기 | `docker compose logs -f app` |
| 다시 시작 | `docker compose restart app` |
| 멈춤 / 시작 | `docker compose down` / `docker compose up -d` (데이터는 그대로) |
| 다운 알림 | UptimeRobot 같은 무료 감시 서비스에 `https://도메인/api/health` 를 등록 |
| 본사 PIN 변경 | `.env` 의 `ADMIN_PIN` 수정 후 `docker compose up -d` |
| 매장 PIN 변경 | 본사 화면 → 매장 → 정보 수정 |

서버는 재부팅되어도 앱과 Caddy가 자동으로 다시 뜹니다 (`restart: unless-stopped`).
