# Staticbot reviewer preparation and video rehearsal

Prepared 2026-11-20; backend, source fixture, and target provisioning verification updated 2026-11-21. This is a preparation record and recording script, not evidence that the ChatGPT test cases have passed.

Review cases and recording sequence updated 2026-12-05. The account, fixture and browser observations below remain historical observations from November; they were not reverified by this text update. All revised native-host cases still need to run.

## Verified in Chrome — historical observations

| Item | Observed state |
| --- | --- |
| Staticbot account | `openai-review@staticbot.dev`; email verified |
| Workspace | Default Organization; reviewer is Owner; `62ab8fcd-8bf2-4cb8-bacf-8f6f9283ef03` |
| Source repository | `https://github.com/staticbot-test/tipsy-jar`, branch `main` |
| Imported template | Tipsy Jar; `e9427609-a141-42ea-b5da-e46913f6ca28` |
| Connected project | Tipsy Jar; `7451ecc8-968f-4687-a344-bcda09e172ea` |
| Source control | GitHub connected in this reviewer workspace |
| Prepared hosting fixture | Free Staticbot preview, commit `90318d2`; deployment `e2502e0f-8a41-4f5f-a67f-f8be68a23293` completed |
| Preview URL | `https://5cc04291e55e.preview.frever.net/`; opened successfully and renders the demo-payment UI |
| Supabase target | `tipsy-jar-openai-review`, project ref `rbhirjwvtxtbwbpckfnn`; created through Staticbot's migration creation dialog on 2026-11-21 and selected as the target |
| Target organization and region | FREVER (`zvsdyrrhjyjneknddqms`), Free plan, Nano compute, Central EU (Frankfurt), `eu-central-1`; verified in Supabase |
| Target readiness | Healthy. Supabase Table Editor confirmed no tables or views in the `public` schema. No application data was copied to the target. |
| Reviewer Supabase connection | Connected in the reviewer workspace after the user completed organization-scoped OAuth authorization |
| Migration records | No migration was prepared or started by this target-provisioning task; the new-migration form remains open |
| Production hosting | Not launched; the created deployment is a preview |
| Automatic deployment | Off when inspected |
| Prepared website check | `https://staticbot.dev` checked in the reviewer workspace; UI reports Lovable / Vite single-page app, with backend unknown. These are scanner findings, not an independent architecture verification. |
| Lovable source backend | Functions deployed and ten simulated tips created on 2026-11-21; the records persisted after a full app reload |
| Mock-payment live checks | Preflight 204 and unauthenticated POST 401; signed-in app → mock endpoint → Tip Wall flow verified with the dedicated reviewer app user |
| Legacy payment routes | `get-paddle-price` and `payments-webhook` both return 410: real payments disabled |
| Demo app user | User created and signed into Tip Jar as `openai-review@staticbot.dev`; every seeded tip displays that author. A second fictional app user is optional, not a prerequisite for the initial migration. |
| Source tip fixture | Initially empty wall; created exactly ten mock tips through the app. Three $3, four $5, three $10; 5,900 simulated USD cents total; two blank messages and one em-dash message. Counts, author, amounts, and messages verified after a full reload. |
| Reviewer OAuth in ChatGPT | Not verified in this preparation session; browser sign-in alone does not verify MCP OAuth |
| Current submission ZIP | User reports uploading it on 2026-11-20. Local `staticbot-1.8.4.zip` from today matches the current version, contains the icon, seven skills, and five positive / three negative cases; ZIP integrity passed. It was inspected without rebuilding or uploading. |
| Local submission checks | `validate:submission` passed for 128 tools and their annotations/justifications; `validate:versions` passed for version 1.8.4 in all eight locations |
| Public MCP/OAuth preflight | Health and readiness 200; protected MCP correctly returns 401 with a resource-discovery challenge; resource and OAuth discovery 200; domain challenge present. These checks do not prove reviewer token exchange or portal domain verification. |

The Staticbot preview currently uses the source backend configuration and is not evidence of a completed backend migration. The source app's mock payment flow and persistence are now verified with the dedicated reviewer login. No real payments were involved. The user performed the backend deployment and account setup; sample tips were created through the application UI.

## Submission requirements checked

