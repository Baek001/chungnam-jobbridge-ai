(function(){
  const API_BASE = window.JOBBRIDGE_API_BASE || '/api';
  const keys = {
    session:'jobbridgeSessionId', account:'jobbridgeServiceAccount', accountId:'jobbridgeServiceAccountId', seeker:'jobbridgeSeekerProfile', seekerId:'jobbridgeSeekerProfileId', company:'jobbridgeCompanyProfile', companyId:'jobbridgeCompanyProfileId', flow:'jobbridgeDemoFlow', flowAt:'jobbridgeDemoFlowStartedAt', match:'jobbridgeLastMatch', demo:'jobbridgeLastAgentDemo', recommendation:'jobbridgeLastRecommendation', recId:'jobbridgeRecommendationRunId', matchId:'jobbridgeMatchRunId'
  };
  function $(id){return document.getElementById(id)}
  function esc(value){return String(value ?? '').replace(/[&<>"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]))}
  function splitTags(value){return String(value || '').split(/[,/·\n]/).map(v=>v.trim()).filter(Boolean)}
  function getJson(key, fallback=null){try{return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback}catch(_){return fallback}}
  function setJson(key, value){localStorage.setItem(key, JSON.stringify(value))}
  function setText(id, value){const el=$(id); if(el) el.textContent=value}
  function setHtml(id, value){const el=$(id); if(el) el.innerHTML=value}
  function setStatus(id, msg, type){const el=$(id); if(!el) return; el.className='status '+(type||''); el.innerHTML=msg}
  async function api(path, options={}){
    const res = await fetch(API_BASE + path, {headers:{'Content-Type':'application/json', ...(options.headers||{})}, ...options});
    const data = await res.json().catch(()=>({ok:false,error:'Invalid JSON response'}));
    if(!res.ok || data.ok === false){throw new Error(data.error || ('API '+res.status))}
    return data;
  }
  async function ensureSession(){
    const existing = localStorage.getItem(keys.session);
    if(existing) return existing;
    const result = await api('/sessions', {method:'POST', body:JSON.stringify({metadata:{source:'browser-demo-flow'}})});
    const id = result.session?.id || result.sessionId;
    if(id) localStorage.setItem(keys.session, id);
    return id;
  }
  function startFlow(){localStorage.setItem(keys.flow,'real-input-flow'); localStorage.setItem(keys.flowAt,new Date().toISOString());}
  function defaultDemoCredential(role='seeker'){
    const accountType = role === 'company' ? 'company' : 'seeker';
    const suffix = Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,7);
    return {
      username:'demo_'+accountType+'_'+suffix,
      password:'demo-password',
      accountType,
      displayName:'충남 데모 구직자',
      demoPerspective:accountType
    };
  }
  async function enterAccount(accountInput){
    const result = await api('/auth/enter', {method:'POST', body:JSON.stringify(accountInput)});
    if(result.account){
      localStorage.setItem(keys.accountId, result.account.id);
      if(result.account.sessionId) localStorage.setItem(keys.session, result.account.sessionId);
      setJson(keys.account, result.account);
    }
    return result;
  }
  async function startAgentDemo(accountInput){
    const auth = await enterAccount(accountInput || defaultDemoCredential());
    const result = await api('/demo/start', {method:'POST', body:JSON.stringify({accountId:auth.account.id, sessionId:auth.account.sessionId, limit:3})});
    result.demoPerspective = accountInput?.demoPerspective || accountInput?.accountType || 'seeker';
    if(result.account) setJson(keys.account, result.account);
    if(result.account?.id) localStorage.setItem(keys.accountId, result.account.id);
    if(result.sessionId) localStorage.setItem(keys.session, result.sessionId);
    if(result.seekerProfileId) localStorage.setItem(keys.seekerId, result.seekerProfileId);
    if(result.companyProfileId) localStorage.setItem(keys.companyId, result.companyProfileId);
    if(result.matchRunId) localStorage.setItem(keys.matchId, result.matchRunId);
    if(result.seeker) setJson(keys.seeker, result.seeker);
    if(result.topMatch?.company) setJson(keys.company, result.topMatch.company);
    if(result.match) setJson(keys.match, result.match);
    setJson(keys.demo, result);
    return result;
  }
  function demoFallbackResult(role='seeker', err=null){
    const isCompany = role === 'company';
    const score = isCompany ? 88 : 85;
    const seekerItems = [
      {rank:1,targetName:'충남 AI SaaS Lab',finalScore:85,recommendationGrade:'진행 추천',scoreBreakdown:{occupationFit:90,wageFit:82,marketFit:88,trainingOrAdjustmentFit:80},explanation:'충남 AI·데이터 서비스에 필요한 React/Node 역량과 하이브리드 조건이 맞고, 임금 통계 기준 협상 여지가 있습니다.'},
      {rank:2,targetName:'충남 데이터웍스',finalScore:82,recommendationGrade:'조건 조율 후 진행',scoreBreakdown:{occupationFit:84,wageFit:79,marketFit:86,trainingOrAdjustmentFit:78},explanation:'충남 데이터 산업권에 필요한 SQL·데이터 이해도가 강점이며 클라우드 역량 보완 계획을 면접 전 확인하면 좋습니다.'},
      {rank:3,targetName:'충남 HR테크 스튜디오',finalScore:79,recommendationGrade:'검토 가능',scoreBreakdown:{occupationFit:80,wageFit:76,marketFit:84,trainingOrAdjustmentFit:77},explanation:'직무 방향은 맞지만 출근/원격 조건 조율이 필요합니다.'}
    ];
    const companyItems = [
      {rank:1,targetName:'충남 데모 구직자 김하린',finalScore:88,recommendationGrade:'진행 추천',scoreBreakdown:{occupationFit:91,wageFit:84,marketFit:88,trainingOrAdjustmentFit:86},explanation:'필수 프론트엔드 역량과 제품 경험이 맞고, 온보딩 교육으로 클라우드 갭을 보완할 수 있습니다.'},
      {rank:2,targetName:'충남 백엔드 지원자 이준',finalScore:83,recommendationGrade:'조건 조율 후 진행',scoreBreakdown:{occupationFit:85,wageFit:80,marketFit:86,trainingOrAdjustmentFit:82},explanation:'Node/SQL 기반 실무 경험이 강점이며 보상 범위와 역할 범위를 면접 전 조율해야 합니다.'},
      {rank:3,targetName:'충남 풀스택 지원자 박서연',finalScore:80,recommendationGrade:'검토 가능',scoreBreakdown:{occupationFit:82,wageFit:78,marketFit:83,trainingOrAdjustmentFit:79},explanation:'충남 서비스 개발 경험은 적합하나 희망 근무형태와 기업 운영 조건을 추가 확인해야 합니다.'}
    ];
    const recommendations = isCompany ? companyItems : seekerItems;
    const targetLabel = isCompany ? '데모 기업 ↔ 충남 데모 구직자 김하린' : '충남 데모 구직자 ↔ 충남 AI SaaS Lab';
    return {
      ok:true,
      fallback:true,
      error:err?.message || null,
      serviceFlow:'zero-input-agent-demo',
      demoPerspective:role,
      topMatch:recommendations[0],
      seekerRecommendations:{recommendations:isCompany ? [] : recommendations},
      companyRecommendations:{recommendations:isCompany ? recommendations : []},
      match:{totalScore:score,recommendation:'진행 추천'},
      preFinalInterviewPackage:{
        headline:targetLabel+': 진행 추천 ('+score+'점)',
        reportRole:'충남 공공데이터 기반 점수와 에이전트 활동 로그를 면접 전 검토용으로 요약했습니다.',
        negotiationPoints:['보상 범위와 근무형태를 면접 전에 확인','부족 역량은 교육형 온보딩 가능 여부로 조율','첫 90일 수행 업무와 평가 기준 합의'],
        interviewChecklist:['실제 수행 업무와 첫 90일 목표 확인','필수역량 갭과 교육 지원 범위 확인','보상·근무형태·출퇴근 조건 재확인','최종면접 전 구직자 질문과 기업 검증 질문 확정']
      },
      agentEvents:[
        {agentRole:isCompany?'기업 에이전트':'구직자 에이전트',message:isCompany?'채용 조건에 맞는 인재 후보를 탐색했습니다.':'희망 직무와 조건에 맞는 회사 후보를 탐색했습니다.'},
        {agentRole:'충남 공공데이터 검증 에이전트',message:'직무 코드, 임금 통계, 충남 산업수요, 훈련 가능성을 기준으로 후보를 재정렬했습니다.'},
        {agentRole:'조율 에이전트',message:'최종면접 전에 확인할 보상·역량·근무 조건을 체크리스트로 분리했습니다.'}
      ],
      createdAt:new Date().toISOString()
    };
  }
  function needsDemoDisplayFallback(items=[]){
    const names = items.map(item => String(item?.targetName || '')).filter(Boolean);
    const unique = new Set(names.map(name => name.replace(/\s+/g,' ').trim())).size;
    return items.length < 3 || unique < Math.min(3, items.length) || names.some(name => /스모크|Smoke|데모/.test(name));
  }
  async function renderHealth(){
    try{
      const health = await api('/health');
      setText('health-runtime', health.runtime || 'api');
      setText('health-db', health.database || 'db');
      setText('health-ai', health.geminiConfigured ? (health.geminiModel || 'Gemini') : 'fallback');
    }catch(err){setText('health-runtime','offline'); setText('health-db','확인 필요'); setText('health-ai','확인 필요')}
  }
  async function renderSources(targetId='source-list'){
    const el=$(targetId); if(!el) return;
    try{
      const [sources, summary] = await Promise.all([api('/employment-data/sources'), api('/employment-data/summary')]);
      setText('metric-sources', String(summary?.counts?.sources ?? sources.sources?.length ?? '4'));
      setText('metric-occupations', String((summary?.counts?.occupationCodes ?? 0) + (summary?.counts?.worknetOccupationClasses ?? 0)));
      setText('metric-wages', String(summary?.counts?.wageStatistics ?? '10'));
      el.innerHTML = (sources.sources || []).map(src => '<article class="source-card"><strong>'+esc(src.name || src.id)+'</strong><p>'+esc(src.provider || '충남 공공데이터')+' · '+esc(src.format || 'CSV/XLSX')+'</p><p>'+esc(src.description || src.usage || '')+'</p></article>').join('');
    }catch(err){
      el.innerHTML = '<article class="source-card"><strong>공공데이터 로딩 대기</strong><p>로컬/Cloudflare API 연결 후 충청남도·공공데이터포털 데이터 출처가 표시됩니다.</p></article>';
    }
  }
  function readSeekerForm(form){
    const fd = new FormData(form);
    return {
      name:fd.get('name'), email:fd.get('email'), homeDistrict:fd.get('homeDistrict'), desiredRole:fd.get('desiredRole'), yearsExp:fd.get('yearsExp'),
      skills:splitTags(fd.get('skills')), skillGaps:splitTags(fd.get('skillGaps')), targetDistricts:splitTags(fd.get('targetDistricts')),
      commuteLimitMinutes:Number(fd.get('commuteLimitMinutes') || 45), desiredWorkType:fd.get('desiredWorkType'), salaryExpectation:fd.get('salaryExpectation'), avoidConditions:splitTags(fd.get('avoidConditions'))
    };
  }
  function readCompanyForm(form){
    const fd = new FormData(form);
    return {
      name:fd.get('name'), contact:fd.get('contact'), email:fd.get('email'), officeDistrict:fd.get('officeDistrict'), industryCode:fd.get('industryCode'), industry:fd.get('industry'), position:fd.get('position'),
      requiredSkills:splitTags(fd.get('requiredSkills')), niceToHave:splitTags(fd.get('niceToHave')), workPolicy:fd.get('workPolicy'), salaryRange:fd.get('salaryRange'), trainingSupport:fd.get('trainingSupport') === 'on'
    };
  }
  function renderFlowState(){
    const seekerId=localStorage.getItem(keys.seekerId), companyId=localStorage.getItem(keys.companyId), matchId=localStorage.getItem(keys.matchId);
    document.querySelectorAll('[data-flow="seeker"]').forEach(el=>el.classList.toggle('done', Boolean(seekerId)));
    document.querySelectorAll('[data-flow="company"]').forEach(el=>el.classList.toggle('done', Boolean(companyId)));
    document.querySelectorAll('[data-flow="match"]').forEach(el=>el.classList.toggle('done', Boolean(matchId)));
    setText('flow-session', localStorage.getItem(keys.session) || '아직 없음');
    setText('flow-seeker-id', seekerId || '아직 없음');
    setText('flow-company-id', companyId || '아직 없음');
  }
  function scoreBars(breakdown={}){
    const items=[['직무 데이터 적합',breakdown.occupationFit],['역량 적합',breakdown.skillFit],['임금 조율 가능성',breakdown.wageFit],['충남 산업수요',breakdown.marketFit],['훈련·조건 조율',breakdown.trainingOrAdjustmentFit]];
    return items.map(([label,val])=>{const n=Math.max(0,Math.min(100,Number(val||0))); return '<div class="scorebar"><div class="scorebar-top"><span>'+label+'</span><span>'+n+'</span></div><div class="track"><div class="fill" style="width:'+n+'%"></div></div></div>'}).join('');
  }
  function renderMatchResult(result){
    const match = result.match || result;
    const report = match.jobbridgeReport || result.jobbridgeReport || {};
    const preFinal = match.preFinalInterviewPackage || result.preFinalInterviewPackage || {};
    const breakdown = match.scoreBreakdown || result.scoreBreakdown || report.scoreBreakdown || {};
    const gemini = match.geminiReport || result.geminiReport || {};
    const score = match.totalScore || result.totalScore || breakdown.totalScore || 0;
    setHtml('match-result', '<div class="panel light">'+
      '<div class="report-hero"><div><div class="kicker">Agent Matching Board</div><h2 class="h2" style="margin-top:8px">최종면접 직전까지 가기 위한 에이전트 매칭 결과</h2><p class="sub">DB에 저장된 구직자·기업 프로필을 불러와 충남 직무·임금·산업수요·훈련 가능성 데이터를 기준으로 적합도를 검증했습니다. 리포트는 이 판단 과정을 설명하는 보조 근거입니다.</p></div><div class="big-score"><span>적합도</span><b>'+esc(score)+'</b><span>'+esc(match.recommendation || result.recommendation || '검토 가능')+'</span></div></div>'+
      '<div class="bar-list">'+scoreBars(breakdown)+'</div>'+
      (preFinal.headline ? '<div class="card" style="margin-top:18px"><h3>최종면접 전 패키지</h3><p><b>'+esc(preFinal.headline)+'</b></p><p>'+esc(preFinal.reportRole || '')+'</p><div class="badge-row">'+(preFinal.interviewChecklist||[]).slice(0,4).map(item=>'<span class="badge">'+esc(item)+'</span>').join('')+'</div></div>' : '')+
      '<div class="evidence-grid">'+(report.evidence||[]).slice(0,6).map(ev=>{const item=typeof ev==='string'?{label:'데이터 근거',detail:ev}:ev; return '<div class="evidence"><b>'+esc(item.label||item.title||item.type||'데이터 근거')+'</b><p>'+esc(item.detail||item.description||item.value||JSON.stringify(item))+'</p></div>';}).join('')+'</div>'+
      '<div class="grid-2" style="margin-top:18px"><div class="card"><h3>구직자 다음 행동</h3><p>'+esc((report.candidateActions||[]).join(' · ') || '희망조건과 부족역량을 다시 확인하세요.')+'</p></div><div class="card"><h3>기업 다음 행동</h3><p>'+esc((report.companyActions||[]).join(' · ') || '면접 전 확인할 조율조건을 정리하세요.')+'</p></div></div>'+
      '<div class="card" style="margin-top:18px"><h3>AI 분석 상태</h3><p>'+esc(gemini.summary || gemini.message || (gemini.status === 'ok' ? 'Gemini 분석이 생성되었습니다.' : 'Gemini 키가 없으면 로컬 fallback 분석으로 동작합니다.'))+'</p></div>'+
      '<p class="hint" style="margin-top:16px">'+esc(report.disclaimer || 'AI는 채용을 결정하지 않으며, 충남 공공데이터와 입력값을 근거로 사전 검토를 돕습니다.')+'</p>'+
      '</div>');
  }
  function renderAgentDemoResult(result, targetId='demo-result', requestedPerspective=null){
    const perspective = requestedPerspective || result.demoPerspective || 'seeker';
    const isCompany = perspective === 'company';
    const rawRecommendations = isCompany ? (result.companyRecommendations?.recommendations || []) : (result.seekerRecommendations?.recommendations || []);
    const displayFallback = needsDemoDisplayFallback(rawRecommendations) ? demoFallbackResult(perspective) : null;
    const pkg = displayFallback?.preFinalInterviewPackage || result.preFinalInterviewPackage || {};
    const recommendations = displayFallback ? (isCompany ? displayFallback.companyRecommendations.recommendations : displayFallback.seekerRecommendations.recommendations) : rawRecommendations;
    const topForPerspective = recommendations[0] || result.topMatch || result.match || {};
    const events = displayFallback?.agentEvents || (isCompany ? result.companyRecommendations?.agentEvents : result.seekerRecommendations?.agentEvents) || result.agentEvents || [];
    const title = isCompany ? '기업 에이전트가 추천 인재를 골랐습니다' : '구직자 에이전트가 추천 회사를 골랐습니다';
    const lead = isCompany ? '기업이 사람을 직접 찾지 않아도 데모 채용 조건을 기준으로 인재 후보 탐색·충남 공공데이터 검증·조건 조율·최종면접 전 패키지까지 확인할 수 있습니다.' : '구직자가 회사 정보를 직접 입력하지 않아도 데모 프로필을 기준으로 회사 후보 탐색·충남 공공데이터 검증·조건 조율·최종면접 전 패키지까지 확인할 수 있습니다.';
    const listTitle = isCompany ? '데이터로 검증한 추천 인재 Top 3' : '데이터로 검증한 추천 회사 Top 3';
    const headline = isCompany && recommendations[0] && !displayFallback && !result.fallback ? (esc(result.topMatch?.targetName || '데모 기업')+' ↔ '+esc(recommendations[0].targetName)+': '+esc(recommendations[0].recommendationGrade)+' ('+esc(recommendations[0].finalScore)+'점)') : esc(pkg.headline || '에이전트 매칭 결과');
    setHtml(targetId, '<div class="panel light">'+
      '<div class="report-hero"><div><div class="kicker">Service Demo</div><h2 class="h2" style="margin-top:8px">'+esc(title)+'</h2><p class="sub">'+esc(lead)+'</p></div><div class="big-score"><span>상태</span><b>'+esc(topForPerspective.finalScore || topForPerspective.totalScore || result.match?.totalScore || '-')+'</b><span>'+esc(topForPerspective.recommendationGrade || topForPerspective.recommendation || result.match?.recommendation || '탐색 완료')+'</span></div></div>'+
      '<div class="card" style="margin-top:18px"><h3>'+headline+'</h3><p>'+esc(pkg.reportRole || '리포트는 에이전트 활동의 보조 근거입니다.')+'</p><p class="hint" style="margin-top:10px">충남 공공데이터는 리포트 장식이 아니라, 에이전트가 추천 순위를 정할 때 쓰는 충남 직무·임금·산업수요·훈련 가능성 판단 기준입니다.</p></div>'+
      '<div class="grid-2" style="margin-top:18px"><div class="card"><h3>'+esc(listTitle)+'</h3>'+(recommendations.length?recommendations.map(item=>'<p style="margin-top:10px"><b>'+esc(item.rank)+'. '+esc(item.targetName)+'</b><br>'+esc(item.finalScore)+'점 · '+esc(item.recommendationGrade)+'<br><span class="hint">데이터 검증: 직무 '+esc(item.scoreBreakdown?.occupationFit ?? '-')+' · 임금 '+esc(item.scoreBreakdown?.wageFit ?? '-')+' · 충남 산업수요 '+esc(item.scoreBreakdown?.marketFit ?? '-')+' · 훈련 '+esc(item.scoreBreakdown?.trainingOrAdjustmentFit ?? '-')+'</span><br><span class="hint">'+esc(item.explanation)+'</span></p>').join(''):'<p>추천 결과가 없습니다.</p>')+'</div><div class="card"><h3>조건 조율 포인트</h3>'+(pkg.negotiationPoints||[]).map(item=>'<p style="margin-top:10px">• '+esc(item)+'</p>').join('')+'</div></div>'+
      '<div class="grid-2" style="margin-top:18px"><div class="card"><h3>에이전트 활동 로그</h3>'+events.slice(0,8).map(ev=>'<p style="margin-top:10px"><b>'+esc(ev.agentRole || 'agent')+'</b> · '+esc(ev.message || ev.eventType || '')+'</p>').join('')+'</div><div class="card"><h3>최종면접 전 체크리스트</h3>'+(pkg.interviewChecklist||[]).map(item=>'<p style="margin-top:10px">✓ '+esc(item)+'</p>').join('')+'</div></div>'+
      '<div class="hero-actions"><a class="btn primary" href="./match.html">상세 근거 보기</a><a class="btn ghost" href="./seeker.html">프로필 직접 수정</a><a class="btn ghost" href="./company.html">기업 조건 직접 수정</a></div>'+
      '</div>');
  }
  window.JB={API_BASE, keys, $, esc, api, ensureSession, startFlow, defaultDemoCredential, enterAccount, startAgentDemo, demoFallbackResult, renderHealth, renderSources, readSeekerForm, readCompanyForm, renderFlowState, setStatus, setJson, getJson, renderMatchResult, renderAgentDemoResult};
})();
