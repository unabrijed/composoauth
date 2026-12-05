import type { Claim, Guide, Source } from "@/lib/schema";
import type { GuideV2 } from "@/lib/guide-schema";
import { withCuratedScenario } from "./curated-scenarios";

const checkedAt = "2026-12-05";
const source = (id: string, title: string, url: string, publisher: string): Source => ({
  id, title, url, publisher, kind: "official", checkedAt,
});
const claim = (id: string, text: string, sourceIds: string[], conditions = ""): Claim => ({
  id, text, sourceIds, conditions, status: "sourced", check: "reviewed", observation: null,
});
const review = {
  checkedAt,
  reviewStatus: "manual" as const,
  completeness: "complete" as const,
  checkCoverage: "Primary documentation reviewed on December 5, 2026. Claims are source-reviewed, not evidence of a completed registration, authorization flow or provider approval. Effort ranges are editorial planning estimates.",
};

const github: Guide = {
  ...review,
  id: "github",
  provider: "GitHub",
  website: "https://github.com",
  summary: "A self-serve registration path, with a separate decision about organization access and whether a GitHub App fits your agent better.",
  scenario: "A web-based agent acting on behalf of external GitHub users. This guide covers a GitHub.com OAuth app; Marketplace listing and GitHub Enterprise Server are separate paths.",
  audience: "external",
  task: "Let customers connect GitHub so an agent can act on their behalf.",
  verdict: "self_serve",
  verdictReason: "GitHub documents direct app registration. Customer organization approval can still block access, and repository-specific automation may be better served by a GitHub App.",
  verdictClaimIds: ["gh-register", "gh-organization", "gh-app-type"],
  effort: {
    label: "30–60 minutes for initial configuration",
    basis: "estimate",
    explanation: "Editorial estimate for an existing account, known permissions and a working callback. Excludes implementing the integration, security review and customer-admin coordination.",
    claimIds: ["gh-register", "gh-fields", "gh-flow"],
  },
  wait: {
    label: "Customer-admin timing varies",
    basis: "unknown",
    explanation: "Registration is documented as self-serve. No customer organization approval turnaround was established; request that approval early if you need organization resources.",
    claimIds: ["gh-register", "gh-organization"],
  },
  nextAction: "Decide whether the agent acts as a user across their account or needs selected repositories and its own identity. Compare app types before registering credentials.",
  nextActionClaimIds: ["gh-app-type"],
  requirements: [
    { title: "An owning account and public app details", claimIds: ["gh-register", "gh-fields"] },
    { title: "A callback and an authorization flow", claimIds: ["gh-flow", "gh-callbacks"] },
    { title: "Minimum permissions and an organization-access plan", claimIds: ["gh-scopes", "gh-organization"] },
    { title: "Token expiry handling", claimIds: ["gh-tokens"] },
  ],
  steps: [
    { id: "choose-type", title: "Choose the app type", detail: "An agent can help map your actions to permissions. Choose the ownership and access model yourself; this guide does not register either app type for you.", owner: "agent_assisted", link: "https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/differences-between-github-apps-and-oauth-apps", claimIds: ["gh-app-type", "gh-scopes"] },
    { id: "register", title: "Register the OAuth app", detail: "Sign in to the owning account and open Developer settings → OAuth apps. Supply the application name, homepage and callback; keep private infrastructure details out of public fields.", owner: "developer", link: "https://github.com/settings/applications/new", claimIds: ["gh-register", "gh-fields", "gh-callbacks"] },
    { id: "permissions", title: "Map actions to the smallest permission set", detail: "Prepare an action-to-scope list before building the consent request. In particular, inspect the breadth of repo access rather than selecting it by habit.", owner: "agent_assisted", link: "https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps", claimIds: ["gh-scopes"] },
    { id: "authorize", title: "Exercise a real authorization flow", detail: "Connect a test account through your callback and confirm one intended API action. Treat this as your acceptance test; this guide has not executed it.", owner: "developer", link: "https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps", claimIds: ["gh-flow", "gh-tokens"] },
    { id: "organization", title: "Resolve customer organization access", detail: "If organization access is restricted, the customer authorizes the app personally, requests access from Authorized OAuth Apps, and involves an organization owner.", owner: "customer_admin", link: "https://docs.github.com/en/account-and-profile/how-tos/organization-membership/requesting-organization-approval-for-oauth-apps", claimIds: ["gh-organization"] },
  ],
  blockers: [
    { title: "Personal authorization succeeds, organization access fails", detail: "A user's consent does not replace the organization's access decision.", nextAction: "Ask the customer to request owner approval for the affected organization.", claimIds: ["gh-organization"] },
    { title: "The permission request is broader than the feature", detail: "The repo scope includes extensive access to public and private repositories; it is not a single-repository read permission.", nextAction: "Reconsider a GitHub App with selected repositories and granular permissions.", claimIds: ["gh-scopes", "gh-app-type"] },
    { title: "A background agent loses access", detail: "Do not assume new OAuth access tokens remain valid indefinitely.", nextAction: "Check the app's expiry configuration and exercise refresh and reconnection handling.", claimIds: ["gh-tokens"] },
  ],
  branches: [
    { label: "User-delegated actions", detail: "An OAuth app can suit actions performed as the connected user. It cannot exceed that user's existing access.", claimIds: ["gh-app-type", "gh-scopes"] },
    { label: "Selected repositories or independent automation", detail: "Compare a GitHub App before committing to an OAuth app. Its installation and permission model is different.", claimIds: ["gh-app-type"] },
    { label: "Organization customers", detail: "Include the customer's organization approval step in onboarding, even after app registration is complete.", claimIds: ["gh-organization"] },
  ],
  claims: [
    claim("gh-register", "You can register an OAuth app under a personal account or an organization where you have administrative access; the documented registration flow ends with registering the application.", ["gh-create"]),
    claim("gh-fields", "Registration asks for an application name, homepage URL and authorization callback URL, with an optional description. GitHub warns that app details should be suitable for public disclosure.", ["gh-create"]),
    claim("gh-app-type", "OAuth apps act as a user. GitHub Apps also support acting independently, use finer permissions and let users select repository access; GitHub recommends considering that app type.", ["gh-compare"]),
    claim("gh-scopes", "OAuth scopes do not increase the user's own permissions. The repo scope covers broad public/private repository access, including write operations; request only the access your feature needs.", ["gh-scope-docs"]),
    claim("gh-callbacks", "The current GitHub.com registration documentation permits up to 10 callback URLs per OAuth app.", ["gh-create"], "GitHub.com documentation checked on the displayed date; do not assume the same feature exists on every Enterprise Server version."),
    claim("gh-flow", "GitHub supports an authorization-code flow for browser-based OAuth apps and a device flow for clients without a browser. The web flow returns the user to your application before API access.", ["gh-auth"]),
    claim("gh-tokens", "When expiring tokens are enabled, access lasts eight hours and refresh tokens expire after six months without use.", ["gh-auth"], "Inspect the actual app setting and token response. Existing tokens and older server versions can behave differently."),
    claim("gh-organization", "Organization members can request owner approval for OAuth app access. The documented process requires personal authorization first, then an organization access request from Authorized OAuth Apps.", ["gh-org"], "Applies when organization access needs approval; registration does not grant that access."),
  ],
  sources: [
    source("gh-create", "Registering a GitHub OAuth app", "https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app", "GitHub"),
    source("gh-compare", "Comparing GitHub Apps and OAuth apps", "https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/differences-between-github-apps-and-oauth-apps", "GitHub"),
    source("gh-scope-docs", "OAuth scope reference", "https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps", "GitHub"),
    source("gh-auth", "Authorization and token expiry", "https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps", "GitHub"),
    source("gh-org", "Requesting organization owner approval", "https://docs.github.com/en/account-and-profile/how-tos/organization-membership/requesting-organization-approval-for-oauth-apps", "GitHub"),
  ],
  unresolved: ["No authenticated registration or end-to-end token exchange was performed for this guide.", "GitHub's creation guide says expiry is enabled by default, while its app-comparison page describes long-lived defaults. Confirm the live setting; this guide only asserts the documented behavior when expiry is enabled.", "A specific customer's organization restrictions and approval timing must be checked with that customer.", "Marketplace listing and version-specific GitHub Enterprise Server behavior are outside this scenario."],
};

