const REQUIRED_SCORE_FIELDS = ['seekerScore', 'companyScore', 'publicDataScore', 'finalScore'];
const REQUIRED_AGENT_ROLES = ['seeker', 'company', 'public_data', 'condition_adjuster'];

export function assertRecommendationResponse(result, { expectedActorType = 'seeker' } = {}) {
  if (!result || result.ok !== true) throw new Error('recommendation response ok=true expected');
  if (result.actorType !== expectedActorType) throw new Error(`actorType ${expectedActorType} expected, got ${result.actorType}`);
  if (!result.recommendationRunId) throw new Error('recommendationRunId missing');
  if (!Array.isArray(result.recommendations) || result.recommendations.length < 1) throw new Error('recommendations missing');
  if (!Array.isArray(result.bilateralBoard) || result.bilateralBoard.length < 1) throw new Error('bilateralBoard missing');

  const top = result.recommendations[0];
  for (const field of REQUIRED_SCORE_FIELDS) {
    if (!Number.isFinite(Number(top[field]))) throw new Error(`${field} must be numeric`);
  }
  if (!top.recommendationGrade) throw new Error('recommendationGrade missing');
  if (!top.negotiationPotential) throw new Error('negotiationPotential missing');
  if (!Array.isArray(top.agentEvents) || top.agentEvents.length < 4) throw new Error('agentEvents missing on top recommendation');

  const roles = new Set(top.agentEvents.map((event) => event.agentRole));
  for (const role of REQUIRED_AGENT_ROLES) {
    if (!roles.has(role)) throw new Error(`agent role ${role} missing`);
  }
  return top;
}
