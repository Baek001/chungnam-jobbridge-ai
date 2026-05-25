# 충남잡브릿지 AI 제출용 요약

## 서비스 정보

- 서비스명: **충남잡브릿지 AI**
- 한 줄 소개: 충남 공공데이터 기반 구인·구직 AI 에이전트 매칭 서비스
- 라이브 데모: https://chungnam-jobbridge-ai.pages.dev/
- GitHub: https://github.com/Baek001/chungnam-jobbridge-ai
- Cloudflare Pages project: `chungnam-jobbridge-ai`
- Cloudflare D1 database: `chungnam-jobbridge-db`

## 핵심 서비스 흐름

1. 구직자 또는 기업이 아이디/비밀번호만으로 간편 가입합니다.
2. 구직자 에이전트와 기업 에이전트가 조건에 맞는 회사/인재 후보를 탐색합니다.
3. 충남 공공데이터와 직업·직종·임금 데이터를 기준으로 적합도를 검증합니다.
4. 가장 적합한 회사 또는 인재를 추천하고, 조건 충돌·조율 포인트를 정리합니다.
5. 최종면접 전 확인해야 할 체크리스트와 면접 전 패키지를 제공합니다.

## 데모 확인 순서

1. 메인 페이지 접속: https://chungnam-jobbridge-ai.pages.dev/
2. `데모 바로 보기` 또는 `자동 데모` 클릭
3. 데모 계정 자동 생성 확인
4. 에이전트 추천 결과와 점수 확인
5. 최종면접 전 체크리스트 확인
6. 필요하면 `구직자 가입`, `기업 가입`, `매칭 화면`에서 개별 흐름 확인

## 활용 데이터

| 데이터명 | 기관 | URL | 활용 목적 |
| --- | --- | --- | --- |
| 충청남도 데이터포털 올담 | 충청남도 | https://alldam.chungnam.go.kr/ | 충남 공공데이터 탐색과 지역 데이터 근거 |
| 충청남도_명품강소기업 현황 | 충청남도 | https://www.data.go.kr/data/15117839/fileData.do | 충남 우수 중소기업·산업 후보군 근거 |
| 충청남도_일반사업체수 현황 | 충청남도 | https://www.data.go.kr/data/15151251/fileData.do | 자치구별 사업체 밀집도와 근무지 설명 |
| 충청남도_기본통계 | 충청남도 | https://www.data.go.kr/data/3073203/fileData.do | 지역 인구·산업 기본 통계 설명 |
| 충청남도_행정동별 현황 | 충청남도 | https://www.data.go.kr/data/15054803/fileData.do | 구·행정동 생활권 및 통근 설명 |
| 한국고용정보원 직업분류/직종코드/임금정보 | 한국고용정보원 | https://www.data.go.kr/ | 직무 표준화, 임금·수급 보조 근거 |

## 최근 검증 결과

- 로컬 제품 테스트: `npm run check:product` 통과
- Cloudflare Pages 배포 완료
- 라이브 API 확인 완료
  - `/api/health`
  - Gemini configured: `true`
  - AI provider: `google-gemini`
- 라이브 데모 확인 완료
  - 추천 대상 예시: `천안 AI 서비스 스튜디오`
  - Gemini 분석 상태: `ok`
- 메인 화면 서비스명 확인 완료
  - `충남잡브릿지 AI`

## 주의 문구

충남잡브릿지 AI는 채용 합격이나 채용 확정을 자동으로 결정하지 않습니다. 충남 공공데이터와 사용자 입력을 바탕으로 사람이 검토할 추천 근거와 면접 전 확인사항을 정리하는 서비스입니다.