const slack: Guide = {
  ...review,
  id: "slack",
  provider: "Slack",
  website: "https://slack.com",
  summary: "A workspace prototype is straightforward. Commercial distribution adds Marketplace readiness, an installation prerequisite and a review queue.",
  scenario: "A commercial agent installed by external customer workspaces, potentially reading conversation history. The internal-workspace path is shown separately.",
  audience: "external",
  task: "Let customer workspaces install an agent that reads conversations and responds in Slack.",
  verdict: "review_required",
  verdictReason: "Plan the Marketplace path for commercial distribution. Broad conversation access also needs a convincing use case; a working development install does not establish distribution readiness.",
  verdictClaimIds: ["sl-commercial", "sl-scopes", "sl-ready"],
  effort: {
    label: "1–2 hours to configure a prototype",
    basis: "estimate",
    explanation: "Editorial estimate with workspace access and an existing callback. Building the agent, recruiting customer workspaces and producing review materials are additional work and are not estimated here.",
    claimIds: ["sl-create", "sl-oauth"],
  },
  wait: {
    label: "Two review stages; allow for feedback",
    basis: "documented",
    explanation: "Slack lists up to 10 business days for preliminary feedback and up to 10 weeks for functional review of new submissions. These are stage estimates, not a guaranteed approval date; preparation and corrections add time.",
    claimIds: ["sl-timeline"],
  },
  nextAction: "List the exact Slack actions and decide whether you need conversation-history access. Then compare your commercial use case with the Marketplace submission guidelines.",
  nextActionClaimIds: ["sl-commercial", "sl-scopes"],
  requirements: [
    { title: "A development workspace and configured permissions", claimIds: ["sl-create", "sl-oauth"] },
    { title: "A usable installation flow for other workspaces", claimIds: ["sl-distribute"] },
    { title: "Marketplace eligibility and active installations", claimIds: ["sl-ready"] },
    { title: "An explanation for broad conversation access", claimIds: ["sl-scopes", "sl-history"] },
    { title: "Review assets and support information", claimIds: ["sl-materials"] },
  ],
  steps: [
    { id: "scope", title: "Map the feature to Slack permissions", detail: "An agent can help inventory API methods and their scopes. The developer must verify that each requested permission is necessary.", owner: "agent_assisted", link: "https://docs.slack.dev/slack-marketplace/slack-marketplace-app-guidelines-and-requirements/", claimIds: ["sl-scopes", "sl-oauth"] },
    { id: "create", title: "Create and install a development app", detail: "Use Slack's app dashboard, select your development workspace, configure the needed scopes, and install the app there.", owner: "developer", link: "https://api.slack.com/apps", claimIds: ["sl-create"] },
    { id: "distribute", title: "Configure external installation", detail: "Set up the OAuth flow and distribution settings. Check bot and user permissions separately and verify a fresh customer install.", owner: "developer", link: "https://docs.slack.dev/app-management/distribution/", claimIds: ["sl-distribute", "sl-oauth"] },
    { id: "eligibility", title: "Check readiness before submitting", detail: "Confirm eligibility in the submission screen. Recruit real early users and document a complete customer test.", owner: "developer", link: "https://docs.slack.dev/slack-marketplace/slack-marketplace-review-guide/", claimIds: ["sl-ready"] },
    { id: "materials", title: "Prepare the listing and review materials", detail: "Gather support and privacy information and a complete demonstration of the product. A separate agent can help review the checklist; this tool does not submit materials.", owner: "agent_assisted", link: "https://docs.slack.dev/slack-marketplace/slack-marketplace-app-guidelines-and-requirements/", claimIds: ["sl-materials", "sl-scopes"] },
    { id: "review", title: "Submit and work through review feedback", detail: "Monitor the app's submission and address reviewer feedback. Keep launch commitments conditional on the outcome.", owner: "provider", link: "https://docs.slack.dev/slack-marketplace/slack-marketplace-review-guide/", claimIds: ["sl-timeline", "sl-ready"] },
  ],
  blockers: [
    { title: "History retrieval is too slow for the agent", detail: "Affected unlisted commercial installations have much lower history and reply read limits.", nextAction: "Check the method-specific limit and your actual workload before promising bulk conversation access.", claimIds: ["sl-history", "sl-exceptions"] },
    { title: "The app is not ready to enter the review queue", detail: "App settings alone do not establish eligibility.", nextAction: "Resolve the unmet prerequisite shown in the submission screen.", claimIds: ["sl-ready"] },
    { title: "Requested scopes are difficult to justify", detail: "Broad workspace data access is scrutinized and may not suit the proposed feature.", nextAction: "Reduce permissions or explain the specific customer action that requires each one.", claimIds: ["sl-scopes"] },
  ],
  branches: [
    { label: "Only your own workspace", detail: "An undistributed app can stay in its associated workspace. The commercial non-Marketplace history reduction does not apply to internal customer-built apps.", claimIds: ["sl-distribute", "sl-exceptions"] },
    { label: "New commercial customer installations", detail: "Plan Marketplace distribution and check the two history-reading methods against the product's needs.", claimIds: ["sl-commercial", "sl-history"] },
    { label: "Existing unlisted installations", detail: "Slack's updated changelog excludes existing installations from that rate-limit reduction. Do not apply that exemption to new installs.", claimIds: ["sl-exceptions"] },
  ],
  claims: [
    claim("sl-create", "Slack's setup flow creates an app in a selected development workspace, adds scopes and installs it into that workspace.", ["sl-setup"]),
    claim("sl-distribute", "New apps are initially tied to one workspace. Distribution to other workspaces requires an OAuth installation flow and the distribution configuration.", ["sl-distribution"]),
    claim("sl-oauth", "Slack's v2 installation flow asks for scopes and exchanges an approved authorization code for tokens. Bot permissions use scope; user permissions use user_scope.", ["sl-auth"]),
    claim("sl-commercial", "Slack describes its Marketplace as the appropriate channel for commercial distribution, including customer-created templates that connect to a commercial product.", ["sl-rate-change"], "Treat this as a provider distribution requirement, not merely a rate-limit optimization."),
    claim("sl-history", "For affected new commercial non-Marketplace apps and new installs, conversations.history and conversations.replies are each limited to one request per minute and at most 15 objects per request.", ["sl-rate-change"]),
    claim("sl-exceptions", "The updated rate-limit announcement exempts internal customer-built apps and existing unlisted installations from that reduction.", ["sl-rate-change"], "This exception does not exempt new commercial installs or remove distribution requirements."),
    claim("sl-ready", "The current review prerequisites include a working, tested product and at least 10 active workspace installs; activity means use within the previous 28 days. Discovery API security/compliance partners have an exception.", ["sl-review"]),
    claim("sl-timeline", "Slack publishes preliminary feedback of up to 10 business days and functional review of up to 10 weeks for a new submission. Preliminary resubmissions restart the queue; timing depends on volume.", ["sl-review"], "These durations describe review stages, not total time to approval."),
    claim("sl-scopes", "Marketplace guidelines scrutinize broad access to workspace data and require a clear use case for the requested permissions.", ["sl-guidelines"]),
    claim("sl-materials", "Marketplace guidelines require public support and privacy information. Review also requires a product demonstration and appropriate test access.", ["sl-guidelines", "sl-review"]),
  ],
  sources: [
    source("sl-setup", "Create and configure a Slack app", "https://docs.slack.dev/app-management/quickstart-app-settings/", "Slack"),
    source("sl-distribution", "App lifecycle and distribution", "https://docs.slack.dev/app-management/distribution/", "Slack"),
    source("sl-auth", "OAuth installation flow", "https://docs.slack.dev/authentication/installing-with-oauth/", "Slack"),
    source("sl-rate-change", "Commercial non-Marketplace rate-limit changes", "https://docs.slack.dev/changelog/2025/05/29/rate-limit-changes-for-non-marketplace-apps/", "Slack"),
    source("sl-review", "Marketplace prerequisites and review stages", "https://docs.slack.dev/slack-marketplace/slack-marketplace-review-guide/", "Slack"),
    source("sl-guidelines", "Marketplace submission requirements", "https://docs.slack.dev/slack-marketplace/slack-marketplace-app-guidelines-and-requirements/", "Slack"),
  ],
  unresolved: ["No authenticated app creation, workspace installation or Marketplace submission was performed for this guide.", "The developer's actual eligibility, current review queue and scope acceptance must be confirmed in their submission.", "Customer-specific workspace installation policies may create an additional onboarding dependency."],
};

