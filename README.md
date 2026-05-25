# 충남잡브릿지 AI

충남 공공데이터 공모전용 MVP입니다. 구직자·기업 에이전트가 충남 지역 후보를 탐색하고, 충청남도 공공데이터와 한국고용정보원 지원 데이터를 판단 기준으로 삼아 직무·임금·시장성·통근/생활권·훈련 가능성을 검증한 뒤 알맞은 회사나 인재를 추천합니다. 리포트는 주 기능이 아니라 에이전트 판단 결과를 설명하는 보조 산출물입니다.

## Overview

- 핵심 문장: 충남 지역 구인·구직 탐색을 하루이틀 안에 압축하는 AI 에이전트 플랫폼
- MVP 범위: 충남 AI·데이터, 모빌리티/스마트제조, 공공서비스/콘텐츠 운영 직무
- 데모 방식: 사용자가 사람/회사 정보를 직접 입력하지 않아도 간편 가입 → 에이전트 탐색 → 충남 공공데이터 검증 → 추천/조건 조율 → 최종면접 전 패키지 생성 흐름
- 주의: AI가 채용을 자동 결정하지 않으며, 공공데이터는 추천 점수와 조건 조율의 판단 기준으로만 사용됩니다.

## Tech Stack

- Frontend: 정적 HTML/CSS/Vanilla JS
- Local API: Node.js + Express + SQLite (`better-sqlite3`)
- Production target: Cloudflare Pages Functions + D1
- AI: Gemini API 구조 유지 (`GEMINI_API_KEY`가 없으면 fallback 분석)

## Project Structure

```text
public/                 # 랜딩, 간편 가입/데모, 프로필 수정, 에이전트 매칭 페이지
functions/api/          # Cloudflare Pages Functions API
migrations/             # Cloudflare D1 schema/seed migrations
data/employment/        # 충남 공공데이터 + KEIS 지원 데이터 raw/seed 정리
lib/                    # 로컬 Express용 데이터/AI/추천 로직
scripts/                # 데이터 준비 및 smoke test
.codex/harness/tasks/   # 작업 진행/검증 기록
```

## Public Data Sources

`data/employment/sources.json`에 정리된 출처를 사용합니다.

| Source | Provider | Format | Purpose |
| --- | --- | --- | --- |
| 충청남도 데이터포털 올담 | 충청남도 | Portal | 충남 공공데이터 탐색과 지역 데이터 근거 |
| 충청남도_명품강소기업 현황 | 충청남도 | CSV | 충남 우수 중소기업/산업 후보군 근거 |
| 충청남도_일반사업체수 현황 | 충청남도 | CSV | 자치구별 사업체 밀집도와 통근/근무지 설명 |
| 충청남도_기본통계 | 충청남도 | CSV/XLS | 지역 인구·산업 기본 통계 설명 |
| 충청남도_행정동별 현황 | 충청남도 | CSV | 구/행정동 생활권·통근 설명 |
| 한국고용정보원 직업분류/직종코드/임금/구인구직 | 한국고용정보원 | CSV/XLSX | 직무 표준화와 임금·수급 보조 근거 |

## Quickstart

```bash
npm ci
npm run prepare-employment-data
npm run dev
# http://localhost:8200
```

데모 순서:

1. `http://localhost:8200/demo.html`에서 데모 계정으로 바로 보기
2. 입력 없이 간편 가입, 에이전트 탐색, 충남 공공데이터 검증, 추천, 조건 조율, 최종면접 전 패키지 확인
3. 필요하면 `seeker.html` / `company.html`에서 프로필과 기업 조건을 직접 수정

## Env Vars

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | local only | Express local server port. Default `8200` |
| `GEMINI_API_KEY` | optional | Live Gemini analysis key. Cloudflare에서는 secret으로 설정 |
| `GEMINI_MODEL` | optional | Default `gemini-3-flash-preview` |
| `APP_VERSION` | optional | Health endpoint metadata |
| `APP_COMMIT` | optional | Health endpoint metadata |
| `PUBLIC_API_BASE` | optional | Browser API base override |

`.env.example`을 참고하고 실제 secret은 커밋하지 않습니다.

## Scripts

```bash
npm run check                 # syntax + data checks
npm run check:product         # local Express smoke + Cloudflare Functions/D1 smoke
npm run prepare-employment-data
npm run cf:dev                # Cloudflare Pages local dev after D1 setup
npm run cf:d1:migrate:local
npm run cf:d1:migrate:remote
npm run cf:deploy
```

## Cloudflare Deployment

1. GitHub repo에 push합니다.
2. Cloudflare D1 database `chungnam-jobbridge-db`를 생성합니다.
3. `wrangler.toml`의 `database_id`를 실제 D1 UUID로 교체합니다.
4. `npm run cf:d1:migrate:remote`로 schema/seed를 반영합니다.
5. Cloudflare Pages를 GitHub repo에 연결하고 build output은 `public`으로 둡니다. 프로젝트명은 `chungnam-jobbridge-ai`입니다.
6. Pages Functions binding `DB`가 D1을 가리키는지 확인합니다.
7. `GEMINI_API_KEY`는 Cloudflare secret/environment variable로만 설정합니다.

## Review / Separation Audit

- 분리 검토 기록: [`docs/SEPARATION_AUDIT.md`](docs/SEPARATION_AUDIT.md)
- `npm run check`에는 충남 별도 MVP 회귀 검증(`scripts/test-chungnam-separation.mjs`)이 포함됩니다.
- 검증 범위: 타 지역 잔여 참조 방지, 충남 Pages/D1 이름, 충남 데이터 출처와 D1 seed 동기화, 추천 엔진의 충남 공공데이터 근거 포함 여부

## Testing

```bash
npm run check:product
```

검증 내용:

- 충남 공공데이터 seed count 확인
- Express API 간편 가입, 무입력 데모, 구직자/기업 저장 및 매칭/추천 smoke
- Cloudflare Pages Functions + D1 호환 smoke
- Gemini key 미설정 시 fallback 분석 정상 동작

## Deployment URLs

- Local: `http://localhost:8200`
- Cloudflare Pages: `https://chungnam-jobbridge-ai.pages.dev`
