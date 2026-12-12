"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { useSettings } from "@/components/settings/settings-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CorporateCreedPanel } from "@/components/creed/corporate-creed-panel";
import { ReviewStepLayout } from "@/components/review/review-two-pane";
import { googleAiModeSearchUrl } from "@/lib/review/google-ai-mode";
import {
  REVIEW_STEPS,
  canEnterLeaderStep,
  canGenerateLeaderNote,
  createEmptyDraft,
  formatReviewPost,
  formatThanks,
  loadReviewDraft,
  resolveAssembledPost,
  saveReviewDraft,
  selectedLinkCount,
  withRepairedKagiQuotes,
  type ReviewDraft,
  type ReviewStep,
} from "@/lib/review/draft";
import {
  checkFinalReviewPost,
  repairDuplicatedGuidelinePhrase,
  textMayMissOpeningKagi,
  type FinalCheckResult,
} from "@/lib/review/final-check";
import { isUsablePagePaste } from "@/lib/review/providers/research-brief";
import { consumePendingShare, researchUrlFromPending } from "@/lib/review/share-target";
import {
  historyNotesForDraft,
  getSameThemeLeaderQuote,
  applySameThemeFixedSentence,
  saveReviewHistory,
} from "@/lib/review/history";
import {
  copyOrShare,
  copyOrShareHint,
  readClipboardText,
} from "@/lib/clipboard";
import { matchValueItemFromSourcePost } from "@/lib/review/match-theme";
import {
  checkDraftThemeConsistency,
  themeConsistencyToFinalIssues,
} from "@/lib/review/theme-consistency";
import { extractSummaryBody, leaderFlavorMeta } from "@/lib/review/prompts";
import {
  REVIEW_TEAM_NONE_VALUE,
  REVIEW_TEAMS,
  reviewTeamLabel,
} from "@/lib/review/teams";
import { assignmentForReviewDate } from "@/lib/review/rotation-lookup";

function providerLabel(
  provider?: string,
  model?: string,
  fallback?: string,
  variant?: string,
): string {
  if (provider === "gemini") {
    const flavor =
      variant === "light" ? "あっさり" : variant === "rich" ? "こってり" : "";
    const base = flavor ? `Gemini・${flavor}` : "Gemini";
    return `${base}${model ? ` (${model})` : ""}`;
  }
  return `スタブ退避${fallback ? ` · ${fallback}` : ""}`;
}

function summaryVariantMeta(variant?: string): {
  title: string;
  blurb: string;
} {
  if (variant === "light") {
    return {
      title: "あっさり版",
      blurb: "核を一点寄り・短め",
    };
  }
  if (variant === "rich") {
    return {
      title: "こってり版",
      blurb: "場面が追える・厚め",
    };
  }
  return { title: "要約案", blurb: "" };
}

