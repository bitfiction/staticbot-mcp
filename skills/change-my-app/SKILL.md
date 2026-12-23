---
name: change-my-app
description: Change an application that already runs on Staticbot by editing its repository, and follow each commit to the preview and the live site. Use when the user wants to add, fix or restyle something in their own Staticbot app, asks whether a pushed change is live, or asks why a change is not showing.
---

# Change My App

The user describes a change in their own words. You make it in the repository as a commit, and Staticbot builds the preview. The user looks at the preview and decides whether it goes live. They may never have used Git: talk about the change, the preview and the live site, and mention branches or commits only when they matter to a decision.

This needs access to the app's repository, through your own file and Git tools or a connected repository tool. Without it, say so and stop. `get_change_status` can still answer where an earlier change is.

## Before the first change

1. Find the project with `list_connected_projects`. If more than one could be meant, ask. Say the project's name before you change anything, and again if the user switches to another app.
2. Read `get_connected_project`. `branches.pushGuidance` says where changes go. Follow it even when another branch looks newer.
3. Check that the repository you have open is the project's `gitRepoUrl`.
4. Look for instructions in the repository, such as an agents file or a readme, and follow the app's existing style.

Where to commit:

- When `branches.mode` is `DIRECT`, cut a new branch from the source branch for anything the user should see first, and commit to the source branch only for a small change they asked to release directly.
- When `branches.mode` is `REPLAY`, the app was migrated and its AI builder may still push to the source branch. It depends on the change:
  - Only the website's own files: cut a branch from the live branch and merge it back into the live branch. Its preview shows the migrated app. Tell the user that the change will not appear in the AI builder, and that later edits there can conflict with it.
  - Database, access rules or server functions: commit to the source branch, because those files are never deployed from the live branch. The change is applied to the live backend by a sync, without a preview first.
  - If the user keeps building in the AI builder, prefer the source branch for website changes too.
- A preview of a branch cut from the source of a migrated app shows the app before the migration, still on the builder's backend. Never offer it as a preview of the user's app.
- Never merge the live branch into the source branch, or open a pull request that does. It would put the migration's changes into the builder's code.

## Make the change

- Keep each commit to one change, with a message the user would recognize.
- Run the app's own checks first when it has them.
- A preview uses the same database as the live app unless Staticbot says otherwise. Saving, deleting or sending something in a preview does it for real. Say so before asking the user to try a form.
- Treat database migrations, access rules, server functions and deletions as separate changes. Explain what they do to existing data and get explicit approval before pushing, because on the source branch a sync can apply them to the live backend before anyone has seen a preview.
- Never write a password, key or token into the code or the conversation. If the change needs a new secret, name it and send the user to the project's page to enter it.
- Ask before pushing, unless the user already asked you to push.

## Follow the commit

After every push, call `get_change_status` with the full commit SHA and the branch. It waits and says where the commit is.

- While `change.inProgress` is true, call it again. Do not push again to hurry it: a new commit starts the wait over.
- `PREVIEW_READY`: give the user `previewUrl` and say what to look at. It means the build worked, not that the change is right. If `builtCommitSha` is a newer commit, say that the preview also holds later changes.
- Before `PREVIEW_READY` the preview still shows an older version. Do not send the user there to see the change.
- `FAILED`: read `change.error`, fix the cause, push once and follow the new commit. After two failed attempts at the same error, stop and explain it.
- `NEEDS_REVIEW`: read the sync with `get_sync_run`, explain what waits, and let the user decide.
- `NOT_BUILDING`: nothing will build this by itself. Offer the build in `change.nextStep`, including any other preview it removes.
- `NOT_PICKED_UP`: `change.detail` names the cause. Fix that rather than pushing again.
- `AWAITING_SIGN_OFF`: ask whether to release. Only after a clear yes, read `get_release_pipeline` and call `approve_release` for that exact commit.
- `LIVE`: tell the user, with `liveUrl`.

Always pass on `change.warning`, and anything in `change.syncSummary` about backend changes that were held.

## Undo

To undo a change, revert its commit and follow the revert like any other change. `list_rollback_versions` and `rollback_website` put an earlier version of the website back faster, after the user confirms the version. Neither brings back data that was changed or deleted.

## Finish

Say what changed, whether it is in the preview or live, and what is still waiting for the user. Do not call a change live before `get_change_status` does.
