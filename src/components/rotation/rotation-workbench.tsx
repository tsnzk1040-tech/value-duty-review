"use client";

import { useEffect, useMemo, useState } from "react";

import { useSettings } from "@/components/settings/settings-provider";
import { DutyHistoryMatrix } from "@/components/rotation/duty-history-matrix";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { copyOrShare, copyOrShareHint } from "@/lib/clipboard";
import { todayYmdJst } from "@/lib/rotation/business-days";
import { fairAssign } from "@/lib/rotation/fair-assign";
import {
  formatNotebookCopy,
  ROTATION_ASSIGNEE_INSTRUCTION,
} from "@/lib/rotation/format-notebook";
import {
  formatThemeRepeat,
  repeatedThemesAgainstHistory,
  repeatedThemesInHistory,
} from "@/lib/rotation/repeated-theme";
import {
  appendHistoryCycle,
  cycleFromDays,
  hasPreviousRotation,
  historyCycleKeepCount,
  latestPreviousCycle,
  withGapsFromEarlierDays,
} from "@/lib/rotation/previous-cycle";
import type { RotationDay } from "@/lib/rotation/types";

export function RotationWorkbench() {
  const { settings, ready, updateSettings } = useSettings();
  const [days, setDays] = useState<RotationDay[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [seed, setSeed] = useState(20260808);
  const [copyHint, setCopyHint] = useState<string | null>(null);

  const hasPrevious = hasPreviousRotation(settings.rotation.historyCycles);
  const previous = latestPreviousCycle(settings.rotation.historyCycles);
  const today = todayYmdJst();
  const historyRepeats = useMemo(
    () => repeatedThemesInHistory(settings.rotation.historyCycles),
    [settings.rotation.historyCycles],
  );
  const previewRepeats = useMemo(
    () =>
      repeatedThemesAgainstHistory(
        days,
        settings.rotation.historyCycles.flatMap((cycle) => cycle.days),
      ),
    [days, settings.rotation.historyCycles],
  );

  const previousNotebookText = useMemo(() => {
    if (!previous) return "";
    const earlier = settings.rotation.historyCycles
      .filter((cycle) => cycle.id !== previous.id)
      .flatMap((cycle) => cycle.days);
    return formatNotebookCopy(
      withGapsFromEarlierDays(previous.days, earlier, settings.calendar),
      settings.members,
      settings.valueItems,
    );
  }, [previous, settings.calendar, settings.members, settings.rotation.historyCycles, settings.valueItems]);

  useEffect(() => {
    if (!ready) return;
    if (!hasPreviousRotation(settings.rotation.historyCycles)) {
      setDays([]);
      setWarnings([
        "前回のローテが必須です。設定の履歴か、ノート用コピーで前回を残してから生成する。",
      ]);
      return;
    }
    const result = fairAssign({
      members: settings.members,
      valueItems: settings.valueItems,
      historyCycles: settings.rotation.historyCycles,
      cycleStart: settings.rotation.cycleStart,
      businessDayCount: settings.rotation.businessDayCount,
      cooldownBusinessDays: settings.rotation.cooldownBusinessDays,
      maxGapBusinessDays: settings.rotation.maxGapBusinessDays,
      avoidSameValueBand: settings.rotation.avoidSameValueBand ?? true,
      lastAssigneeMemberId: settings.rotation.lastAssigneeMemberId,
      themeStartValueItemId: settings.rotation.themeStartValueItemId,
      seed: 20260808,
      calendar: settings.calendar,
    });
    setDays(result.days);
    setWarnings(result.warnings);
    setSeed(20260808);
  }, [ready, settings]);

  const notebookText = useMemo(
    () => formatNotebookCopy(days, settings.members, settings.valueItems),
    [days, settings.members, settings.valueItems],
  );

  function runAssign(nextSeed: number) {
    if (!hasPreviousRotation(settings.rotation.historyCycles)) {
      setDays([]);
      setWarnings([
        "前回のローテが必須です。設定の履歴か、ノート用コピーで前回を残してから生成する。",
      ]);
      return;
    }
    const result = fairAssign({
      members: settings.members,
      valueItems: settings.valueItems,
      historyCycles: settings.rotation.historyCycles,
      cycleStart: settings.rotation.cycleStart,
      businessDayCount: settings.rotation.businessDayCount,
      cooldownBusinessDays: settings.rotation.cooldownBusinessDays,
      maxGapBusinessDays: settings.rotation.maxGapBusinessDays,
      avoidSameValueBand: settings.rotation.avoidSameValueBand ?? true,
      lastAssigneeMemberId: settings.rotation.lastAssigneeMemberId,
      themeStartValueItemId: settings.rotation.themeStartValueItemId,
      seed: nextSeed,
      calendar: settings.calendar,
    });
    setDays(result.days);
    setWarnings(result.warnings);
    setSeed(nextSeed);
  }

  function reshuffle() {
    const nextSeed = (seed * 1664525 + 1013904223) >>> 0;
    runAssign(nextSeed);
    setCopyHint(null);
  }

  function patchMember(index: number, memberId: string) {
    setDays((prev) =>
      prev.map((d, i) => (i === index ? { ...d, memberId } : d)),
    );
    setWarnings([]);
  }

  function repeatLines(
    hits: ReturnType<typeof repeatedThemesInHistory>,
  ): string[] {
    return hits.map((hit) => {
      const line = formatThemeRepeat(hit, settings.members, settings.valueItems);
      return hit.date < today ? `${line}（済）` : line;
    });
  }

  async function copyNotebook() {
    if (days.length === 0) {
      setCopyHint("コピーする日別ローテがない");
      return;
    }
    if (previewRepeats.length > 0) {
      const lines = repeatLines(previewRepeats).join("\n");
      const ok = window.confirm(
        `同じテーマの2度目があります。保存すると発表者がそのテーマをもう一度担当します。\n\n${lines}\n\n当番を直してからコピーするならキャンセル。このまま保存するなら OK。`,
      );
      if (!ok) {
        setCopyHint("保存を止めた。同じテーマの2度目がある当番を直してからコピーする。");
        return;
      }
    }
    const sent = await copyOrShare(notebookText);
    if (sent === "aborted" || sent === "failed") {
      setCopyHint(copyOrShareHint(sent, ""));
      return;
    }
    const assignedIds = new Set(days.map((d) => d.memberId));
    const cycle = cycleFromDays(days, "確定サイクル");
    updateSettings((prev) => ({
      ...prev,
      members: prev.members.map((m) =>
        m.newcomer && assignedIds.has(m.id) ? { ...m, newcomer: false } : m,
      ),
      rotation: {
        ...prev.rotation,
        historyCycles: appendHistoryCycle(
          prev.rotation.historyCycles,
          cycle,
          historyCycleKeepCount(prev.valueItems.length),
        ),
      },
    }));
    setCopyHint(
      sent === "shared"
        ? "共有した。このサイクルを「前回」として保存した（次の生成に使う）"
        : "ノート用にコピーし、このサイクルを「前回」として保存した（次の生成に使う）",
    );
  }

  if (!ready) {
    return <p className="text-sm text-muted-foreground">読み込み中…</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <p className="text-xs text-muted-foreground">
          毎日回す前提: 開始日・開始テーマは自動（違うときだけ手動）。前回ローテ必須。枠＝人数。最終は常塚。
          人を一巡（同一人物の2回なし）。未経験の行動指針・違う Value 帯は残り人数の中で優先。前回となりは隣の日に載せない（シャッフルは同点のときだけ）。
          既定の現状は本番・現ローテ（2026-11-30〜12-28）。履歴は 7/29〜8/27、8/28〜9/29、9/30〜10/28、10/29〜11/27 も残す。現ローテの最終日よりあとにノート用コピーした分は残る。バージョン上げでも履歴は残す。
          メンバー{settings.members.filter((m) => m.active).length}・行動指針
          {settings.valueItems.length}・間隔
          {settings.rotation.cooldownBusinessDays}〜
          {settings.rotation.maxGapBusinessDays > 0
            ? settings.rotation.maxGapBusinessDays
            : "∞"}
          ・同指針履歴回避
          {settings.rotation.avoidSameValueBand ? "・同Value回避" : ""}
          ・祝日自動
          {settings.calendar.skipJapaneseHolidays !== false ? "ON" : "OFF"}
          {settings.rotation.cycleStart
            ? `・開始日手動 ${settings.rotation.cycleStart}`
            : "・開始日自動"}
        </p>
        <section className="flex flex-col gap-2" aria-label="当番の履歴">
          <h2 className="text-sm font-medium">当番の履歴（人 × テーマ）</h2>
          <p className="text-xs text-muted-foreground">
            記録済みのローテ（古い順）。縦が人、横がテーマ番号。セルは当番回数と日付。
          </p>
          <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
            {settings.rotation.historyCycles.map((cycle) => {
              const first = cycle.days[0]?.date ?? "";
              const last = cycle.days[cycle.days.length - 1]?.date ?? first;
              return (
                <li key={cycle.id}>
                  {cycle.label}（{first}〜{last}、{cycle.days.length}日）
                </li>
              );
            })}
          </ul>
          {historyRepeats.length > 0 ? (
            <ul className="flex flex-col gap-1 text-sm text-amber-800 dark:text-amber-200">
              {repeatLines(historyRepeats).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : null}
          <DutyHistoryMatrix
            cycles={settings.rotation.historyCycles}
            members={settings.members}
            valueItems={settings.valueItems}
          />
        </section>
        {previous ? (
          <section className="flex flex-col gap-2" aria-label="現状のローテ">
            <Label htmlFor="current-rotation">現状のローテ（前回として保存中）</Label>
            <p className="text-xs text-muted-foreground">
              {previous.label}（{previous.days.length}日）。シャッフル前に内容を確認できる。コピー対象ではない。
            </p>
            <Textarea
              id="current-rotation"
              readOnly
              value={previousNotebookText}
              className="min-h-40 font-mono text-xs"
            />
          </section>
        ) : (
          <p className="text-sm text-amber-800 dark:text-amber-200">
            前回ローテが無いため生成できない。ノート用コピーで前回を残すか、設定の履歴を確認する。
          </p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            className="h-11 w-full sm:w-auto"
            onClick={reshuffle}
            disabled={!hasPrevious}
          >
            公平スキルでシャッフル
          </Button>
        </div>
        {warnings.length > 0 ? (
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-amber-800 dark:text-amber-200">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        ) : null}
      </section>

      {days.length > 0 ? (
        <section className="flex flex-col gap-2">
          <Label htmlFor="notebook-preview">ノート用プレビュー</Label>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {ROTATION_ASSIGNEE_INSTRUCTION}
          </p>
          <p className="text-xs text-muted-foreground">
            各行末尾の「N営業日」が前回当番日からの間隔。下のコピーでノートへ貼れる。コピーすると今回分が次の「前回」になる。
          </p>
          <Textarea
            id="notebook-preview"
            readOnly
            value={notebookText}
            className="min-h-48 font-mono text-xs"
          />
          {previewRepeats.length > 0 ? (
            <ul className="flex flex-col gap-1 text-sm text-amber-800 dark:text-amber-200">
              {repeatLines(previewRepeats).map((line) => (
                <li key={line}>
                  {line}。このままコピーすると発表者が同じテーマの続きになる
                </li>
              ))}
            </ul>
          ) : null}
          <Button
            className="h-11 w-full"
            onClick={() => void copyNotebook()}
            disabled={days.length === 0}
          >
            ノート用にコピー
          </Button>
          {copyHint ? (
            <p className="text-sm text-muted-foreground">{copyHint}</p>
          ) : null}
        </section>
      ) : null}

      {hasPrevious ? (
        <section className="flex flex-col gap-3" aria-label="日別アサイン">
          <h2 className="text-sm font-medium">
            日別（当番のみ手直し可・テーマは固定）
          </h2>
          <ul className="flex flex-col gap-3">
            {days.map((day, index) => {
              const themeLabel =
                settings.valueItems.find((v) => v.id === day.valueItemId)
                  ?.label ?? day.valueItemId;
              return (
                <li
                  key={day.date}
                  className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3"
                >
                  <p className="text-sm font-medium tabular-nums">
                    {day.date}
                    {day.gapFromPreviousBusinessDays != null ? (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        前回から{day.gapFromPreviousBusinessDays}営業日
                      </span>
                    ) : null}
                  </p>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`member-${day.date}`}>当番</Label>
                    <Select
                      value={day.memberId}
                      onValueChange={(value) => {
                        if (value) patchMember(index, value);
                      }}
                    >
                      <SelectTrigger id={`member-${day.date}`} className="w-full">
                        <SelectValue>
                          {settings.members.find((m) => m.id === day.memberId)
                            ?.displayName ?? day.memberId}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {settings.members
                          .filter((m) => m.active)
                          .map((m) => (
                            <SelectItem key={m.id} value={m.id}>
                              {m.displayName}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    <span className="font-medium text-foreground">テーマ </span>
                    {themeLabel}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