export function ReviewWorkbench() {
  const { settings, ready } = useSettings();
  const [draft, setDraft] = useState<ReviewDraft | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [finalCheck, setFinalCheck] = useState<FinalCheckResult | null>(null);
  const [closingCandidates, setClosingCandidates] = useState<string[]>([]);
  const [summaryCandidates, setSummaryCandidates] = useState<
    {
      provider: string;
      summary: string;
      model?: string;
      variant?: string;
      fallbackReason?: string;
    }[]
  >([]);
  const [summaryRevise, setSummaryRevise] = useState("");
  const [showSummaryCompare, setShowSummaryCompare] = useState(true);
  const [leaderCandidates, setLeaderCandidates] = useState<
    {
      variant: string;
      leaderNote: string;
      provider: string;
      model?: string;
      fallbackReason?: string;
    }[]
  >([]);
  const [showLeaderCompare, setShowLeaderCompare] = useState(true);
  const [sameThemeQuoteNotice, setSameThemeQuoteNotice] = useState<{
    tone: "ok" | "warn" | "muted";
    text: string;
  } | null>(null);
  const draftInitRef = useRef(false);

  useEffect(() => {
    if (!ready || draftInitRef.current) return;
    draftInitRef.current = true;
    const saved = loadReviewDraft();
    const fallbackTheme = settings.valueItems[0]?.id ?? "";
    const base = saved
      ? {
          ...createEmptyDraft(fallbackTheme),
          ...saved,
          themeId: saved.themeId || fallbackTheme,
          presenterName: saved.presenterName ?? "",
          teamId: saved.teamId ?? "",
        }
      : createEmptyDraft(fallbackTheme);
    const assignment = assignmentForReviewDate(
      settings.rotation.historyCycles,
      base.reviewDate,
      settings.members,
      settings.valueItems,
    );
    if (assignment) {
      if (!base.presenterName.trim() && assignment.presenterName) {
        base.presenterName = assignment.presenterName;
      }
      if (!saved && assignment.themeId) {
        base.themeId = assignment.themeId;
      }
    }
    setDraft(base);
  }, [ready, settings]);

  useEffect(() => {
    if (!draft) return;
    const pending = consumePendingShare();
    if (!pending) return;

    if (pending.intent === "post") {
      const body = pending.text.trim() || pending.title.trim();
      const hit = matchValueItemFromSourcePost(body, settings.valueItems);
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              step: 1,
              sourcePost: body,
              ...(hit ? { themeId: hit.id } : {}),
            }
          : prev,
      );
      setHint(
        hit
          ? `共有から投稿を受け取り、行動指針をセットした: ${hit.label}`
          : "共有からメンバー投稿を受け取った",
      );
      return;
    }

    const url = researchUrlFromPending(pending);
    if (!url) {
      setHint("共有にURLも検索ワードもなかった。Googleからもう一度共有して");
      return;
    }
    const sharp =
      (pending.title.trim() || pending.text.trim() || "共有リンク").slice(0, 40);
    const id = `share-${Date.now()}`;
    setDraft((prev) => {
      if (!prev) return prev;
      const keywords = prev.keywords.trim() || sharp;
      return {
        ...prev,
        step: 3,
        researchPhase: "collect",
        keywords,
        // 共有は常に参照1本に差し替え（二重防止）
        linkCandidates: [
          {
            id,
            title: keywords,
            url,
            selected: true,
          },
        ],
        researchBrief: "",
        researchPagePaste: "",
        researchNeedsPagePaste: false,
        researchFocus: "",
      };
    });
    setHint("検索共有を調べるの参照へ入れた");
  }, [draft, settings.valueItems]);

  useEffect(() => {
    if (!draft) return;
    saveReviewDraft(draft);
  }, [draft]);

  const themeLabel = useMemo(() => {
    if (!draft) return "";
    return (
      settings.valueItems.find((v) => v.id === draft.themeId)?.label ??
      draft.themeId
    );
  }, [draft, settings.valueItems]);

  const finalText = useMemo(
    () => (draft ? resolveAssembledPost(draft) : ""),
    [draft],
  );

  useEffect(() => {
    if (!draft || draft.step !== 5) {
      setFinalCheck(null);
      return;
    }
    const cleanedSummary = repairDuplicatedGuidelinePhrase(draft.summary);
    if (cleanedSummary !== draft.summary) {
      setDraft((prev) =>
        prev ? { ...prev, summary: cleanedSummary } : prev,
      );
      setHint("要約の定型二重を自動で直した。通読して確認して");
      return;
    }
    setFinalCheck(checkFinalReviewPost(finalText));
  }, [draft, finalText]);

  const activeMembers = useMemo(
    () => settings.members.filter((m) => m.active),
    [settings.members],
  );

  if (!ready || !draft) {
    return <p className="text-sm text-muted-foreground">読み込み中…</p>;
  }

  const stepMeta = REVIEW_STEPS.find((s) => s.step === draft.step)!;
  const currentDraft = draft;

  function patch(p: Partial<ReviewDraft>) {
    setDraft((prev) => (prev ? { ...prev, ...p } : prev));
    setHint(null);
  }

  function applyReviewDate(ymd: string) {
    const assignment = assignmentForReviewDate(
      settings.rotation.historyCycles,
      ymd,
      settings.members,
      settings.valueItems,
    );
    if (!assignment) {
      patch({ reviewDate: ymd });
      setHint("この日のローテが見つからない。担当と指針を選んで");
      return;
    }
    patch({
      reviewDate: ymd,
      presenterName: assignment.presenterName || currentDraft.presenterName,
      themeId: assignment.themeId || currentDraft.themeId,
    });
    setHint(
      `ローテからセットした: ${assignment.presenterName} · ${assignment.themeLabel}`,
    );
  }

  function go(step: ReviewStep) {
    if (step === 5 && draft) {
      const repaired = withRepairedKagiQuotes(draft);
      const assembled = formatReviewPost(repaired);
      patch({
        step: 5,
        leaderNote: repaired.leaderNote,
        closing: repaired.closing,
        assembledPost: assembled,
      });
      return;
    }
    patch({ step });
  }

  function patchThemeId(nextId: string) {
    setDraft((prev) => {
      if (!prev || prev.themeId === nextId) return prev;
      setSummaryCandidates([]);
      setLeaderCandidates([]);
      setSameThemeQuoteNotice(null);
      return {
        ...prev,
        themeId: nextId,
        summary: "",
        leaderNote: "",
        closing: "",
      };
    });
    if (draft?.themeId !== nextId) {
      setHint("行動指針を変えたので要約・所感をクリアした。要約から出し直して");
    }
  }

  /** 投稿本文から行動指針を推定してセット（Selectで直せる） */
  function applyThemeFromSourcePost(sourcePost: string) {
    const hit = matchValueItemFromSourcePost(
      sourcePost,
      settings.valueItems,
    );
    if (!hit) {
      patch({ sourcePost });
      return;
    }
    const changed = hit.id !== draft!.themeId;
    if (changed && draft!.summary.trim()) {
      setSummaryCandidates([]);
      setLeaderCandidates([]);
      setSameThemeQuoteNotice(null);
      patch({
        sourcePost,
        themeId: hit.id,
        summary: "",
        leaderNote: "",
        closing: "",
      });
      setHint(
        `投稿から行動指針をセット: ${hit.label}。テーマが変わったので要約をクリアした`,
      );
      return;
    }
    patch({ sourcePost, themeId: hit.id });
    if (changed) {
      setHint(`投稿から行動指針をセットした: ${hit.label}（直せる）`);
    }
  }

  function draftThemeIssues(d: ReviewDraft) {
    return checkDraftThemeConsistency({
      themeId: d.themeId,
      themeLabel:
        settings.valueItems.find((v) => v.id === d.themeId)?.label ?? d.themeId,
      sourcePost: d.sourcePost,
      valueItems: settings.valueItems,
    });
  }

  function mergeFinalCheck(text: string): FinalCheckResult {
    const base = checkFinalReviewPost(text);
    if (!draft) return base;
    const extra = themeConsistencyToFinalIssues(draftThemeIssues(draft));
    const issues = [...base.issues, ...extra];
    const ok =
      base.ok && !extra.some((issue) => issue.severity === "error");
    return { ok, issues };
  }

  function runDraftGenerate() {
    void (async () => {
      const themeIssues = draftThemeIssues(draft!);
      const postMismatch = themeIssues.find((i) => i.id === "post-theme-mismatch");
      setGenerating(true);
      setHint(
        postMismatch
          ? `${postMismatch.message} — このまま要約を出す`
          : "要約を生成中…",
      );
      try {
        const res = await fetch("/api/review/draft", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "summary",
            sourcePost: draft!.sourcePost,
            themeLabel,
            themeId: draft!.themeId,
            lens: draft!.lens,
            presenterName: draft!.presenterName,
            historyNotes: historyNotesForDraft({
              themeId: draft!.themeId,
              presenterName: draft!.presenterName,
            }),
          }),
        });
        const data = (await res.json()) as {
          opener?: string;
          summary?: string;
          provider?: string;
          model?: string;
          fallbackReason?: string;
          error?: string;
          providerFailures?: { provider: string; reason: string }[];
          candidates?: {
            provider: string;
            summary: string;
            model?: string;
            variant?: string;
            fallbackReason?: string;
          }[];
        };
        if (!res.ok) {
          setHint(data.error ?? "生成に失敗した");
          return;
        }
        const candidates = data.candidates ?? [];
        setSummaryCandidates(candidates);
        setShowSummaryCompare(true);
        const opener = data.opener ?? formatThanks(draft!.presenterName);
        const failHint =
          data.providerFailures
            ?.map((f) => `${f.provider}: ${f.reason}`)
            .join(" / ") ?? "";
        if (candidates.length > 1) {
          patch({
            opener,
            summary: "",
            step: 2,
          });
          setHint("要約が2案出た。あっさり／こってりから使うほうを選ぶ");
          return;
        }
        const only = candidates[0];
        const provider =
          only?.provider === "gemini" || only?.provider === "stub"
            ? only.provider
            : "stub";
        patch({
          opener,
          summary: only?.summary ?? data.summary ?? "",
          step: 2,
        });
        setHint(
          failHint
            ? `お礼＋要約を出した（${providerLabel(provider, only?.model, data.fallbackReason, only?.variant)}）。片方は出なかった（${failHint}）`
            : `お礼＋要約を出した（${providerLabel(provider, only?.model, data.fallbackReason, only?.variant)}）。必要なら直して`,
        );
      } catch {
        setHint("生成リクエストに失敗した。ネットワークを確認して");
      } finally {
        setGenerating(false);
      }
    })();
  }

  function adoptSummaryCandidate(candidate: {
    provider: string;
    summary: string;
    model?: string;
    variant?: string;
  }) {
    patch({
      summary: candidate.summary,
    });
    setShowSummaryCompare(false);
    setHint(`${summaryVariantMeta(candidate.variant).title}を採用した`);
  }

  function runSummaryRevise(instruction: string) {
    const text = instruction.trim();
    if (!text) {
      setHint("直し方を書いてから押して");
      return;
    }
    if (!draft!.summary.trim()) {
      setHint("先に要約案を選ぶか、下書きを出して");
      return;
    }
    void (async () => {
      setGenerating(true);
      setHint("要約を直してる…");
      try {
        const res = await fetch("/api/review/draft", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "summary-revise",
            sourcePost: draft!.sourcePost,
            themeLabel,
            themeId: draft!.themeId,
            lens: draft!.lens,
            presenterName: draft!.presenterName,
            currentSummary: draft!.summary,
            instruction: text,
            historyNotes: historyNotesForDraft({
              themeId: draft!.themeId,
              presenterName: draft!.presenterName,
            }),
          }),
        });
        const data = (await res.json()) as {
          summary?: string;
          provider?: string;
          model?: string;
          fallbackReason?: string;
          error?: string;
        };
        if (!res.ok) {
          setHint(data.error ?? "直しに失敗した");
          return;
        }
        patch({ summary: data.summary ?? "" });
        setHint(
          `要約を直した（${providerLabel(data.provider, data.model, data.fallbackReason)}）`,
        );
      } catch {
        setHint("直しリクエストに失敗した");
      } finally {
        setGenerating(false);
      }
    })();
  }

  function runKeywordSuggestions() {
    void (async () => {
      setGenerating(true);
      setHint("検索ワード候補を作成中…");
      try {
        const res = await fetch("/api/review/draft", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "keyword-suggestions",
            themeLabel,
            sourcePost: draft!.sourcePost,
            summary: draft!.summary,
            lens: draft!.lens,
          }),
        });
        const data = (await res.json()) as {
          suggestions?: string[];
          provider?: string;
          model?: string;
          fallbackReason?: string;
          error?: string;
        };
        if (!res.ok) {
          setHint(data.error ?? "検索ワード候補の作成に失敗した");
          return;
        }
        patch({
          keywordSuggestions: data.suggestions ?? [],
          keywords: "",
          linkCandidates: [],
          researchFocus: "",
          researchPagePaste: "",
          researchNeedsPagePaste: false,
          researchPhase: "collect",
          researchBrief: "",
        });
        const via = providerLabel(
          data.provider,
          data.model,
          data.fallbackReason,
        );
        setHint(
          `検索ワード候補を3つ出した（${via}）。選ぶか、下に希望ワードを入れて`,
        );
      } catch {
        setHint("検索ワード候補リクエストに失敗した");
      } finally {
        setGenerating(false);
      }
    })();
  }

  function openGoogleAiMode() {
    const q = draft!.keywords.trim();
    if (!q) {
      setHint("先に検索ワードを選ぶか入力して");
      return;
    }
    window.open(googleAiModeSearchUrl(q), "_blank", "noopener,noreferrer");
    setHint(
      "Googleを開いた。OKな結果を共有→「企業理念リレー」で参照を1本入れる",
    );
  }

  function removeLink(id: string) {
    const next = draft!.linkCandidates.filter((l) => l.id !== id);
    patch({
      linkCandidates: next,
      researchBrief: "",
      researchPagePaste: next.length === 0 ? "" : draft!.researchPagePaste,
      researchNeedsPagePaste:
        next.length === 0 ? false : draft!.researchNeedsPagePaste,
      researchFocus: next.length === 0 ? "" : draft!.researchFocus,
    });
    setHint("参照を外した");
  }

  async function runResearchBrief(overrides?: {
    pagePaste?: string;
  }): Promise<boolean> {
    const selectedLinks = draft!.linkCandidates.map((l) => ({
      title: l.title,
      url: l.url,
    }));
    if (selectedLinks.length === 0) {
      setHint("参照URLが無い。Googleから共有してから所感へ");
      return false;
    }
    const pagePaste = overrides?.pagePaste ?? draft!.researchPagePaste;
    setGenerating(true);
    setHint(
      isUsablePagePaste(pagePaste)
        ? "貼った本文から要点メモを作っている…"
        : "参照から要点メモを作っている…",
    );
    try {
      const res = await fetch("/api/review/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "research-brief",
          keywords: draft!.keywords,
          researchFocus: draft!.researchFocus,
          themeLabel,
          sourcePost: draft!.sourcePost,
          summary: draft!.summary,
          selectedLinks,
          pagePaste,
        }),
      });
      const data = (await res.json()) as {
        researchBrief?: string;
        provider?: string;
        model?: string;
        fallbackReason?: string;
        needsPagePaste?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setHint(data.error ?? "要点の生成に失敗した");
        return false;
      }
      if (data.needsPagePaste) {
        patch({ researchBrief: "", researchNeedsPagePaste: true });
        setHint(
          "参照ページの本文を取れなかった。ページを開いてコピーし、下の欄に貼ると要点を出す",
        );
        return false;
      }
      const brief = (data.researchBrief ?? "").trim();
      if (!brief) {
        patch({ researchBrief: "", researchNeedsPagePaste: true });
        setHint(
          "要点が空だった。ページ本文を貼るか、参照URLを入れ直して",
        );
        return false;
      }
      patch({
        researchBrief: brief,
        researchNeedsPagePaste: false,
      });
      setHint(
        "要点メモを出した。所感の提案の狙いを書いてから下書きへ",
      );
      return true;
    } catch {
      setHint("要点リクエストに失敗した");
      return false;
    } finally {
      setGenerating(false);
    }
  }

  /** 所感へ：クリップボード（または既に貼った本文）が材料。URL取得には頼らない */
  async function enterLeaderStepWithBrief() {
    if (!canEnterLeaderStep(draft!)) {
      setHint("参照URLが無い。Googleから共有してから所感へ");
      return;
    }

    let paste = draft!.researchPagePaste;
    let clipDenied = false;
    if (!isUsablePagePaste(paste)) {
      const clip = await readClipboardText();
      if (clip.ok) {
        paste = clip.text;
      } else if (clip.reason === "denied") {
        clipDenied = true;
      }
    }

    if (isUsablePagePaste(paste)) {
      patch({
        step: 4,
        researchPagePaste: paste,
        researchBrief: "",
        researchNeedsPagePaste: true,
      });
      await runResearchBrief({ pagePaste: paste });
      return;
    }

    if (clipDenied) {
      patch({ step: 4 });
      setHint(
        "クリップボードを直接読めなかった。下の欄を長押しして本文を貼ると要点まで進む",
      );
      return;
    }

    setHint(
      "張り付ける本文が無い。Googleの結果ページで本文をコピーしてから、もう一度「所感へ」",
    );
  }

  function runLeaderDraft() {
    void (async () => {
      if (!canGenerateLeaderNote(draft!)) {
        setHint("要点と所感の提案の狙いを揃えてから下書きを出して");
        return;
      }
      setGenerating(true);
      setHint("所感を生成中…");
      try {
        const selectedLinkTitles = draft!.linkCandidates.map((l) => l.title);
        const sameTheme = getSameThemeLeaderQuote(draft!.themeId, {
          themeLabel,
          excludeReviewDate: draft!.reviewDate,
          todaySummary: draft!.summary,
          todaySourcePost: draft!.sourcePost,
          valueItems: settings.valueItems,
        });
        const res = await fetch("/api/review/draft", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "leader",
            sourcePost: draft!.sourcePost,
            themeLabel,
            themeId: draft!.themeId,
            keywords: draft!.keywords,
            summary: draft!.summary,
            selectedLinkTitles,
            researchFocus: draft!.researchFocus,
            researchBrief: draft!.researchBrief,
            presenterName: draft!.presenterName,
            teamLabel: reviewTeamLabel(draft!.teamId) || undefined,
            historyNotes: sameTheme.fixedSentence ? "" : sameTheme.notes,
            sameThemeFixedSentence: sameTheme.fixedSentence,
            sameThemeQuoteMaterial: sameTheme.quoteMaterial,
          }),
        });
        const data = (await res.json()) as {
          leaderNote?: string;
          candidates?: {
            variant: string;
            leaderNote: string;
            provider: string;
            model?: string;
            fallbackReason?: string;
          }[];
          provider?: string;
          model?: string;
          fallbackReason?: string;
          error?: string;
          sameThemeApplied?: boolean;
          sameThemeSkipReason?: string;
        };
        if (!res.ok) {
          setHint(data.error ?? "所感の生成に失敗した");
          return;
        }
        // サーバが意図的に外したときはクライアントで再差し込みしない（混線防止）
        const serverSkippedQuote =
          Boolean(sameTheme.fixedSentence) && data.sameThemeApplied === false;
        const applyFallbackQuote = (rawNote: string) =>
          sameTheme.fixedSentence &&
          !serverSkippedQuote &&
          !/同テーマ前回の/.test(rawNote)
            ? applySameThemeFixedSentence(rawNote, sameTheme.fixedSentence, {
                mode: "intro",
              })
            : rawNote;
        const normalizedCandidates = (
          data.candidates?.length
            ? data.candidates
            : data.leaderNote
              ? [
                  {
                    variant: "standard",
                    leaderNote: data.leaderNote,
                    provider: data.provider ?? "stub",
                    model: data.model,
                    fallbackReason: data.fallbackReason,
                  },
                ]
              : []
        ).map((c) => ({
          ...c,
          leaderNote: applyFallbackQuote(c.leaderNote),
        }));
        const leaderNoteRaw = data.leaderNote ?? "";
        const leaderNote =
          normalizedCandidates[0]?.leaderNote ??
          applyFallbackQuote(leaderNoteRaw);
        setLeaderCandidates(normalizedCandidates);
        setShowLeaderCompare(normalizedCandidates.length > 1);
        patch({ leaderNote });
        const via = providerLabel(
          data.provider,
          data.model,
          data.fallbackReason,
        );
        const gaHint =
          leaderNote && textMayMissOpeningKagi(leaderNote)
            ? " 開きの「が抜けてないか見て。"
            : "";
        const inBody = /同テーマ前回の/.test(leaderNote);
        let sameThemeStatus: string;
        let notice: { tone: "ok" | "warn" | "muted"; text: string };
        if (inBody) {
          const src =
            sameTheme.midSource === "posted-text"
              ? "（全文から要約あいだを切り出し）"
              : sameTheme.midSource === "summary-field"
                ? "（保存済み要約）"
                : "";
          const refLine = sameTheme.reference?.displayLine
            ? ` ${sameTheme.reference.displayLine}.`
            : "";
          sameThemeStatus = `同テーマ前回を本文に差し込んだ${src}。`;
          notice = {
            tone: "ok",
            text: `同テーマ前回の要約引用あり${src}${refLine}`,
          };
        } else if (serverSkippedQuote || data.sameThemeSkipReason) {
          sameThemeStatus =
            data.sameThemeSkipReason ??
            "同テーマ前回の引用を外した。";
          notice = {
            tone: "warn",
            text: `前回要約の引用なし: ${data.sameThemeSkipReason ?? "サーバが引用を外した"}`,
          };
        } else if (sameTheme.fixedSentence) {
          sameThemeStatus = "同テーマ前回の差し込みに失敗した。";
          notice = {
            tone: "warn",
            text: "前回要約の引用なし: 差し込みに失敗した",
          };
        } else {
          sameThemeStatus = `${sameTheme.reasonIfEmpty}。`;
          notice = {
            tone: "muted",
            text: `前回要約の引用なし: ${sameTheme.reasonIfEmpty}`,
          };
        }
        setSameThemeQuoteNotice(notice);
        setHint(
          `所感下書きを出した（${via}）。${sameThemeStatus}${gaHint}締めを本文に合わせて提案中…`,
        );

        const closingRes = await fetch("/api/review/draft", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "closing",
            leaderNote,
            summary: draft!.summary,
            sourcePost: draft!.sourcePost,
            themeLabel,
            exclude: draft!.closing,
          }),
        });
        const closingData = (await closingRes.json()) as {
          closing?: string;
          candidates?: string[];
          provider?: string;
          error?: string;
        };
        if (closingRes.ok && closingData.closing) {
          patch({ closing: closingData.closing });
          setClosingCandidates(closingData.candidates ?? [closingData.closing]);
          setHint(
            `所感と、本文に対応した締め案を出した（${via}）。脚色して選んで`,
          );
        } else {
          setHint(
            `所感下書きを出した（${via}）。締め案の取得に失敗したので、下のボタンで再提案して`,
          );
        }
      } catch {
        setHint("所感リクエストに失敗した。ネットワークを確認して");
      } finally {
        setGenerating(false);
      }
    })();
  }

  function adoptLeaderCandidate(c: { variant: string; leaderNote: string }) {
    patch({ leaderNote: c.leaderNote });
    setShowLeaderCompare(false);
    const meta = leaderFlavorMeta(c.variant);
    setHint(
      `${meta.title}を採用した。必要なら下の「締めの別案」も所感に合わせて出し直して`,
    );
  }

  function runClosingDraft() {
    void (async () => {
      if (!draft?.leaderNote.trim()) {
        setHint("先に所感本文を書いてから締めを提案する");
        return;
      }
      setGenerating(true);
      setHint("締めの呼びかけを、所感に合わせて提案中…");
      try {
        const res = await fetch("/api/review/draft", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "closing",
            leaderNote: draft.leaderNote,
            summary: draft.summary,
            sourcePost: draft.sourcePost,
            themeLabel,
            exclude: draft.closing,
          }),
        });
        const data = (await res.json()) as {
          closing?: string;
          candidates?: string[];
          provider?: string;
          model?: string;
          fallbackReason?: string;
          error?: string;
        };
        if (!res.ok) {
          setHint(data.error ?? "締め案の生成に失敗した");
          return;
        }
        if (data.closing) {
          patch({ closing: data.closing });
          setClosingCandidates(data.candidates ?? [data.closing]);
        }
        const via = providerLabel(
          data.provider,
          data.model,
          data.fallbackReason,
        );
        setHint(`締め案を出した（${via}）。しっくり来なければ別案を選ぶか再提案して`);
      } catch {
        setHint("締め案のリクエストに失敗した");
      } finally {
        setGenerating(false);
      }
    })();
  }

  function enterReadStep() {
    if (!draft) return;
    const repaired = withRepairedKagiQuotes(draft);
    const kagiFixed =
      repaired.leaderNote !== draft.leaderNote ||
      repaired.closing !== draft.closing;
    const assembled = formatReviewPost(repaired);
    patch({
      step: 5,
      leaderNote: repaired.leaderNote,
      closing: repaired.closing,
      assembledPost: assembled,
    });
    setHint(
      kagiFixed
        ? "開きの「が抜けていたので通読文で補った。最終編集してからコピーして"
        : "通読して最終編集してからコピーして",
    );
  }

  function rebuildAssembledFromParts() {
    if (!draft) return;
    const repaired = withRepairedKagiQuotes(draft);
    const assembled = formatReviewPost(repaired);
    patch({
      leaderNote: repaired.leaderNote,
      closing: repaired.closing,
      assembledPost: assembled,
    });
    setFinalCheck(checkFinalReviewPost(assembled));
    setHint("各欄から投稿全文を組み立て直した。必要なら手直しして");
  }

  async function runFinalCheck() {
    const result = checkFinalReviewPost(finalText);
    setFinalCheck(result);
    setGenerating(true);
    setHint("修正後のAI再点検…");
    try {
      const res = await fetch("/api/review/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "final-check", text: finalText }),
      });
      const data = (await res.json()) as {
        issues?: { id: string; severity: "error" | "warn"; message: string }[];
        error?: string;
      };
      const extra = res.ok ? (data.issues ?? []) : [];
      const merged = {
        ok: result.ok,
        issues: [...result.issues, ...extra],
      };
      setFinalCheck(merged);
      if (!merged.ok) {
        setHint("最終チェック: 直す箇所あり。下の指摘を見てからコピーして");
      } else if (merged.issues.length) {
        setHint("最終チェック: 重大な問題なし（警告あり）。通読してからコピーして");
      } else {
        setHint("最終チェック: OK。通読してからコピーして");
      }
    } catch {
      setHint("AI照合はスキップした。機械チェックの結果だけ表示してる");
    } finally {
      setGenerating(false);
    }
  }

  function repairFinalDuplication() {
    const current = draft;
    if (!current) return;
    const nextSummary = repairDuplicatedGuidelinePhrase(current.summary);
    const patched = { ...current, summary: nextSummary };
    patch({ summary: nextSummary });
    const after = checkFinalReviewPost(formatReviewPost(patched));
    setFinalCheck(after);
    setHint(
      after.ok
        ? "定型の二重を直した。もう一度通読して"
        : "自動修正しきれなかった。要約欄を手で直して",
    );
  }

  async function copyFinal() {
    const current = draft;
    if (!current) return;
    if (!current.reviewDate.trim()) {
      setHint("コメント対象の営業日が空。下書きに戻って日付を入れて");
      return;
    }
    const result = mergeFinalCheck(finalText);
    setFinalCheck(result);
    if (!result.ok) {
      setHint("コピー前チェックで問題あり。指摘を直してからもう一度");
      return;
    }
    const sent = await copyOrShare(finalText);
    if (sent === "aborted" || sent === "failed") {
      setHint(copyOrShareHint(sent, ""));
      return;
    }

    setHint(
      sent === "shared"
        ? "共有シートを開いた。履歴へ保存中…"
        : "投稿用テキストをコピーした。履歴へ保存中…",
    );
    try {
      const saved = saveReviewHistory({
        reviewDate: current.reviewDate.slice(0, 10),
        presenterName: current.presenterName,
        themeId: current.themeId,
        themeLabel,
        sourcePost: current.sourcePost,
        opener: current.opener,
        summary: current.summary,
        leaderNote: current.leaderNote,
        closing: current.closing,
        links: current.linkCandidates
          .filter((l) => l.selected && l.url.trim())
          .map((l) => ({ title: l.title, url: l.url })),
        fullText: finalText,
        keywords: current.keywords,
        researchBrief: current.researchBrief,
      }, settings.valueItems);
      setHint(
        saved.closedThemeLap
          ? sent === "shared"
            ? "共有した＋テーマ1周を揃えた。前周はJSONバックアップに残した"
            : "コピーした＋テーマ1周を揃えた。前周はJSONバックアップに残した"
          : sent === "shared"
            ? "共有した＋この端末の履歴に保存した。シートからグループチャットを選んで"
            : "コピーした＋この端末の履歴に保存した。グループチャットへ貼って",
      );
    } catch {
      setHint(
        sent === "shared"
          ? "共有した。履歴保存に失敗した。投稿は共有シートで続行可"
          : "コピーした。履歴保存に失敗した。投稿は手元のコピーで続行可",
      );
    }
  }

  const canGenerate =
    Boolean(draft.sourcePost.trim()) &&
    Boolean(draft.presenterName.trim()) &&
    Boolean(draft.reviewDate.trim());

  return (
    <div className="flex flex-col">
      <div className="sticky top-0 z-30 -mx-4 flex flex-col gap-2 border-b border-border bg-background/95 px-4 pb-2.5 pt-4 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <header className="flex flex-col gap-0.5">
          <p className="text-xs text-muted-foreground">企業理念リレー</p>
          <h1 className="text-lg font-semibold tracking-tight">レビュープロセス</h1>
        </header>

        <nav
          aria-label="レビュープロセス"
          className="rounded-md border border-primary bg-primary p-1.5 text-primary-foreground"
        >
          <ol className="grid w-full grid-cols-5 gap-1">
            {REVIEW_STEPS.map((step) => {
              const active = step.step === draft.step;
              const done = step.step < draft.step;
              return (
                <li key={step.step} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => go(step.step)}
                    title={`${step.step}.${step.title}`}
                    className={
                      active
                        ? "flex h-10 w-full flex-col items-center justify-center gap-0.5 rounded-md bg-primary-foreground px-0.5 text-primary"
                        : done
                          ? "flex h-10 w-full flex-col items-center justify-center gap-0.5 rounded-md bg-primary-foreground/20 px-0.5 text-primary-foreground"
                          : "flex h-10 w-full flex-col items-center justify-center gap-0.5 rounded-md border border-primary-foreground/40 px-0.5 text-primary-foreground/90"
                    }
                  >
                    <span className="text-[10px] leading-none opacity-80">
                      {step.step}
                    </span>
                    <span className="max-w-full truncate text-xs font-medium leading-tight">
                      {step.title}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="px-0.5">
          <p className="text-xs leading-snug text-muted-foreground">
            {stepMeta.blurb}
          </p>
        </div>

        <CorporateCreedPanel themeLabel={themeLabel} compact />
      </div>

      <div className="flex flex-col gap-4 pt-4">
      {hint ? (
        <p className="text-sm text-muted-foreground" role="status">
          {hint}
        </p>
      ) : null}

      {draft.step === 1 ? (
        <section aria-label="貼付">
          <ReviewStepLayout
            work={
              <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="review-date">コメント対象の営業日</Label>
            <Input
              id="review-date"
              type="date"
              value={draft.reviewDate}
              onChange={(e) => applyReviewDate(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              履歴に残す日付。変えるとローテの担当・行動指針をセットする。土日・祝なら直す。
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="theme">今日の行動指針</Label>
            <Select
              value={draft.themeId || settings.valueItems[0]?.id || ""}
              onValueChange={(value) => {
                if (value) patchThemeId(value);
              }}
            >
              <SelectTrigger id="theme" className="w-full">
                <SelectValue>
                  {themeLabel || "行動指針を選ぶ"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {settings.valueItems.map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {v.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              日付のローテでセット。投稿に 4-③ などがあれば上書き。違ったらここで直す。
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="presenter">発表者（呼び名）</Label>
            <Select
              value={
                activeMembers.some((m) => m.displayName === draft.presenterName)
                  ? draft.presenterName
                  : undefined
              }
              onValueChange={(value) => {
                if (value) patch({ presenterName: value });
              }}
            >
              <SelectTrigger id="presenter" className="w-full">
                <SelectValue placeholder="メンバーから選ぶ" />
              </SelectTrigger>
              <SelectContent>
                {activeMembers.map((m) => (
                  <SelectItem key={m.id} value={m.displayName}>
                    {m.displayName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              value={draft.presenterName}
              onChange={(e) => patch({ presenterName: e.target.value })}
              placeholder="または手入力（例: 隆さん）"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="team">チーム（任意・所感の場面ヒント）</Label>
            <Select
              value={
                draft.teamId &&
                REVIEW_TEAMS.some((team) => team.id === draft.teamId)
                  ? draft.teamId
                  : REVIEW_TEAM_NONE_VALUE
              }
              onValueChange={(value) => {
                if (!value || value === REVIEW_TEAM_NONE_VALUE) {
                  patch({ teamId: "" });
                  return;
                }
                patch({ teamId: value });
              }}
            >
              <SelectTrigger id="team" className="w-full">
                <SelectValue placeholder="未選択">
                  {reviewTeamLabel(draft.teamId) || "未選択"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={REVIEW_TEAM_NONE_VALUE}>未選択</SelectItem>
                {REVIEW_TEAMS.map((team) => (
                  <SelectItem key={team.id} value={team.id}>
                    {team.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              所感の「いつ・どの場面で」にだけ効く。空なら今までどおり。メンバーマスタには保存しない。
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="post">① 投稿本文（ペースト）</Label>
            <Textarea
              id="post"
              className="min-h-36"
              value={draft.sourcePost}
              onChange={(e) => applyThemeFromSourcePost(e.target.value)}
              placeholder="グループチャットの今日のテーマ投稿を貼る"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="lens">要約を厚くするメモ（任意）</Label>
            <Input
              id="lens"
              value={draft.lens}
              onChange={(e) => patch({ lens: e.target.value })}
              placeholder="例: 調べて取り入れた具体を厚く"
            />
            <p className="text-xs text-muted-foreground">
              要約にだけ効く。所感には渡さない。
            </p>
          </div>
          <Button
            className="h-11 w-full"
            onClick={runDraftGenerate}
            disabled={!canGenerate || generating}
          >
            {generating ? "生成中…" : "下書きを出す（AI要約）"}
          </Button>
              </>
            }
            
          />
        </section>
      ) : null}

      {draft.step === 2 ? (
        <section aria-label="要約">
          <ReviewStepLayout
            work={
              <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="opener">お礼</Label>
            <Textarea
              id="opener"
              className="min-h-16"
              value={draft.opener}
              onChange={(e) => patch({ opener: e.target.value })}
            />
          </div>
          {summaryCandidates.length > 1 && showSummaryCompare ? (
            <div className="flex flex-col gap-3">
              <p className="text-xs leading-relaxed text-muted-foreground">
                使う要約を選ぶ。あっさりは短め、こってりは厚め。
              </p>
              {summaryCandidates.map((c) => {
                const meta = summaryVariantMeta(c.variant);
                const midLen = extractSummaryBody(c.summary, themeLabel).length;
                return (
                  <div
                    key={`${c.variant ?? c.provider}-${c.model ?? ""}-${c.summary.slice(0, 24)}`}
                    className="flex flex-col gap-2 rounded-lg border border-border p-3"
                  >
                    <div className="flex flex-col gap-0.5">
                      <p className="text-sm font-medium">
                        {c.provider === "gemini"
                          ? meta.title
                          : providerLabel(
                              c.provider,
                              c.model,
                              c.fallbackReason,
                              c.variant,
                            )}
                      </p>
                      {c.provider === "gemini" && meta.blurb ? (
                        <p className="text-xs text-muted-foreground">
                          {meta.blurb}
                          {midLen > 0 ? ` · 本文およそ${midLen}字` : ""}
                        </p>
                      ) : null}
                    </div>
                    <p className="text-sm leading-relaxed">{c.summary}</p>
                    <Button
                      type="button"
                      variant={
                        draft.summary === c.summary ? "default" : "outline"
                      }
                      className="h-11 w-full"
                      onClick={() => adoptSummaryCandidate(c)}
                    >
                      {draft.summary === c.summary ? "採用中" : "これを使う"}
                    </Button>
                  </div>
                );
              })}
            </div>
          ) : null}
          {summaryCandidates.length > 1 && !showSummaryCompare ? (
            <Button
              type="button"
              variant="ghost"
              className="h-9 w-full"
              onClick={() => setShowSummaryCompare(true)}
            >
              別案をもう一度見比べる
            </Button>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="summary">要約共有（自分の言葉へ）</Label>
            <Textarea
              id="summary"
              className="min-h-40"
              value={draft.summary}
              onChange={(e) => patch({ summary: e.target.value })}
            />
          </div>
          {draft.summary.trim() ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="summary-revise">直し指示（任意）</Label>
              <p className="text-xs text-muted-foreground">
                採用した要約を、指示どおり言い換える。
              </p>
              <Input
                id="summary-revise"
                value={summaryRevise}
                onChange={(e) => setSummaryRevise(e.target.value)}
                placeholder="例: 調べた行為を前に出す"
              />
              <Button
                type="button"
                variant="secondary"
                className="h-11 w-full"
                disabled={generating || !summaryRevise.trim()}
                onClick={() => runSummaryRevise(summaryRevise)}
              >
                {generating ? "直し中…" : "指示どおり直す"}
              </Button>
            </div>
          ) : null}
          <Button
            className="h-11 w-full"
            onClick={() => {
              patch({
                step: 3,
                keywords: "",
                keywordSuggestions: [],
                linkCandidates: [],
                researchFocus: "",
                researchPagePaste: "",
                researchNeedsPagePaste: false,
                researchPhase: "collect",
                researchBrief: "",
              });
              setHint("検索ワード候補を作成中…");
              void (async () => {
                setGenerating(true);
                try {
                  const res = await fetch("/api/review/draft", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      kind: "keyword-suggestions",
                      themeLabel,
                      sourcePost: draft.sourcePost,
                      summary: draft.summary,
                      lens: draft.lens,
                    }),
                  });
                  const data = (await res.json()) as {
                    suggestions?: string[];
                    provider?: string;
                    model?: string;
                    fallbackReason?: string;
                    error?: string;
                  };
                  if (!res.ok) {
                    setHint(data.error ?? "検索ワード候補の作成に失敗した");
                    return;
                  }
                  setDraft((prev) =>
                    prev
                      ? {
                          ...prev,
                          keywordSuggestions: data.suggestions ?? [],
                          keywords: "",
                        }
                      : prev,
                  );
                  const via = providerLabel(
                    data.provider,
                    data.model,
                    data.fallbackReason,
                  );
                  setHint(
                    `検索ワード候補を出した（${via}）。選ぶか、希望ワードを入れて`,
                  );
                } catch {
                  setHint("検索ワード候補リクエストに失敗した");
                } finally {
                  setGenerating(false);
                }
              })();
            }}
            disabled={!draft.summary.trim() || generating}
          >
            要約できた → 検索へ
          </Button>
          <Button variant="outline" className="h-11 w-full" onClick={() => go(1)}>
            戻る
          </Button>
              </>
            }
            
          />
        </section>
      ) : null}

      {draft.step === 3 ? (
        <section aria-label="検索">
          <ReviewStepLayout
            work={
              <>
          <p className="text-xs leading-relaxed text-muted-foreground">
            ワードを選んで Google で調べ、OKな結果を共有→「企業理念リレー」で参照1本。
          </p>
          <div className="flex flex-col gap-1.5">
            <Label>検索ワード候補</Label>
            {draft.keywordSuggestions.length > 0 ? (
              <div className="flex flex-col gap-2">
                {draft.keywordSuggestions.map((kw) => {
                  const active = draft.keywords.trim() === kw;
                  return (
                    <Button
                      key={kw}
                      type="button"
                      variant={active ? "default" : "outline"}
                      className="h-auto min-h-11 w-full justify-start whitespace-normal px-3 py-2 text-left"
                      onClick={() =>
                        patch({
                          keywords: kw,
                          researchBrief: "",
                        })
                      }
                    >
                      {kw}
                    </Button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                候補未作成。下のボタンで出せる。
              </p>
            )}
            <Button
              variant="ghost"
              className="h-9 w-full"
              onClick={runKeywordSuggestions}
              disabled={generating}
            >
              {generating ? "作成中…" : "検索ワード候補を出し直す"}
            </Button>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="keywords">使う検索ワード（候補 or 希望）</Label>
            <Input
              id="keywords"
              value={draft.keywords}
              onChange={(e) =>
                patch({
                  keywords: e.target.value,
                  researchBrief: "",
                })
              }
              placeholder="候補になければ、希望のワードを入力"
            />
          </div>
          {draft.keywords.trim() ? (
            <p className="text-sm font-medium">
              ♯{draft.keywords.trim()}（共有時のタイトル）
            </p>
          ) : null}
          <Button
            className="h-11 w-full"
            onClick={openGoogleAiMode}
            disabled={!draft.keywords.trim()}
          >
            Googleで調べる
          </Button>
          {draft.linkCandidates.length > 0 ? (
            <ul className="flex flex-col gap-2">
              <li className="text-xs text-muted-foreground">参照（共有で1本）</li>
              {draft.linkCandidates.map((link) => (
                <li
                  key={link.id}
                  className="flex flex-col gap-2 rounded-lg border border-border p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-medium">♯{link.title}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-8 shrink-0 px-2 text-xs"
                      onClick={() => removeLink(link.id)}
                    >
                      外す
                    </Button>
                  </div>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="break-all text-xs text-primary underline-offset-2 hover:underline"
                  >
                    {link.url}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">
              まだ参照なし。Googleから共有するとここに1本入る。
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            結果ページで本文をコピーしてから押す。貼れる本文が無いときは進まない。
          </p>
          <Button
            className="h-11 w-full"
            onClick={() => void enterLeaderStepWithBrief()}
            disabled={!canEnterLeaderStep(draft) || generating}
          >
            {generating ? "要点を準備中…" : "所感へ（貼って要点まで）"}
          </Button>
          <Button variant="outline" className="h-11 w-full" onClick={() => go(2)}>
            戻る
          </Button>
              </>
            }
            
          />
        </section>
      ) : null}

      {draft.step === 4 ? (
        <section aria-label="所感">
          <ReviewStepLayout
            work={
              <>
          {!canEnterLeaderStep(draft) ? (
            <p className="text-sm text-muted-foreground">
              調べるが未完了。戻ってGoogle参照を1本入れて。
            </p>
          ) : (
            <>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="researchPagePaste">
                  開いたページの本文（任意）
                </Label>
                <p className="text-xs text-muted-foreground">
                  所感へで貼れなかったときは、ここを長押しして貼る。貼ると要点メモを作る。
                </p>
                <Textarea
                  id="researchPagePaste"
                  autoComplete="off"
                  className="min-h-28"
                  placeholder="ページからコピーした本文…"
                  value={draft.researchPagePaste}
                  onChange={(e) =>
                    patch({
                      researchPagePaste: e.target.value,
                      researchBrief: "",
                    })
                  }
                  onPaste={(e) => {
                    const inserted = e.clipboardData.getData("text");
                    window.setTimeout(() => {
                      const el = document.getElementById(
                        "researchPagePaste",
                      ) as HTMLTextAreaElement | null;
                      const next = el?.value ?? inserted;
                      if (!isUsablePagePaste(next)) return;
                      void runResearchBrief({ pagePaste: next });
                    }, 0);
                  }}
                />
              </div>
              <Button
                className="h-11 w-full"
                variant="secondary"
                onClick={() => runResearchBrief()}
                disabled={generating || selectedLinkCount(draft) === 0}
              >
                {generating ? "生成中…" : "要点メモを出し直す"}
              </Button>
              {draft.researchBrief.trim() ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="researchBrief">調べた要点メモ</Label>
                  <Textarea
                    id="researchBrief"
                    className="min-h-40"
                    value={draft.researchBrief}
                    onChange={(e) =>
                      patch({ researchBrief: e.target.value })
                    }
                  />
                </div>
              ) : null}
              {draft.researchBrief.trim() ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="researchFocus">所感の提案の狙い</Label>
                  <p className="text-xs text-muted-foreground">
                    所感の「こうしたら？」の芯になる一文。
                  </p>
                  <Textarea
                    id="researchFocus"
                    className="min-h-20"
                    value={draft.researchFocus}
                    onChange={(e) => patch({ researchFocus: e.target.value })}
                    placeholder="例: 思考を深化させるアウトプットの3ステップ"
                  />
                </div>
              ) : null}
            </>
          )}
          <Button
            className="h-11 w-full"
            onClick={runLeaderDraft}
            disabled={
              generating ||
              !draft.summary.trim() ||
              !canGenerateLeaderNote(draft)
            }
          >
            {generating ? "3案を生成中…" : "所感下書きを出す（3案）"}
          </Button>
          {leaderCandidates.length > 1 && showLeaderCompare ? (
            <div className="flex flex-col gap-3">
              <p className="text-xs leading-relaxed text-muted-foreground">
                使う所感を選ぶ。スタンダードは一手提案、視点ずらしは判断軸、軽めはほめ主役の短め。
              </p>
              {leaderCandidates.map((c) => {
                const meta = leaderFlavorMeta(c.variant);
                const selected = draft.leaderNote === c.leaderNote;
                return (
                  <div
                    key={`${c.variant}-${c.leaderNote.slice(0, 24)}`}
                    className="flex flex-col gap-2 rounded-lg border border-border p-3"
                  >
                    <div className="flex flex-col gap-0.5">
                      <p className="text-sm font-medium">{meta.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {meta.blurb} · およそ{c.leaderNote.length}字
                      </p>
                    </div>
                    <p className="text-sm leading-relaxed">{c.leaderNote}</p>
                    <Button
                      type="button"
                      variant={selected ? "default" : "outline"}
                      className="h-11 w-full"
                      onClick={() => adoptLeaderCandidate(c)}
                    >
                      {selected ? "採用中" : "これを使う"}
                    </Button>
                  </div>
                );
              })}
            </div>
          ) : null}
          {leaderCandidates.length > 1 && !showLeaderCompare ? (
            <Button
              type="button"
              variant="ghost"
              className="h-9 w-full"
              onClick={() => setShowLeaderCompare(true)}
            >
              所感の別案をもう一度見比べる
            </Button>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="leader">所感・着想（ここで脚色）</Label>
            {sameThemeQuoteNotice ? (
              <p
                role="status"
                className={
                  sameThemeQuoteNotice.tone === "ok"
                    ? "rounded-md border border-border bg-muted/40 px-2.5 py-2 text-xs text-foreground"
                    : sameThemeQuoteNotice.tone === "warn"
                      ? "rounded-md border border-amber-700/40 bg-amber-50 px-2.5 py-2 text-xs text-amber-950 dark:bg-amber-950/30 dark:text-amber-100"
                      : "rounded-md border border-border bg-muted/30 px-2.5 py-2 text-xs text-muted-foreground"
                }
              >
                {sameThemeQuoteNotice.text}
              </p>
            ) : null}
            <Textarea
              id="leader"
              className="min-h-48"
              value={draft.leaderNote}
              onChange={(e) => patch({ leaderNote: e.target.value })}
            />
            {draft.leaderNote.trim() &&
            textMayMissOpeningKagi(draft.leaderNote) ? (
              <p className="text-xs text-amber-800 dark:text-amber-200">
                鉤括弧の開き「が抜けているかも（」だけある）。文頭に「を足して。
              </p>
            ) : null}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="closing">締めの呼びかけ（所感に対応）</Label>
            <p className="text-xs text-muted-foreground">
              所感に合わせた一文。所感の提案は復唱しない。
            </p>
            <Textarea
              id="closing"
              className="min-h-20"
              value={draft.closing}
              onChange={(e) => patch({ closing: e.target.value })}
            />
            {draft.closing.trim() && textMayMissOpeningKagi(draft.closing) ? (
              <p className="text-xs text-amber-800 dark:text-amber-200">
                鉤括弧の開き「が抜けているかも（」だけある）。文頭に「を足して。
              </p>
            ) : null}
            {closingCandidates.length > 1 ? (
              <ul className="flex flex-col gap-2">
                {closingCandidates.map((c) => (
                  <li key={c}>
                    <Button
                      type="button"
                      variant={c === draft.closing ? "secondary" : "outline"}
                      className="h-auto min-h-11 w-full whitespace-normal px-3 py-2 text-left text-sm"
                      onClick={() => patch({ closing: c })}
                    >
                      {c}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
            <Button
              type="button"
              variant="outline"
              className="h-11 w-full"
              disabled={generating || !draft.leaderNote.trim()}
              onClick={runClosingDraft}
            >
              {generating ? "提案中…" : "締めの別案"}
            </Button>
          </div>
          <Button
            className="h-11 w-full"
            onClick={enterReadStep}
            disabled={!draft.leaderNote.trim()}
          >
            出力へ
          </Button>
          <Button variant="outline" className="h-11 w-full" onClick={() => go(3)}>
            戻る
          </Button>
              </>
            }
            
          />
        </section>
      ) : null}

      {draft.step === 5 ? (
        <section aria-label="出力">
          <ReviewStepLayout
            work={
              <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="review-date-final">コメント対象の営業日（履歴）</Label>
            <Input
              id="review-date-final"
              type="date"
              value={draft.reviewDate}
              onChange={(e) => applyReviewDate(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="final">投稿用プレビュー（最終編集可）</Label>
            <p className="text-xs text-muted-foreground">
              ここで全文を直せる。コピー・履歴保存はこの内容。ボタン1回でコピーする。
            </p>
            <Textarea
              id="final"
              autoComplete="off"
              data-lpignore="true"
              data-1p-ignore="true"
              className="min-h-64 font-mono text-xs"
              value={draft.assembledPost || finalText}
              onChange={(e) => {
                patch({ assembledPost: e.target.value });
                setFinalCheck(null);
              }}
            />
          </div>
          {finalCheck ? (
            <div
              className={
                finalCheck.ok
                  ? "rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm"
                  : "rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm"
              }
              role="status"
            >
              <p className="font-medium">
                最終チェック: {finalCheck.ok ? "OK" : "要修正"}
              </p>
              {finalCheck.issues.length ? (
                <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                  {finalCheck.issues.map((i) => (
                    <li key={i.id}>
                      [{i.severity === "error" ? "必須" : "注意"}] {i.message}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-muted-foreground">
                  定型の二重・要約のですね等、機械チェック上の問題なし
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              通読で機械チェックが走る。直したあとのAI再点検は任意。
            </p>
          )}
          <Button
            variant="outline"
            className="h-11 w-full"
            onClick={rebuildAssembledFromParts}
          >
            各欄から組み立て直す
          </Button>
          <Button
            variant="outline"
            className="h-11 w-full"
            onClick={() => void runFinalCheck()}
            disabled={generating}
          >
            {generating ? "点検中…" : "修正した場合のAI再点検（任意）"}
          </Button>
          {finalCheck &&
          !finalCheck.ok &&
          finalCheck.issues.some(
            (i) =>
              i.id === "dup-guideline-about" || i.id === "dup-prefix-phrase",
          ) ? (
            <Button
              variant="secondary"
              className="h-11 w-full"
              onClick={repairFinalDuplication}
            >
              定型の二重を自動で直す
            </Button>
          ) : null}
          <Button
            className="h-11 w-full"
            onClick={() => void copyFinal()}
            disabled={Boolean(finalCheck && !finalCheck.ok)}
          >
            投稿用にコピー
          </Button>
          <Button variant="outline" className="h-11 w-full" onClick={() => go(4)}>
            戻る
          </Button>
          <Button
            variant="ghost"
            className="h-11 w-full"
            onClick={() => {
              const next = createEmptyDraft(draft.themeId);
              setDraft(next);
              setFinalCheck(null);
              setHint("下書きをクリアした。次のレビューから");
            }}
          >
            新しいレビューを始める
          </Button>
              </>
            }
            
          />
        </section>
      ) : null}
      </div>
    </div>
  );
}
