"use client";
// AI 纹身设计生成 — the site's main tool, generated on the server per backend-contract.md:
// POST /api/generate starts the job (Replicate FLUX schnell, Prefer: wait), the tool
// polls GET /api/generate/status/:id, and /api/generate/file/:id/:n streams each PNG
// as a same-origin download. Verification and the provider key are the owner's
// vars; until they are added the tool answers with its honest not-connected state.
import { useEffect, useRef, useState } from "react";
import { ToolFrame, Fields, Field, PrimaryAction } from "@/components/Layout";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";

type Quota = {
  kind: string;
  remaining: number;
  daily?: { left: number };
  monthly?: { left: number };
  pack?: number;
};

const WAIT_MS = 240000;
const POLL_MS = 2500;
const STYLES = ["line", "minimal", "grey", "trad", "geo"] as const;
const PLACEMENTS = ["arm", "calf", "back", "chest", "wrist"] as const;

export default function TattooDesignTool({ id, strings, ideaPlaceholder }: { id: string; strings: UiStrings; ideaPlaceholder?: string }) {
  const t = strings.design;
  const [idea, setIdea] = useState("");
  const [gs, setGs] = useState<string>("line");
  const [gp, setGp] = useState<string>("wrist");
  const [stage, setStage] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [images, setImages] = useState<string[] | null>(null);
  const [jobId, setJobId] = useState("");
  const [errKey, setErrKey] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [quota, setQuota] = useState<Quota | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Unmetered quota read; keeps the remaining-count line honest.
  const readQuota = () => {
    fetch("/api/generate")
      .then((r) => r.json())
      .then((p: { quota?: Quota }) => {
        setQuota(p.quota || null);
      })
      .catch(() => {});
  };
  useEffect(readQuota, []);

  const failStage = (key: string) => {
    setErrKey(key);
    setStage("error");
    readQuota();
  };

  const errorText = () => {
    if (errKey === "invalid_input") return t.errorIdea;
    if (errKey === "replicate_not_connected") return t.keyMissing;
    if (errKey === "turnstile_not_connected") return t.verifyMissing;
    if (errKey === "quota_exceeded") {
      const kind = quota?.kind || "anon";
      if (kind === "anon") return t.dailyLimitHit;
      if (kind === "member_free") return t.monthlyLimitHit;
      return t.planLimitHit;
    }
    if (errKey === "network_failed" || errKey === "aborted") return t.networkFailed;
    return t.runFailed;
  };

  const quotaLine = (q: Quota) => {
    if (q.kind === "anon") return formatMessage(t.quotaAnon, { n: q.remaining });
    if (q.kind === "member_free") return formatMessage(t.quotaMember, { n: q.remaining });
    return formatMessage(t.quotaPlan, { left: q.monthly?.left ?? 0, pack: q.pack ?? 0 });
  };

  const ready = idea.trim().length >= 4;

  const start = () => {
    if (stage === "busy") return;
    if (!ready) {
      setErrKey("idea_required");
      setStage("error");
      return;
    }
    setErrKey("");
    setImages(null);
    setJobId("");
    setElapsed(0);
    setStage("busy");
    const t0 = Date.now();
    const tick = window.setInterval(() => {
      if (!alive.current) {
        window.clearInterval(tick);
        return;
      }
      setElapsed(Math.round((Date.now() - t0) / 1000));
    }, 1000);
    const finish = () => window.clearInterval(tick);
    void (async () => {
      try {
        const res = await fetch("/api/generate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ idea: idea.trim(), style: gs, placement: gp }),
        });
        const payload = (await res.json().catch(() => null)) as null | { id?: string; status?: string; error?: string };
        if (!res.ok) {
          finish();
          failStage(String(payload?.error || "run_failed"));
          return;
        }
        const gid = String(payload?.id || "");
        if (!gid) {
          finish();
          failStage("run_failed");
          return;
        }
        setJobId(gid);
        const pull = async (): Promise<{ urls?: string[]; error?: string }> => {
          const sres = await fetch(`/api/generate/status/${encodeURIComponent(gid)}`).catch(() => null);
          if (!sres) return { error: "network_failed" };
          const sp = (await sres.json().catch(() => null)) as null | { status?: string; images?: string[] | null; error?: string };
          if (sp?.status === "done" && Array.isArray(sp.images) && sp.images.length) return { urls: sp.images };
          if (sp?.status === "error") return { error: String(sp.error || "run_failed") };
          return {};
        };
        // Prefer: wait usually finishes inside the POST; one status read then has the urls.
        if (payload?.status === "done") {
          const first = await pull();
          if (first.urls) {
            setImages(first.urls);
            setStage("done");
            readQuota();
            finish();
            return;
          }
        }
        while (Date.now() - t0 < WAIT_MS) {
          await new Promise((r) => setTimeout(r, POLL_MS));
          if (!alive.current) {
            finish();
            return;
          }
          const r = await pull();
          if (r.urls) {
            setImages(r.urls);
            setStage("done");
            readQuota();
            finish();
            return;
          }
          if (r.error) {
            finish();
            failStage(r.error);
            return;
          }
        }
        finish();
        failStage("run_timeout");
      } catch {
        finish();
        failStage("network_failed");
      }
    })();
  };

  const pct = Math.min(96, Math.round((elapsed * 1000 * 100) / WAIT_MS));
  const grid =
    stage === "done" && images && images.length ? (
      <div data-tool-output="">
        <div className="ss-sketch-grid" data-sketch-grid="" data-state="done">
          {images.map((url, i) => (
            <figure className="ss-sketch" key={`${jobId}-${i}`} data-design="">
              <img src={url} alt={formatMessage(t.sketchAlt, { n: i + 1 })} width={1024} height={1024} loading="lazy" />
              <figcaption>
                <a className="ss-dl" href={`/api/generate/file/${encodeURIComponent(jobId)}/${i}`} download={`tattoo-design-${i + 1}.png`}>
                  {t.downloadOne}
                </a>
              </figcaption>
            </figure>
          ))}
        </div>
        <p className="ss-quiet">{t.doneHint}</p>
      </div>
    ) : stage === "busy" ? (
      <div className="ss-busy" data-sketch-grid="" data-state="busy" data-tool-output="">
        <p className="ss-stage">{elapsed < 8 ? t.busyStageQueue : t.busyStageDraw}</p>
        <div className="ss-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
          <div className="ss-progress-bar" style={{ width: `${pct}%` }} />
        </div>
        <p className="ss-quiet">{formatMessage(t.busyElapsed, { n: elapsed })}</p>
        {elapsed >= 210 ? <p className="ss-quiet">{t.busyTooLong}</p> : null}
      </div>
    ) : stage === "error" ? (
      <div className="ss-errorbox" data-sketch-grid="" data-state="error" data-tool-output="">
        <p className="ss-error-line">{errKey === "idea_required" ? t.startNotReady : errorText()}</p>
        {errKey === "quota_exceeded" ? (
          <p className="ss-quiet">
            <a href="/pricing/">{t.seePricing}</a>
          </p>
        ) : null}
      </div>
    ) : null;

  const input = (
    <div className="ss-tool-input">
      <Fields>
        <Field label={t.ideaLabel} htmlFor={`${id}-idea`}>
          <textarea
            id={`${id}-idea`}
            data-tool-input="idea"
            rows={3}
            maxLength={200}
            value={idea}
            placeholder={ideaPlaceholder ?? t.ideaPlaceholder}
            onChange={(e) => setIdea(e.target.value)}
          />
        </Field>
      </Fields>
      <p className="ss-quiet ss-idea-hint">{t.ideaHint}</p>
      <Fields columns={2}>
        <Field label={t.styleLabel} htmlFor={`${id}-gs`}>
          <select id={`${id}-gs`} data-tool-input="gs" value={gs} onChange={(e) => setGs(e.target.value)}>
            {STYLES.map((s) => (
              <option key={s} value={s}>
                {t.styles[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t.placementLabel} htmlFor={`${id}-gp`}>
          <select id={`${id}-gp`} data-tool-input="gp" value={gp} onChange={(e) => setGp(e.target.value)}>
            {PLACEMENTS.map((p) => (
              <option key={p} value={p}>
                {t.placements[p]}
              </option>
            ))}
          </select>
        </Field>
      </Fields>
      {quota ? <p className="ss-quota-line">{quotaLine(quota)}</p> : null}
      <PrimaryAction type="button" data-tool-primary data-jtbd-action="" aria-disabled={!ready} aria-busy={stage === "busy"} onClick={start}>
        {ready ? t.startReady : t.startNotReady}
      </PrimaryAction>
    </div>
  );

  const frameState = stage === "busy" ? "working" : stage === "done" ? "result" : stage;
  return (
    <div
      className="ss-tool-root"
      data-tool-root=""
      data-capability="tattoo-designs"
      data-operation="tool-spec"
      data-state={frameState}
      data-error={stage === "error" ? errKey || "run_failed" : undefined}
      data-task-reason={stage === "error" ? errKey || "run_failed" : undefined}
      data-tool-blocker={stage === "error" ? errKey || "run_failed" : undefined}
    >
      <ToolFrame id={id} label={t.toolLabel} input={input} result={grid} state={frameState} error={stage === "error" ? errKey || "run_failed" : undefined} />
    </div>
  );
}
