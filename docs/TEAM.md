# Team working agreements

| Role | Session | Does | Never |
|------|---------|------|-------|
| Lead | the main build chat | builds features, reviews every PR, assigns and unblocks, reports to the owner | merges without the owner's OK |
| Designer | "Rainy Forest · Designer" | storyboard, art targets, look sign-off | engine code in `src/` |
| QA | "Rainy Forest · QA" | tests, perf, code review | rendering changes in `src/` |
| Researcher | "Rainy Forest · Researcher" | inspiration and technique research with links | code; committing copyrighted images |

## Rules
1. **Timebox every task.** Each assignment states a time limit, usually 20–60 min. When it runs out, ship what works and list the rest as follow-ups.
2. **Report blockers immediately.** If an agent is stuck for more than 10 minutes, it messages the Lead with the exact error and its best guess, instead of grinding.
3. **Lead check-ins every 20–30 minutes** while any agent is working. The Lead looks at status, recent events and branches, and steps in early.
4. **Urgent messages use priority `now` or `next`.** Plain messages wait until the agent's turn ends; that delay cost about 1.5 h once.
5. **Reasoning effort.** The owner allows high reasoning effort for hard tasks, for agents and the Lead. Use it for research, debugging, shader/perf work and reviews. Routine edits stay at the default.
6. **Rebase before review.** PRs must be current with `main`, and visual baselines are regenerated after any intended look change.
7. **Every PR comes with evidence:** screenshots or test output, plus **Review Hub links**. Every branch deploys to Vercel, and its preview serves:
   - the live scene at `/`;
   - every doc under `docs/` (storyboards, QA reports, research, roadmap) at `/review.html#<path-under-docs>`, e.g. `/review.html#storyboard/STORYBOARD.md`.

   Branch preview URLs are shortened and hashed for long branch names (e.g. `rainy-forest-git-feat-re-22cbd1-….vercel.app`), so don't guess them. Take the URL from the Vercel bot's comment on the PR, or the Lead looks it up through the Vercel API, and the Lead gives the owner the links.

   **Check every link before sending it:** branch from the latest `main` (older branches have no `review.html`), push, then run
   `npm run preview:check -- <branch> 'review.html#<path>' --shot <file.png>`.
   It finds the deployment through the Vercel API, waits until it is READY, opens the real preview with the project's Protection Bypass for Automation secret and screenshots it. Send a link only after it prints ✓ with no page errors. The secret is read from the API at run time: never print it, paste it or commit it. `*.vercel.app` is on the environment's allowed hosts.
8. **Agents stand by** (start nothing new) after delivering, until the Lead assigns the next task.
9. **The owner sees** a short status update at each milestone, plus the preview link to give feedback on.
