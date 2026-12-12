import type { Member, RotationDay, ValueItem } from "./types";

/** ノート共有面に載せる当番向け運用指示（WowTalk振り返り） */
export const ROTATION_ASSIGNEE_INSTRUCTION =
  "各担当者は、該当日のテーマ（コード内容は下記参照）について、当該内容を意識して行動し、翌日午前中を目途に自身の行動結果（振り返り）をWowTalkに投稿してください。";

/** Leading theme code like `1-①` / `6-④`. */
export function themeCodeFromLabel(label: string): string {
  const m = label.match(/^(\d+-[①②③④⑤⑥⑦⑧⑨⑩]+)/);
  return m?.[1] ?? label;
}

/**
 * Notebook paste: theme column is always code only (`1-①`, `6-④`, …).
 */
export function formatThemeForNotebook(label: string): string {
  return themeCodeFromLabel(label);
}

/** Notebook column for prior-assignment gap (business days). */
export function formatGapForNotebook(
  gapFromPreviousBusinessDays: number | undefined,
): string {
  if (gapFromPreviousBusinessDays == null) return "";
  return `${gapFromPreviousBusinessDays}営業日`;
}

/** Field separator for paste rows (spaces, not tabs — tab stops make short names look wider). */
const NOTEBOOK_COL_SEP = "  ";

export function formatNotebookCopy(
  days: RotationDay[],
  members: Member[],
  valueItems: ValueItem[],
): string {
  const memberName = new Map(members.map((m) => [m.id, m.displayName]));
  const valueLabel = new Map(valueItems.map((v) => [v.id, v.label]));

  const lines = [
    "日別ローテ（アプリ出力・ノート貼付用）",
    "",
    ROTATION_ASSIGNEE_INSTRUCTION,
    "",
    "新ローテーション",
    ["日付", "当番", "テーマ", "前回間隔"].join(NOTEBOOK_COL_SEP),
    ...days.map((d) => {
      const who = memberName.get(d.memberId) ?? d.memberId;
      const full = valueLabel.get(d.valueItemId) ?? d.valueItemId;
      const theme = formatThemeForNotebook(full);
      const gap = formatGapForNotebook(d.gapFromPreviousBusinessDays);
      return [d.date, who, theme, gap].join(NOTEBOOK_COL_SEP);
    }),
  ];
  return lines.join("\n");
}
