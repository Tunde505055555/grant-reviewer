import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  CONTRACT_ADDRESS,
  connectMetaMask,
  getProvider,
  getReadClient,
  getWalletClient,
  type Grant,
} from "@/lib/genlayer";
import type { Address } from "genlayer-js/types";
import { TransactionStatus } from "genlayer-js/types";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AI Grant Reviewer on GenLayer" },
      {
        name: "description",
        content:
          "Submit grant proposals and let an on-chain AI committee score and decide them on GenLayer Studio.",
      },
      { property: "og:title", content: "AI Grant Reviewer on GenLayer" },
      {
        property: "og:description",
        content:
          "Submit grant proposals and let an on-chain AI committee score and decide them on GenLayer Studio.",
      },
    ],
  }),
  component: Index,
});

function statusColor(status: string) {
  if (status === "accepted" || status === "approved")
    return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
  if (status === "rejected") return "bg-rose-500/15 text-rose-700 dark:text-rose-300";
  if (status === "needs_revision")
    return "bg-sky-500/15 text-sky-700 dark:text-sky-300";
  return "bg-amber-500/15 text-amber-700 dark:text-amber-300";
}

function Index() {
  const [address, setAddress] = useState<Address | "">("");
  const [connecting, setConnecting] = useState(false);
  const [grants, setGrants] = useState<Grant[]>([]);
  const [owner, setOwner] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [amount, setAmount] = useState("");

  useEffect(() => {
    // Restore connection silently if wallet already authorized this site.
    const provider = getProvider();
    if (provider) {
      provider
        .request({ method: "eth_accounts" })
        .then((accs) => {
          const list = accs as string[];
          if (list && list.length > 0) setAddress(list[0] as Address);
        })
        .catch(() => {});
      const handler = (...args: unknown[]) => {
        const accs = args[0] as string[];
        setAddress((accs?.[0] as Address) ?? "");
      };
      provider.on?.("accountsChanged", handler);
      return () => provider.removeListener?.("accountsChanged", handler);
    }
  }, []);

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function connect() {
    setConnecting(true);
    try {
      const addr = await connectMetaMask();
      setAddress(addr);
      toast.success("Wallet connected");
    } catch (e) {
      toast.error("Connection failed", {
        description: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setConnecting(false);
    }
  }

  const isOwner = useMemo(
    () => owner && address && owner.toLowerCase() === address.toLowerCase(),
    [owner, address],
  );

  async function refresh() {
    setLoading(true);
    try {
      const client = getReadClient();
      const [all, own] = await Promise.all([
        client.readContract({
          address: CONTRACT_ADDRESS,
          functionName: "get_all",
          args: [],
        }),
        client.readContract({
          address: CONTRACT_ADDRESS,
          functionName: "get_owner",
          args: [],
        }),
      ]);
      const list = JSON.parse(String(all)) as Grant[];
      list.sort((a, b) => Number(b.id) - Number(a.id));
      setGrants(list);
      setOwner(String(own));
    } catch (e) {
      console.error(e);
      toast.error("Failed to load grants", {
        description: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setLoading(false);
    }
  }

  async function submit() {
    if (!address) {
      toast.error("Connect your MetaMask wallet first");
      return;
    }
    if (!title.trim() || !summary.trim() || !amount.trim()) {
      toast.error("Fill in title, summary, and requested amount");
      return;
    }
    setSubmitting(true);
    try {
      const client = getWalletClient(address);
      const hash = await client.writeContract({
        address: CONTRACT_ADDRESS,
        functionName: "submit_grant",
        args: [title, summary, amount],
        value: 0n,
      });
      toast.info("Submitting…", { description: hash });
      await client.waitForTransactionReceipt({ hash, status: TransactionStatus.FINALIZED });
      toast.success("Grant submitted");
      setTitle("");
      setSummary("");
      setAmount("");
      await refresh();
      // Auto-trigger AI review so applicants don't get stuck on "pending".
      try {
        const list = (await getReadClient().readContract({
          address: CONTRACT_ADDRESS,
          functionName: "get_all",
          args: [],
        })) as string;
        const all = JSON.parse(String(list)) as Grant[];
        const mine = all
          .filter((x) => x.applicant.toLowerCase() === address.toLowerCase())
          .sort((a, b) => Number(b.id) - Number(a.id))[0];
        if (mine && mine.reviewed === "false") {
          await review(mine.id);
        }
      } catch (err) {
        console.warn("auto-review skipped", err);
      }
    } catch (e) {
      console.error(e);
      toast.error("Submission failed", {
        description: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function review(id: string) {
    if (!address) {
      toast.error("Connect your MetaMask wallet first");
      return;
    }
    setReviewingId(id);
    try {
      const client = getWalletClient(address);
      const hash = await client.writeContract({
        address: CONTRACT_ADDRESS,
        functionName: "review_grant",
        args: [id],
        value: 0n,
      });
      toast.info("AI review in progress…", { description: hash });
      await client.waitForTransactionReceipt({ hash, status: TransactionStatus.FINALIZED });
      toast.success("Review finalized");
      await refresh();
    } catch (e) {
      console.error(e);
      toast.error("Review failed", {
        description: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setReviewingId(null);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <header className="border-b border-border/60 backdrop-blur sticky top-0 z-10 bg-background/70">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg md:text-xl font-semibold tracking-tight">
              AI Grant Reviewer
            </h1>
            <p className="text-xs text-muted-foreground">
              GenLayer Studio · on-chain LLM committee
            </p>
          </div>
          <div className="text-right text-[11px] text-muted-foreground font-mono">
            {address ? (
              <>
                <div title={address}>
                  you: {`${address.slice(0, 6)}…${address.slice(-4)}`}
                </div>
                {isOwner ? (
                  <Badge className="mt-1" variant="secondary">owner</Badge>
                ) : null}
              </>
            ) : (
              <Button size="sm" onClick={connect} disabled={connecting}>
                {connecting ? "Connecting…" : "Connect MetaMask"}
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 grid gap-6 md:grid-cols-5">
        <section className="md:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Submit a grant</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="title">Title</Label>
                <Input
                  id="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Open-source flood early-warning network"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="summary">Summary</Label>
                <Textarea
                  id="summary"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  rows={6}
                  placeholder="Goals, plan, impact, why it matters…"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="amount">Requested amount</Label>
                <Input
                  id="amount"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="e.g. 25000 GEN"
                />
              </div>
              <Button
                onClick={submit}
                disabled={submitting}
                className="w-full"
              >
                {submitting ? "Submitting…" : "Submit grant"}
              </Button>
              <p className="text-[11px] text-muted-foreground">
                Submissions are signed by your connected MetaMask wallet and stored on-chain
                at <span className="font-mono">{CONTRACT_ADDRESS.slice(0, 10)}…</span>
              </p>
            </CardContent>
          </Card>
        </section>

        <section className="md:col-span-3 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-muted-foreground">
              {grants.length} grant{grants.length === 1 ? "" : "s"}
            </h2>
            <Button
              variant="outline"
              size="sm"
              onClick={refresh}
              disabled={loading}
            >
              {loading ? "Refreshing…" : "Refresh"}
            </Button>
          </div>
          {grants.length === 0 && !loading ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No grants yet. Submit one to kick off AI review.
              </CardContent>
            </Card>
          ) : null}
          {grants.map((g) => (
            <Card key={g.id}>
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-3">
                  <CardTitle className="text-base leading-snug">
                    #{g.id} · {g.title}
                  </CardTitle>
                  <Badge className={statusColor(g.status)} variant="secondary">
                    {g.status}
                  </Badge>
                </div>
                <p className="text-[11px] font-mono text-muted-foreground">
                  {g.applicant.slice(0, 10)}…{g.applicant.slice(-6)} ·{" "}
                  {g.requested_amount} GEN
                </p>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm whitespace-pre-wrap">{g.summary}</p>
                {g.reviewed === "true" ? (
                  <div className="rounded-md border border-border/60 bg-muted/40 p-3 text-sm space-y-1">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>AI verdict:</span>
                      <span className="font-medium text-foreground">
                        {(g.ai_verdict || "").replace("_", " ")}
                      </span>
                      <span>·</span>
                      <span>score {g.score}/100</span>
                    </div>
                    <div className="grid grid-cols-5 gap-2 pt-1">
                      {[
                        { k: "clarity", l: "Clarity" },
                        { k: "feasibility", l: "Feasibility" },
                        { k: "impact", l: "Impact" },
                        { k: "relevance", l: "Relevance" },
                        { k: "budget", l: "Budget" },
                      ].map(({ k, l }) => (
                        <div
                          key={k}
                          className="rounded border border-border/60 bg-background/60 p-1.5 text-center"
                        >
                          <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                            {l}
                          </div>
                          <div className="text-sm font-semibold tabular-nums">
                            {(g as unknown as Record<string, string>)[k] ?? "–"}
                            <span className="text-[10px] text-muted-foreground">/10</span>
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="text-sm">{g.ai_rationale}</p>
                  </div>
                ) : isOwner ? (
                  <Button
                    onClick={() => review(g.id)}
                    disabled={reviewingId === g.id}
                    size="sm"
                  >
                    {reviewingId === g.id ? "Reviewing…" : "Run AI review"}
                  </Button>
                ) : address ? (
                  <Button
                    onClick={() => review(g.id)}
                    disabled={reviewingId === g.id}
                    size="sm"
                  >
                    {reviewingId === g.id ? "Reviewing…" : "Run AI review"}
                  </Button>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Connect your wallet to trigger AI review.
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </section>
      </main>

      <footer className="max-w-5xl mx-auto px-4 py-8 text-[11px] text-muted-foreground text-center">
        Contract {CONTRACT_ADDRESS} · chain 61999 · studio.genlayer.com
      </footer>
    </div>
  );
}