const gmail: Guide = {
  ...review,
  id: "gmail",
  provider: "Gmail",
  website: "https://developers.google.com/workspace/gmail/api/guides",
  summary: "Choose the smallest permission set first. Sending mail and reading an inbox lead to different verification requirements, especially for a server-based agent.",
  scenario: "An externally available, server-based agent that reads customers' Gmail. Send-only, internal-organization and creator-only alternatives are shown below.",
  audience: "external",
  task: "Read customer inboxes to summarize messages through a server-based agent.",
  verdict: "review_required",
  verdictReason: "Inbox-reading scopes are restricted. For this external server-based scenario, plan restricted-scope verification and assess the security-assessment requirement before promising a launch date.",
  verdictClaimIds: ["gm-scopes", "gm-restricted"],
  effort: {
    label: "1–3 hours for initial console setup",
    basis: "estimate",
    explanation: "Editorial estimate with a Cloud project, known scopes and a working callback. Product development, domain work, review materials and any security assessment are additional and may dominate the effort.",
    claimIds: ["gm-consent", "gm-client", "gm-materials", "gm-restricted"],
  },
  wait: {
    label: "6 weeks: restricted-scope review estimate",
    basis: "documented",
    explanation: "Google publishes expected times per stage: 2–3 business days for brand verification, 10 business days for sensitive scopes and 6 weeks for restricted scopes. These are not guaranteed. Preparation and any assessment dependency still need to be planned; a total launch date is not established.",
    claimIds: ["gm-review-times", "gm-restricted"],
  },
  nextAction: "Write down whether the feature only sends mail or must read existing messages. Map those actions to exact Gmail scopes before configuring the project.",
  nextActionClaimIds: ["gm-scopes"],
  requirements: [
    { title: "An explicit audience and minimum scope set", claimIds: ["gm-scopes", "gm-consent"] },
    { title: "A configured OAuth client and callback", claimIds: ["gm-client"] },
    { title: "Domain ownership and accurate public disclosures", claimIds: ["gm-materials"] },
    { title: "A demonstration of the requested data access", claimIds: ["gm-materials"] },
    { title: "Restricted-data assessment when applicable", claimIds: ["gm-restricted"] },
  ],
  steps: [
    { id: "scope", title: "Map the feature to exact scopes", detail: "An agent can help produce an action-to-scope inventory. Verify it against your API calls and remove permissions that the working feature does not need.", owner: "agent_assisted", link: "https://developers.google.com/workspace/gmail/api/auth/scopes", claimIds: ["gm-scopes"] },
    { id: "audience", title: "Configure consent and audience", detail: "Set the app details, contact information, audience and declared scopes in Google Auth Platform. Use the correct audience for the actual users.", owner: "developer", link: "https://developers.google.com/workspace/guides/configure-oauth-consent", claimIds: ["gm-consent", "gm-personal", "gm-internal"] },
    { id: "client", title: "Create the OAuth client", detail: "Choose the client type for your platform and register the callback used by your integration. Follow the requirements for that client type; never paste credentials into a shared guide.", owner: "developer", link: "https://developers.google.com/workspace/guides/create-credentials", claimIds: ["gm-client"] },
    { id: "test", title: "Test with the intended account type", detail: "Exercise consent and a representative action. Account for Testing limits during a longer pilot.", owner: "developer", link: "https://support.google.com/cloud/answer/15549945?hl=en", claimIds: ["gm-testing"] },
    { id: "review-materials", title: "Prepare the verification package", detail: "Verify domain ownership, publish accurate app and privacy information, and record the consent flow and the feature's use of each permission. An agent can help organize evidence; you must validate and submit it.", owner: "developer", link: "https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification", claimIds: ["gm-materials"] },
    { id: "assessment", title: "Resolve verification and assessment requirements", detail: "For restricted data handled by your server, confirm the applicable assessment path and complete Google's follow-up requests. Publishing the app is not evidence that scope verification passed.", owner: "provider", link: "https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification", claimIds: ["gm-restricted", "gm-publish"] },
  ],
  blockers: [
    { title: "A long-running pilot needs repeated reconnection", detail: "Refreshing a token does not remove Testing expiry.", nextAction: "Evaluate the production path before extending the pilot.", claimIds: ["gm-testing", "gm-publish"] },
    { title: "Inbox access adds an assessment dependency", detail: "Handling restricted customer data on a server changes the verification work required.", nextAction: "Confirm the assessment requirement and investigate whether a narrower feature can satisfy the customer need.", claimIds: ["gm-scopes", "gm-restricted"] },
    { title: "The review cannot establish why a scope is needed", detail: "The actual product, scope justification and demonstration must agree.", nextAction: "Remove unused scopes and demonstrate the complete user path for those retained.", claimIds: ["gm-materials"] },
  ],
  branches: [
    { label: "Only send email", detail: "gmail.send is sensitive rather than restricted. Review the sensitive-scope route and its exceptions instead of assuming the inbox-reading path applies.", claimIds: ["gm-scopes", "gm-sensitive"] },
    { label: "Read or modify inbox messages", detail: "gmail.readonly and gmail.modify are restricted. Include server data handling in your verification planning.", claimIds: ["gm-scopes", "gm-restricted"] },
    { label: "Only the app creator", detail: "Consider Personal mode, but note its permanent audience restriction before selecting it.", claimIds: ["gm-personal"] },
    { label: "Only your organization", detail: "Evaluate the Internal path with your organization administrator.", claimIds: ["gm-internal"] },
  ],
  claims: [
    claim("gm-scopes", "gmail.send is a sensitive scope. gmail.readonly, gmail.modify and gmail.compose are restricted scopes. Select the least access that supports the actual feature.", ["gm-scope-docs"]),
    claim("gm-consent", "OAuth setup includes the app identity, audience, contact details and requested scopes in Google Auth Platform. The consent screen communicates the access requested.", ["gm-consent-docs"]),
    claim("gm-client", "OAuth client IDs are used for user-authorized access. Client setup depends on the application platform; web clients configure authorized redirect URIs and receive client credentials.", ["gm-credentials"]),
    claim("gm-testing", "External apps in Testing have a 100-test-user limit and seven-day authorizations, including refresh tokens. Identity-only requests have an exception that does not cover Gmail scopes.", ["gm-audience"]),
    claim("gm-personal", "Personal mode permits only the creating Google account, avoids verification and seven-day Testing expiry, and cannot later be changed to External or Internal.", ["gm-audience"]),
    claim("gm-internal", "Internal use is limited to the project's Google organization. Organization-owned internal apps can qualify for a verification exception, but administrator controls can still apply.", ["gm-audience", "gm-restricted-docs"]),
    claim("gm-sensitive", "Sensitive-scope verification depends on the requested access and applicable exceptions; its preparation includes minimum permissions and an explanation of how the app uses them.", ["gm-sensitive-docs"]),
    claim("gm-restricted", "Restricted-scope apps need the relevant verification unless an exception applies. Accessing restricted data through a server can require a Google-approved third-party security assessment, renewed at least every 12 months.", ["gm-restricted-docs"], "The main guide assumes external customers and server-side inbox processing; personal and internal exceptions need separate evaluation."),
    claim("gm-materials", "Verification preparation includes domain ownership, accurate branding, public app/privacy information and scope justifications. A demo must show consent and how the requested permissions are used.", ["gm-sensitive-docs"]),
    claim("gm-publish", "In production publishing status does not establish approval of the app's sensitive or restricted scopes.", ["gm-audience"]),
    claim("gm-review-times", "Google lists expected verification times of 2–3 business days for brand review, 10 business days for sensitive scopes and 6 weeks for restricted scopes.", ["gm-verification-faq"], "These stage estimates are not guaranteed and depend on developer responsiveness. They are not an end-to-end launch date or an independently measured security-assessment duration."),
  ],
  sources: [
    source("gm-scope-docs", "Gmail scope classifications", "https://developers.google.com/workspace/gmail/api/auth/scopes", "Google"),
    source("gm-audience", "Personal, Internal and External app audiences", "https://support.google.com/cloud/answer/15549945?hl=en", "Google"),
    source("gm-consent-docs", "Consent configuration", "https://developers.google.com/workspace/guides/configure-oauth-consent", "Google"),
    source("gm-credentials", "OAuth client credentials", "https://developers.google.com/workspace/guides/create-credentials", "Google"),
    source("gm-sensitive-docs", "Sensitive-scope verification", "https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification", "Google"),
    source("gm-restricted-docs", "Restricted scopes and security assessment", "https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification", "Google"),
    source("gm-verification-faq", "Published verification stage estimates", "https://support.google.com/cloud/answer/13463817?hl=en", "Google"),
  ],
  unresolved: ["No Cloud Console registration, Gmail authorization or assessment was completed for this guide.", "The total review wait, assessment cost and remediation effort are not established for the developer's app.", "The actual data flow, permitted use case and any verification exception must be assessed for the implemented feature."],
};

export const curatedGuides: GuideV2[] = [github, slack, gmail].map(withCuratedScenario);

export function getCuratedGuide(id: string): GuideV2 | undefined {
  return curatedGuides.find((guide) => guide.id === id);
}
