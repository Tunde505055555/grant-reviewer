# v0.2.16
# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }
from genlayer import *

import json


# ---------------------------------------------------------------------------
# Contract
# ---------------------------------------------------------------------------


class AIGrantReviewer(gl.Contract):
    """A single contract that hosts many grant applications.
    Anyone can submit a grant. The contract owner triggers AI-oracle review,
    which uses GenLayer's equivalence-principle LLM call to score and decide
    each application deterministically across validators."""

    owner: str
    next_id: str
    grants_json: str

    def __init__(self, owner: str) -> None:
        self.owner = owner
        self.next_id = "0"
        self.grants_json = "[]"

    # -----------------------------------------------------------------------
    # Applicant actions
    # -----------------------------------------------------------------------

    @gl.public.write
    def submit_grant(
        self,
        title: str,
        summary: str,
        requested_amount: str,
    ) -> str:
        gid = int(self.next_id)
        grants = json.loads(self.grants_json)
        grants.append(
            {
                "id": str(gid),
                "applicant": str(gl.message.sender_address),
                "title": title,
                "summary": summary,
                "requested_amount": requested_amount,
                "status": "pending",
                "score": "0",
                "ai_verdict": "",
                "ai_rationale": "",
                "reviewed": "false",
                "clarity": "0",
                "feasibility": "0",
                "impact": "0",
                "relevance": "0",
                "budget": "0",
            }
        )
        self.grants_json = json.dumps(grants, sort_keys=True)
        self.next_id = str(gid + 1)
        return str(gid)

    # -----------------------------------------------------------------------
    # AI review (equivalence-principle LLM call)
    # -----------------------------------------------------------------------

    @gl.public.write
    def review_grant(self, grant_id: str) -> None:
        gid = int(grant_id)
        grants = json.loads(self.grants_json)
        grant = grants[gid]
        assert grant["reviewed"] == "false", "already reviewed"

        prompt = f"""You are an impartial grant-review committee.

Evaluate the following grant on five criteria, each scored 0-10:
  - clarity:     are the goals specific and well-defined?
  - feasibility: is the plan realistic and achievable?
  - impact:      how meaningful is the expected outcome?
  - relevance:   how important is the problem being addressed?
  - budget:      is the requested amount (in GEN) realistic and justified?

Reply ONLY with a single JSON object matching this exact schema:
{{
  "clarity": <integer 0-10>,
  "feasibility": <integer 0-10>,
  "impact": <integer 0-10>,
  "relevance": <integer 0-10>,
  "budget": <integer 0-10>,
  "verdict": "accepted" | "rejected" | "needs_revision",
  "rationale": "<one short paragraph explaining the decision>"
}}

Title: {grant["title"]}
Summary: {grant["summary"]}
Requested amount: {grant["requested_amount"]} GEN

Decision rules (overall score = sum of the five criteria * 2, range 0-100):
  - overall >= 70 and no single criterion below 4 => "accepted"
  - overall < 40 or two or more criteria <= 2     => "rejected"
  - otherwise                                     => "needs_revision"
Return JSON only, no markdown, no commentary."""

        def review() -> str:
            res = gl.nondet.exec_prompt(prompt)
            res = res.strip()
            if res.startswith("```"):
                res = res.strip("`")
                if res.startswith("json"):
                    res = res[4:]
            return res.strip()

        raw = gl.eq_principle.prompt_comparative(
            review,
            "The two outputs must contain the same verdict and each criterion score within 2 points of each other.",
        )

        parsed = json.loads(raw)

        def clamp10(v):
            n = int(v)
            if n < 0:
                return 0
            if n > 10:
                return 10
            return n

        clarity_val = clamp10(parsed.get("clarity", 0))
        feasibility_val = clamp10(parsed.get("feasibility", 0))
        impact_val = clamp10(parsed.get("impact", 0))
        relevance_val = clamp10(parsed.get("relevance", 0))
        budget_val = clamp10(parsed.get("budget", 0))
        criteria = [clarity_val, feasibility_val, impact_val, relevance_val, budget_val]
        score_val = sum(criteria) * 2  # 0-100

        verdict_val = str(parsed.get("verdict", "rejected")).lower().replace(" ", "_")
        rationale_val = str(parsed.get("rationale", ""))

        low_count = sum(1 for c in criteria if c <= 2)
        any_below_4 = any(c < 4 for c in criteria)
        min_ok = score_val >= 70

        if score_val < 40 or low_count >= 2:
            status_val = "rejected"
        elif min_ok and not any_below_4 and verdict_val == "accepted":
            status_val = "accepted"
        else:
            status_val = "needs_revision"

        grant["score"] = str(score_val)
        grant["ai_verdict"] = verdict_val
        grant["ai_rationale"] = rationale_val
        grant["reviewed"] = "true"
        grant["status"] = status_val
        grant["clarity"] = str(clarity_val)
        grant["feasibility"] = str(feasibility_val)
        grant["impact"] = str(impact_val)
        grant["relevance"] = str(relevance_val)
        grant["budget"] = str(budget_val)
        grants[gid] = grant
        self.grants_json = json.dumps(grants, sort_keys=True)

    # -----------------------------------------------------------------------
    # Views
    # -----------------------------------------------------------------------

    @gl.public.view
    def get_grant(self, grant_id: str) -> str:
        grants = json.loads(self.grants_json)
        return json.dumps(grants[int(grant_id)], sort_keys=True)

    @gl.public.view
    def get_count(self) -> str:
        return self.next_id

    @gl.public.view
    def get_all(self) -> str:
        return self.grants_json

    @gl.public.view
    def get_owner(self) -> str:
        return self.owner