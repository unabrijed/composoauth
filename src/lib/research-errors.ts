import OpenAI from "openai";

const quotaMessages: Record<string, string> = {
  insufficient_quota: "OpenAI reported insufficient API quota. The app owner needs to check API billing, available credits and usage limits before starting another attempt.",
  credit_balance_exhausted: "The OpenAI API credit balance is exhausted. The app owner needs to check API billing and activate or add credits before starting another attempt.",
  organization_spend_limit_exceeded: "The OpenAI organization spending limit was reached. The app owner needs to review that limit before starting another attempt.",
  project_spend_limit_exceeded: "The OpenAI project spending limit was reached. The app owner needs to review that project's limit before starting another attempt.",
  api_key_spend_limit_exceeded: "The OpenAI API key spending limit was reached. The app owner needs to review that key's limit before starting another attempt.",
  organization_usage_limit_exceeded: "The OpenAI organization usage limit was reached. The app owner needs to check the organization's approved API quota before starting another attempt.",
};
const safeCodes = new Set([...Object.keys(quotaMessages), "rate_limit_exceeded", "slow_down"]);

// Only known codes and fixed messages leave this boundary. SDK messages, bodies,
// headers and arbitrary code/type values can contain private account information.
export function diagnoseResearchError(error: unknown) {
  const apiError = error instanceof OpenAI.APIError ? error : null;
  const status = apiError?.status;
  const httpStatus = typeof status === "number" && Number.isInteger(status) && status >= 100 && status <= 599 ? status : null;
  const code = apiError?.code && safeCodes.has(apiError.code) ? apiError.code
    : apiError?.type === "insufficient_quota" ? "insufficient_quota" : null;
  const details = { httpStatus, code };

  if (httpStatus === 429) {
    if (code && Object.hasOwn(quotaMessages, code)) return { ...details, category: "openai_quota",
      stageMessage: "Research is blocked by the OpenAI API quota or billing limit.", message: quotaMessages[code] };
    if (code === "rate_limit_exceeded" || code === "slow_down" || apiError?.type === "rate_limit_error") return { ...details, category: "openai_rate_limit",
      stageMessage: "OpenAI temporarily limited research requests.",
      message: "OpenAI's request or token rate limit was reached. Wait for the limit to reset before starting another attempt." };
    return { ...details, category: "openai_429", stageMessage: "OpenAI rejected the research request.",
      message: "OpenAI returned HTTP 429: a rate limit or unavailable API quota. The app owner should check API credits and usage limits before retrying." };
  }

  return { ...details, category: apiError ? `upstream_${httpStatus ?? "connection"}` : "research_incomplete",
    stageMessage: "Research could not finish. You can try again.",
    message: "The research service was unavailable or did not return usable evidence. No completed guide was fabricated." };
}
