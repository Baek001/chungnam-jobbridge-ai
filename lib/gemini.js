const GEMINI_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3-flash-preview";

function hasGeminiKey() {
  return Boolean(GEMINI_KEY && !GEMINI_KEY.startsWith("replace-") && !GEMINI_KEY.startsWith("your-"));
}

function fallbackAgentReport({ seeker, company, jobbridgeFit }) {
  const riskText = jobbridgeFit.riskReasons?.length ? jobbridgeFit.riskReasons.join(" ") : "큰 조건 충돌은 감지되지 않았습니다.";
  return {
    status: "fallback",
    provider: "local",
    model: null,
    summary: `${seeker.name || "구직자"} ↔ ${company.name || company.companyName || "기업"} 매칭은 충남잡브릿지 ${jobbridgeFit.overallScore}점, 리스크 ${jobbridgeFit.riskLevel}로 산정되었습니다.`,
    seekerActions: jobbridgeFit.candidateActions || [],
    companyActions: jobbridgeFit.companyActions || [],
    riskChecklist: jobbridgeFit.riskReasons || [],
    text: [
      `추천 판단: 충남잡브릿지 ${jobbridgeFit.overallScore}점 / 리스크 ${jobbridgeFit.riskLevel}.`,
      `구직자 제안: ${(jobbridgeFit.candidateActions || []).join(" ") || "지원 전 근무 방식과 근무 조건을 확인하세요."}`,
      `기업 제안: ${(jobbridgeFit.companyActions || []).join(" ") || "필수/우대 조건을 구분해 후보군을 확인하세요."}`,
      `확인 리스크: ${riskText}`,
    ].join("\n"),
  };
}

async function analyzeMatchWithGemini({ seeker, company, jobbridgeFit }) {
  const fallback = fallbackAgentReport({ seeker, company, jobbridgeFit });
  if (!hasGeminiKey()) return fallback;

  const prompt = `당신은 충남잡브릿지 AI의 구인구직 조율 에이전트입니다. 채용 확정이나 합격 가능성을 단정하지 말고, 사람이 최종 판단할 수 있게 한국어로 짧게 정리하세요.\n\n구직자: ${JSON.stringify(seeker)}\n기업: ${JSON.stringify(company)}\n충남 공공데이터 점수: ${JSON.stringify({
    total: jobbridgeFit.overallScore,
    occupationFit: jobbridgeFit.occupationFit,
    skillFit: jobbridgeFit.skillFit,
    wageFit: jobbridgeFit.wageFit,
    marketFit: jobbridgeFit.marketFit,
    trainingOrAdjustmentFit: jobbridgeFit.trainingOrAdjustmentFit,
  })}\n근거: ${JSON.stringify(jobbridgeFit.evidence)}\n리스크: ${JSON.stringify(jobbridgeFit.riskReasons)}\n\n다음 형식으로 작성하세요:\n1. 추천 판단 1문장\n2. 구직자에게 제안 2개\n3. 기업에게 제안 2개\n4. 확인해야 할 리스크`;

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`, {
      method: "POST",
      headers: {
        "x-goog-api-key": GEMINI_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.25, maxOutputTokens: 700 },
      }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data?.error?.message || "Gemini request failed");
    const text = (data.candidates || [])
      .flatMap((candidate) => candidate.content?.parts || [])
      .map((part) => part.text || "")
      .join("\n")
      .trim();
    if (!text) throw new Error("Gemini returned no text");
    return {
      ...fallback,
      status: "ok",
      provider: "google-gemini",
      model: GEMINI_MODEL,
      text,
      rawUsage: data.usageMetadata || null,
    };
  } catch (error) {
    return {
      ...fallback,
      status: "fallback",
      provider: "google-gemini",
      model: GEMINI_MODEL,
      error: error.message,
    };
  }
}

module.exports = { hasGeminiKey, analyzeMatchWithGemini, fallbackAgentReport, GEMINI_MODEL };
