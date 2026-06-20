# AI Grant Reviewer

## What it is
A decentralized grant application platform. Users submit grant proposals (title, summary, requested amount) to an on-chain smart contract on GenLayer Studio. An AI committee — powered by GenLayer's equivalence-principle LLM consensus — scores each proposal across 5 criteria (clarity, feasibility, impact, relevance, budget) out of 10, computes an overall score out of 100, and renders a verdict: **accepted**, **rejected**, or **needs_revision**.

## How to use it
1. Install [MetaMask](https://metamask.io) and connect to the **GenLayer Studio** network (chain 61999).
2. Open the app, click **Connect MetaMask**, and submit a grant with title, summary, and requested amount.
3. Any connected wallet can click **Run AI review** to trigger the on-chain AI evaluation.
4. After review, the card shows the 5 criterion scores, overall score, verdict, and rationale.

## How it was built
- **Frontend:** React 19 + TanStack Start (Vite, SSR) + Tailwind CSS + shadcn/ui components.
- **Blockchain layer:** GenLayer Studio (chain 61999) via `genlayer-js` SDK. MetaMask for signing transactions.
- **Smart contract:** Python contract (`ai_grant_reviewer.py`) deployed on GenLayer. It stores grants in JSON on-chain and calls `gl.eq_principle.prompt_comparative()` to run deterministic LLM consensus across validators.
- **Scoring logic:** AI scores 5 criteria 0–10 (sum × 2 = 0–100). Decision thresholds: ≥70 and no criterion < 4 → accepted; <40 or 2+ criteria ≤ 2 → rejected; otherwise → needs revision.

## Key files
- `contracts/ai_grant_reviewer.py` — on-chain Python smart contract
- `src/routes/index.tsx` — main UI (submit grants, trigger reviews, display scores)
- `src/lib/genlayer.ts` — GenLayer client, MetaMask connection, chain config
- `src/styles.css` — Tailwind v4 theme tokens