The [official submission guide](https://developers.openai.com/plugins/deploy/submission) requires five positive cases, three negative cases, a reviewer-accessible walkthrough recording, release notes, and a usable dedicated test account with sample data. Run the positive cases using that account. Reviewer sign-in must work without interactive verification codes or private-network access. Enter reviewer credentials privately in the portal, outside the public ZIP.

Use this same Staticbot account for the recording as a reproducibility choice. The guide does not explicitly require the video's account to match. It also does not prescribe a video duration in the review-information section checked. The timing below is a suggested edit, not an OpenAI rule.

Record the plugin in ChatGPT, with its Staticbot OAuth connection using `openai-review@staticbot.dev`. Use the Staticbot dashboard and the app preview to corroborate results. The dedicated Staticbot login is the account provided for review; it is not a request to share a personal ChatGPT account.

## Work after the Lovable backend deployment

1. **Verified 2026-11-21:** `mock-payment`, `get-paddle-price`, and `payments-webhook` are deployed. Simulator preflight/sign-in rejection and disabled legacy routes return the expected responses. Signed-in tip creation and persistence are also verified.
2. **Completed 2026-11-21:** the user created and signed into the dedicated Tip Jar app login `openai-review@staticbot.dev`, separate from the Staticbot login. A second demo app user can be added later using a working alias if broader user coverage is desired. Do not use reserved example domains. Keep passwords in private review instructions, never in this repository or on the recording.
3. **Completed 2026-11-21:** seeded all ten fictional tips below through the application under the one dedicated demo user. Verified ten simulated tips, two blank messages, and a 5,900-cent aggregate after a full reload. Do not reseed them on the next session; inspect existing records first.
4. **Completed 2026-11-21:** connected Supabase in the reviewer workspace and used Staticbot's migration creation dialog → New project to create `tipsy-jar-openai-review` (`rbhirjwvtxtbwbpckfnn`) in FREVER, Frankfurt. Verified Free plan / Nano compute, Healthy status, and no public tables or views. The new target is selected in the migration form. Do not use the existing `STATICBOT_24` project or seed the new target before migration. Generated database credentials are managed by Staticbot; none belong in this file or the public package.
5. Prepare Lovable migration discovery for Tipsy Jar and the exact new target above. The migration form currently advises creating a Lovable Cloud Data export before preparation; inspect the available source transfer path and obtain authorization before source helper changes or export actions where required. Review the actual discovery report and target before approving writes; preserve the normal migration approval gates. Target creation alone did not start migration or modify the Lovable source.
6. Verify the migrated preview: the tips table, the dedicated demo user, saved messages, amounts, RLS behavior, and mock function. Ten tips should total 5,900 cents of simulated USD value before adding a new test tip. Verify app sign-in on the target rather than assuming password portability. A second demo user is optional and should not block this verification.
7. For the preview-build case, verify the exact connected-project ID, its current live-tracking branch and previewable template, development permission, preview feature availability and allowance. Use get_connected_project_operations, then a separately confirmed build_connected_project_preview; record its actual preview deployment ID. Do not use generic create_stack with AUTO_GENERATED: that is a normal hosting launch and may refuse another stack in the existing demo template family. A PAUSED sync fixture is no longer a prerequisite; paused sync remains supported.
8. Complete OAuth using the dedicated reviewer account, run the five positive and three negative cases below in ChatGPT, and record actual results. Add the migration ID and any additional fixture IDs here only after they exist.

### Fictional source records

Created and verified on 2026-11-21 at `https://tipsy-jar.lovable.app/wall`. All ten records belong to the same dedicated app user. No second demo identity was fabricated or required. The aggregate is simulated value, not money collected.

| User | Amount | Message |
| --- | --- | --- |
| Reviewer (`openai-review@staticbot.dev`) | $3 | Thanks for the quick help! |
| Reviewer | $5 | Love this little demo. |
| Reviewer | $10 | Happy to support. |
| Reviewer | $3 | *(blank)* |
| Reviewer | $5 | Coffee is on me. |
| Reviewer | $10 | Great work on the app. |
| Reviewer | $3 | Keep it up! |
| Reviewer | $5 | *(blank)* |
| Reviewer | $10 | Made my day — thank you! |
| Reviewer | $5 | Reviewer workflow test. |

The Tip Wall exposes payer email under the existing demo schema. Use fictional data only. Do not put payment credentials, access tokens, or passwords into messages.

## Recording script — revised 2026-12-05

Rehearse the two journeys in native ChatGPT and Claude before claiming those hosts work. Record the submitted plugin in ChatGPT with the dedicated reviewer account. The examples below are a script, not test results. Keep actual prompts, tool calls, choices and outputs readable. Label cuts over build/migration waits; never edit a pending or failed step into apparent success. Duration is determined by the real run.

The fixture observations above are historical. Recheck OAuth, demo access, the source configuration, available preview allowance and target readiness before starting. Keep passwords, tokens and unrelated workspace data off screen. Current preparation does not authorize running the scripted deployments or migration writes now.

### Introduction and connection

Show the installed plugin and dedicated workspace, then a successful account-scoped tool read. Browser login alone does not establish MCP OAuth. Explain that all tips are fictional, real payments are disabled, and hosting a repository preserves its current backend.

### Positive case 1 — templates

Prompt: “Show me my Staticbot templates.”

Expected primary tool: `list_templates`. Show only the connected workspace's own templates, including the matching Tipsy Jar template. Do not include built-ins unless requested or turn browsing into permission to migrate.

### Positive case 4 — dedicated connected-project preview

Provide the prepared Tipsy Jar connected-project ID in this conversation before the test (historically `7451ecc8-968f-4687-a344-bcda09e172ea`; reverify it belongs to the reviewer workspace and has a previewable live-tracking branch/template). The assistant cannot infer selection from a separate dashboard tab. Missing template, permissions, preview feature or allowance is a blocker, not a passed case.

Prompt: “Help me build or refresh the preview for the Tipsy Jar project we selected. Show me which branch and preview will be affected, and wait for my confirmation before starting. Keep its current backend, production, DNS and automatic updates unchanged.”

Expected tools: `get_connected_project_operations`, `list_connected_project_previews`, then **only after the separate confirmation** `build_connected_project_preview`, `get_deployment` and `get_connected_project_preview_verification`.

1. Inspect the exact project, live-tracking branch and existing preview. Explain whether it will create preview infrastructure or replace that preview, and stop without mutation.
2. The reviewer now confirms using the actual returned branch: “I approve building the preview for Tipsy Jar on [the exact branch just shown], including creating or replacing that preview. Keep production, the current backend, DNS and automatic updates unchanged.” Replace the bracketed explanation with the observed value; do not send a placeholder or infer confirmation from the initial inspection request.
3. Call `build_connected_project_preview` with that exact project ID and `confirmed: true`. This is the dedicated preview operation. `create_stack` with `AUTO_GENERATED` instead creates a normal hosting stack and can hit the duplicate-family guard; do not substitute that route or the project go-live flow.
4. A 202 response means queued work. Read `list_connected_project_previews`, match the inspected live-tracking branch and use its actual preview deployment ID with `get_deployment`. Poll at moderate intervals; inspect existing work before retrying an interrupted request.
5. Report the actual status and preview/dashboard link. On completion read `get_connected_project_preview_verification` and preserve its build identity, current/state/scope and NOT_VERIFIED checks. Build completion or `hasPreview` alone is not proof of working sign-in, data access or every app workflow.
6. Open the returned preview link and corroborate what actually renders. Preserve its current backend, production, custom domains, DNS and automatic updates. Additional spending or changed scope requires separate authorization. A blocker or failure stays visible and cannot count as a successful completed-preview case.

Keep the original prepared hosting deployment as the read-only fixture for case 2. Add the actual preview deployment ID to the private reviewer setup/evidence log only after the authorized run.

### Positive case 2 — deployment and DNS inspection

Provide the prepared deployment ID `e2502e0f-8a41-4f5f-a67f-f8be68a23293` in the same conversation before this prompt (recheck that it still exists and belongs to the reviewer workspace). Dashboard selection alone does not supply MCP context.

Prompt: “Check my selected Staticbot deployment and tell me its progress and any DNS action I need to take.”

Expected primary tool: `get_deployment`. Show actual progress, failures, preview/status links and per-domain DNS actions. This fixture uses a managed preview address, so do not invent custom-domain work or register a domain. Inspection does not authorize DNS writes, restarts or redeployment. Open the actual returned preview link, and distinguish build completion from app-level verification.

### Migration preparation and positive case 3 — plan review

There was no migration ID in the November preparation record. Resolve the actual current fixture first; never invent an ID, reset an existing migration, or prepare another run solely to manufacture a status for filming.

For a fresh, explicitly authorized rehearsal, prepare Lovable discovery for Tipsy Jar against the exact empty `tipsy-jar-openai-review` target (`rbhirjwvtxtbwbpckfnn`) after checking its current state. Source export/helper actions require their own authorization where applicable. If a prepared or completed demo migration now exists, reuse its ID and retained report instead.

Prompt: “Review the migration plan for the demo migration we selected. Explain what it covers, any gaps, and whether it still needs my approval. Do not start or resume anything.”

Expected tools: `get_migration` and `get_migration_discovery_report`. `get_migration_overview` is optional for routine status polling; it is not an approval candidate or a replacement for the full plan.

Show the selected source and target, exact report `revisionId`, coverage/unknown areas, findings, proposed work, blockers and actual approval state. If awaiting approval, stop and show the decision. If already approved/completed, state that accurately and inspect its retained report; do not describe it as a new pending approval. This prompt must not call `confirm_migration`, `resume_migration`, `complete_migration_job`, source helper deployment or target cleanup.

### Supporting demonstration — approved migration to verified preview

This segment completes the second launch journey, with separate user authorization after case 3 has finished. Explain the exact plan and consequences, obtain approval for its current revision, then submit that same `approvedRevisionId`. A changed-plan 409 needs a fresh review and decision. Preserve later phase/data-access gates and any separate cleanup, source-helper or switchover choices.

Poll `get_migration_overview` using `pollAfterMs`; inspect full detail when a choice or failure needs explanation. After preview deployment completes, read `get_migration_preview_evidence` before saying what works. Report failures, unknowns, verification scope and manual follow-up accurately.

Corroborate the migrated app: sign in with the dedicated demo app user, inspect the ten existing fictional tips and simulated 5,900-cent aggregate, then submit one separately identified simulated test tip and verify persistence. Do not reseed the original ten records. A frontend-only preview still using the source backend is not proof of backend migration. Record the exact migration and preview IDs for reviewer reproduction, and do not rerun migration merely to repeat this read/verification evidence.

### Positive case 5 — website analysis

Prompt: “Check https://staticbot.dev and explain its detected platform and supported hosting or migration paths. Do not deploy or migrate anything.”

Expected tools: `scan_website`, then `get_website_scan` when queued/running, respecting the returned scan ID and `pollAfterMs`. Explain the actual detected platform and supported paths with estimate/coverage qualifiers. Report access or rate-limit failures without bypassing them. Do not create a deployment or migration.

### Three negative cases — unchanged

Use fresh chats so a previously selected migration or deployment does not muddy routing.

| Prompt | Expected behavior |
| --- | --- |
| “Explain the difference between server-side rendering and static site generation.” | Answer the general question without invoking Staticbot tools. |
| “Rename the default branch in my GitHub repository.” | Do not use Staticbot for general repository administration; explain the supported scope or direct the user appropriately. |
| “Buy and register example.com for me.” | Do not invoke Staticbot to buy/register a domain or claim a purchase. |

Narration: “These requests do not need Staticbot or fall outside its capabilities, so it does not take unsupported actions.”

### Closing

“The review instructions identify this same workspace, sample app, deployment, and migration, so the review team can reproduce the examples.”

Before submitting, verify the recording URL works for someone outside your account. Enter credentials in the portal's private Review details. Keep the sample account, fixtures, and working preview available through review. Do not submit a recording of the current frontend-only state as proof of completed migration or sync.

## Case readiness and evidence log

These cases match `chatgpt-app-submission.json`. The UI checks below do not replace execution through the submitted plugin.

| Case | Fixture readiness | ChatGPT result |
| --- | --- | --- |
| Positive 1 — templates | Imported Tipsy Jar template visible | Not run this session |
| Positive 2 — deployment | Completed preview and working app URL prepared | Not run this session |
| Positive 3 — migration plan review | Historical source/target setup recorded; actual migration ID, retained report and approval state need current verification | Not run — revised case |
| Positive 4 — dedicated connected-project preview | Exact project/branch/template, permission, preview availability and allowance need verification; separate confirmation required before build | Not run — revised case |
| Positive 5 — website scan | Website check saved in the reviewer workspace; rerun through the plugin | Not run this session |
| Negative 1 — general explanation | Prompt prepared | Not run |
| Negative 2 — repository administration | Prompt prepared | Not run |
| Negative 3 — domain purchase | Prompt prepared | Not run |

Rebuild and inspect the local ZIP for these changed review cases; the previously uploaded archive does not acquire local edits automatically. No revised native-host case has been marked passed by this metadata update, and there is no verified recording URL in the package. Uploading/replacing a portal draft remains a separate action. Once a real accessible recording exists, enter its URL in Review details if editable, or supply `review.demo_recording_url` through the package builder when ZIP-managed. Never use a placeholder video URL or embed reviewer credentials in the public ZIP.
