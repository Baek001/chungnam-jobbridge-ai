# 충남잡브릿지 AI 별도 MVP 분리 검토 기록

검토일: 2026-05-26 (KST)

## 목적

기존 잡브릿지 원본 프로젝트를 수정하지 않고, 충남 공공데이터·AI 활용 창업경진대회용 **독립 MVP**로 동작하는지 코드·데이터·배포 문서 기준으로 확인합니다.

## 분리 기준

| 영역 | 확인 기준 | 현재 상태 |
| --- | --- | --- |
| 프로젝트/패키지 | `package.json` 이름과 스크립트가 `chungnam-jobbridge-ai` 기준이어야 함 | PASS: 패키지명, Cloudflare deploy 스크립트, D1 스크립트가 충남 이름 사용 |
| 로컬 DB | 로컬 SQLite 파일이 기존 지역 DB명과 충돌하지 않아야 함 | PASS: `db.js` 기본 DB 파일은 `chungnam-jobbridge.local.db` |
| Cloudflare Pages | 별도 Pages 프로젝트를 사용해야 함 | PASS: `wrangler.toml` name은 `chungnam-jobbridge-ai` |
| Cloudflare D1 | 별도 D1 DB를 사용해야 함 | PASS: `wrangler.toml` database_name은 `chungnam-jobbridge-db` |
| 프론트 문구 | 런타임/제출용 파일에 타 지역 문구가 남지 않아야 함 | PASS: `public/`, `README.md`, `submission/`은 충남 서비스명/흐름 사용 |
| 데이터 출처 | 충남 공공데이터 및 보조 고용데이터가 등록되어야 함 | PASS: `data/employment/sources.json`과 D1 seed migration 모두 충남 올담/충남/KEIS/KMA 출처 사용 |
| 추천 근거 | 추천 결과에 충남 공공데이터 sourceId가 포함되어야 함 | PASS: `scripts/test-chungnam-separation.mjs`가 추천 엔진 샘플에서 `chungnam_` 출처를 검증 |
| 원본 보호 | 기존 원본 경로를 직접 수정하지 않아야 함 | PASS: 작업 경로는 `/mnt/d/작업물/공모전 및 해커톤/충남 공공데이터/chungnam-jobbridge-ai` |

## 검토 결과

- 충남 MVP는 별도 로컬 프로젝트, 별도 Cloudflare Pages 프로젝트, 별도 D1 데이터베이스 이름을 사용합니다.
- 무입력 데모, 간편 가입, 구직자/기업 추천, 면접 전 패키지 흐름은 충남 서비스 문구와 충남 데이터 근거를 기준으로 설명됩니다.
- `scripts/test-chungnam-separation.mjs`를 제품 점검(`npm run check`)에 포함해 런타임·제출 파일의 타 지역 잔여 참조, D1 source count 불일치, 누락 sourceId를 회귀로 잡습니다.
- 제출 문서와 README의 충남 포털 표기는 `충청남도 데이터포털 올담` / `https://alldam.chungnam.go.kr/` 기준으로 정리합니다.

## 배포/검증 증거 수집 절차

아래 순서로 로컬 회귀와 라이브 배포 상태를 함께 확인합니다.

```bash
npm run check
npm run check:product
curl -sS https://chungnam-jobbridge-ai.pages.dev/api/health
curl -sS -X POST https://chungnam-jobbridge-ai.pages.dev/api/demo/start
```

확인해야 할 핵심 값:

- `/api/health`: `ok: true`, `service: chungnam-jobbridge-ai`, `database.configured: true`
- `/api/demo/start`: 데모 세션 생성 성공, 추천/매칭 결과에 충남 후보와 충남 공공데이터 근거 포함
- 브라우저 메인 화면: 서비스명 `충남잡브릿지 AI`

## 남은 운영 주의사항

- Cloudflare secret(`GEMINI_API_KEY`)은 소스에 기록하지 않습니다.
- D1 `database_id`는 실제 운영 DB UUID이므로 새 환경을 만들 때만 교체합니다.
- `.codex/`와 `.omx/`는 작업/오케스트레이션 기록으로 런타임 제출물에서 제외됩니다.
