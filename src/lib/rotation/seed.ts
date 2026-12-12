import type { Member, RotationCycle, ValueItem } from "./types";

/** Verbatim roster from toshio (also in data/local/members-and-rotation.json). */
export const POC_MEMBERS: Member[] = [
  { id: "m-amakawa", displayName: "天川さん", active: true },
  { id: "m-makishima", displayName: "牧嶋さん", active: true },
  { id: "m-kato", displayName: "加藤さん", active: true },
  { id: "m-shinohara", displayName: "篠原さん", active: true },
  { id: "m-sakuma", displayName: "佐久間さん", active: true },
  { id: "m-chigira", displayName: "千木良さん", active: true },
  { id: "m-kobayashi-megumi", displayName: "小林(恵)さん", active: true },
  { id: "m-arita", displayName: "有田さん", active: true },
  { id: "m-tanaka", displayName: "田中さん", active: true },
  { id: "m-sakurai", displayName: "櫻井さん", active: true },
  { id: "m-nakajo", displayName: "中條さん", active: true },
  { id: "m-susuga", displayName: "煤賀さん", active: true },
  { id: "m-furutaka", displayName: "古高さん", active: true },
  { id: "m-takeya", displayName: "竹谷さん", active: true },
  { id: "m-tamada", displayName: "玉田さん", active: true },
  { id: "m-tateishi", displayName: "立石さん", active: true },
  { id: "m-matsumoto", displayName: "松本さん", active: true },
  { id: "m-kobayashi-taku", displayName: "小林(拓巳)さん", active: true },
  { id: "m-tagawa", displayName: "田川さん", active: true },
  { id: "m-oba", displayName: "大場さん", active: true },
  { id: "m-tsunezuka", displayName: "常塚（新ローテ）", active: true },
];

/**
 * Daily rotation themes = Value 行動指針（×-① など）。
 * Labels are verbatim from the local creed master (2026-08-08).
 * Full Vision / Value headings live in data/local/corporate-creed.json (gitignored).
 */
export const POC_VALUE_ITEMS: ValueItem[] = [
  {
    id: "v1-1",
    label: "1-①目の前のお客様に興味を持ち、深く知る努力をする",
  },
  {
    id: "v1-2",
    label: "1-②「できない」より「どうすればできるか」を考え、行動する",
  },
  {
    id: "v1-3",
    label: "1-③自身の限界を決めず、さらなる可能性を追求する",
  },
  { id: "v1-4", label: "1-④わたしたちは学び続ける" },
  {
    id: "v2-1",
    label: "2-①心に思うだけではなく、感謝は言葉で伝える",
  },
  {
    id: "v2-2",
    label: "2-②お客様とワクワクする体験を通じて、感動を分かち合う",
  },
  {
    id: "v3-1",
    label: "3-①現状を的確に理解し、「今」の先にあるものに目を向ける",
  },
  {
    id: "v3-2",
    label:
      "3-②常に情報をアップデートし、デジタル技術の進化を味方につけ、最先端を目指す",
  },
  {
    id: "v3-3",
    label: "3-③地域社会の一員として責任を持ち、永続的に共生していく",
  },
  {
    id: "v4-1",
    label: "4-①新たな領域への一歩を恐れず、踏み出す",
  },
  {
    id: "v4-2",
    label: "4-②挑戦をした成果も失敗も、次のチャレンジの糧にする",
  },
  {
    id: "v4-3",
    label: "4-③どんな時でもポジティブな思考を持ち、楽しむことを忘れない",
  },
  { id: "v5-1", label: "5-①困難な時こそ寄り添い、助け合う" },
  {
    id: "v5-2",
    label: "5-②一人ひとりの個性と考え方を、認め合う",
  },
  {
    id: "v5-3",
    label: "5-③仲間の努力と成果に感謝し、互いに研鑽し、成長を喜び合う",
  },
  {
    id: "v6-1",
    label: "6-①胸を張れる言動か、胸を張って得られた結果か",
  },
  {
    id: "v6-2",
    label: "6-②迷った時は一旦立ち止まり、周りの声を聴けているか",
  },
  { id: "v6-3", label: "6-③自他の間違いを正す勇気はあるか" },
  {
    id: "v6-4",
    label: "6-④高潔な心を持ち、誠実であることを貫いているか",
  },
];

/** Verbatim Vision (also in data/local/corporate-creed.json). */
export const POC_VISION =
  "進化する情報社会の担い手として、革新的で豊かな未来を創造し続ける";

/** Verbatim Value headings (not daily themes). */
export const POC_VALUE_HEADINGS = [
  "Value１　最高の、もっと先へ",
  "Value２　笑顔も感動も、共に",
  "Value３　時代と共に変化し、前へ",
  "Value４　挑み、楽しみ、共に新しい自分へ",
  "Value５　最後まで、仲間であれ",
  "Value６　妥協なき信念、貫くは正道",
] as const;

/**
 * 新ローテーション第1周（2026-07-29〜08-27）。トシオ実績（ノート貼付）。
 * 21日。テーマは 1-① からカタログ順。煤賀さんが 8/14 と 8/26 の2回。最終は常塚 1-②。
 */
const SHIN_CYCLE_SCHEDULE = [
  { date: "2026-07-29", memberId: "m-amakawa", valueItemId: "v1-1" },
  { date: "2026-07-30", memberId: "m-makishima", valueItemId: "v1-2" },
  { date: "2026-07-31", memberId: "m-kato", valueItemId: "v1-3" },
  { date: "2026-08-03", memberId: "m-shinohara", valueItemId: "v1-4" },
  { date: "2026-08-04", memberId: "m-sakuma", valueItemId: "v2-1" },
  { date: "2026-08-05", memberId: "m-chigira", valueItemId: "v2-2" },
  { date: "2026-08-06", memberId: "m-kobayashi-megumi", valueItemId: "v3-1" },
  { date: "2026-08-07", memberId: "m-arita", valueItemId: "v3-2" },
  { date: "2026-08-10", memberId: "m-tanaka", valueItemId: "v3-3" },
  { date: "2026-08-12", memberId: "m-sakurai", valueItemId: "v4-1" },
  { date: "2026-08-13", memberId: "m-nakajo", valueItemId: "v4-2" },
  { date: "2026-08-14", memberId: "m-susuga", valueItemId: "v4-3" },
  { date: "2026-08-17", memberId: "m-furutaka", valueItemId: "v5-1" },
  { date: "2026-08-18", memberId: "m-takeya", valueItemId: "v5-2" },
  { date: "2026-08-19", memberId: "m-tamada", valueItemId: "v5-3" },
  { date: "2026-08-20", memberId: "m-tateishi", valueItemId: "v6-1" },
  { date: "2026-08-21", memberId: "m-matsumoto", valueItemId: "v6-2" },
  { date: "2026-08-24", memberId: "m-kobayashi-taku", valueItemId: "v6-3" },
  { date: "2026-08-25", memberId: "m-tagawa", valueItemId: "v6-4" },
  { date: "2026-08-26", memberId: "m-susuga", valueItemId: "v1-1" },
  { date: "2026-08-27", memberId: "m-tsunezuka", valueItemId: "v1-2" },
] as const;

/**
 * 本番ローテ（2026-08-28〜09-29）。トシオ実績（本番環境）。
 * 20日・人の一巡。テーマは 5-② からカタログ順（前サイクル最終 1-② の次＝1-③ ではない）。
 * 最終は常塚 5-②。9/19〜23 は土日祝で空ける。
 */
const PROD_CYCLE_SCHEDULE = [
  { date: "2026-08-28", memberId: "m-arita", valueItemId: "v5-2" },
  { date: "2026-08-31", memberId: "m-tanaka", valueItemId: "v5-3" },
  { date: "2026-09-01", memberId: "m-takeya", valueItemId: "v6-1" },
  { date: "2026-09-02", memberId: "m-tamada", valueItemId: "v6-2" },
  { date: "2026-09-03", memberId: "m-tagawa", valueItemId: "v6-3" },
  { date: "2026-09-04", memberId: "m-furutaka", valueItemId: "v6-4" },
  { date: "2026-09-07", memberId: "m-kobayashi-taku", valueItemId: "v1-1" },
  { date: "2026-09-08", memberId: "m-kobayashi-megumi", valueItemId: "v1-2" },
  { date: "2026-09-09", memberId: "m-tateishi", valueItemId: "v1-3" },
  { date: "2026-09-10", memberId: "m-matsumoto", valueItemId: "v1-4" },
  { date: "2026-09-11", memberId: "m-nakajo", valueItemId: "v2-1" },
  { date: "2026-09-14", memberId: "m-susuga", valueItemId: "v2-2" },
  { date: "2026-09-15", memberId: "m-chigira", valueItemId: "v3-1" },
  { date: "2026-09-16", memberId: "m-sakuma", valueItemId: "v3-2" },
  { date: "2026-09-17", memberId: "m-shinohara", valueItemId: "v3-3" },
  { date: "2026-09-18", memberId: "m-kato", valueItemId: "v4-1" },
  { date: "2026-09-24", memberId: "m-sakurai", valueItemId: "v4-2" },
  { date: "2026-09-25", memberId: "m-makishima", valueItemId: "v4-3" },
  { date: "2026-09-28", memberId: "m-amakawa", valueItemId: "v5-1" },
  { date: "2026-09-29", memberId: "m-tsunezuka", valueItemId: "v5-2" },
] as const;

/**
 * 本番ローテ（2026-09-30〜10-28）。トシオ実績。
 * 20日・人の一巡。テーマは 5-③ からカタログ順（前サイクル最終 5-② の次）。
 * 最終は常塚 5-③。10/14 の「小林（恵久）さん」はマスタの小林(恵)さん。
 */
const PROD_CYCLE_2026_09_30 = [
  { date: "2026-09-30", memberId: "m-furutaka", valueItemId: "v5-3" },
  { date: "2026-10-01", memberId: "m-arita", valueItemId: "v6-1" },
  { date: "2026-10-02", memberId: "m-kobayashi-taku", valueItemId: "v6-2" },
  { date: "2026-10-05", memberId: "m-amakawa", valueItemId: "v6-3" },
  { date: "2026-10-06", memberId: "m-tanaka", valueItemId: "v6-4" },
  { date: "2026-10-07", memberId: "m-tagawa", valueItemId: "v1-1" },
  { date: "2026-10-08", memberId: "m-sakurai", valueItemId: "v1-2" },
  { date: "2026-10-09", memberId: "m-chigira", valueItemId: "v1-3" },
  { date: "2026-10-13", memberId: "m-tamada", valueItemId: "v1-4" },
  { date: "2026-10-14", memberId: "m-kobayashi-megumi", valueItemId: "v2-1" },
  { date: "2026-10-15", memberId: "m-makishima", valueItemId: "v2-2" },
  { date: "2026-10-16", memberId: "m-susuga", valueItemId: "v3-1" },
  { date: "2026-10-19", memberId: "m-matsumoto", valueItemId: "v3-2" },
  { date: "2026-10-20", memberId: "m-kato", valueItemId: "v3-3" },
  { date: "2026-10-21", memberId: "m-tateishi", valueItemId: "v4-1" },
  { date: "2026-10-22", memberId: "m-shinohara", valueItemId: "v4-2" },
  { date: "2026-10-23", memberId: "m-nakajo", valueItemId: "v4-3" },
  { date: "2026-10-26", memberId: "m-sakuma", valueItemId: "v5-1" },
  { date: "2026-10-27", memberId: "m-takeya", valueItemId: "v5-2" },
  { date: "2026-10-28", memberId: "m-tsunezuka", valueItemId: "v5-3" },
] as const;

/**
 * 本番ローテ（2026-10-29〜11-27）。トシオ実績。
 * 20日・人の一巡。テーマは 6-① からカタログ順（前サイクル最終 5-③ の次）。
 * 最終は常塚 6-①。11/7 時点では 11/6 まで実績どおり。11/9 以降は設定済みの予定。
 * 10/29 の有田 6-① は 10/01 に続く2度目。9月表が履歴から落ちた状態で組んだため。
 */
const PROD_CYCLE_2026_10_29 = [
  { date: "2026-10-29", memberId: "m-arita", valueItemId: "v6-1" },
  { date: "2026-10-30", memberId: "m-kato", valueItemId: "v6-2" },
  { date: "2026-11-02", memberId: "m-makishima", valueItemId: "v6-3" },
  { date: "2026-11-04", memberId: "m-amakawa", valueItemId: "v6-4" },
  { date: "2026-11-05", memberId: "m-matsumoto", valueItemId: "v1-1" },
  { date: "2026-11-06", memberId: "m-nakajo", valueItemId: "v1-2" },
  { date: "2026-11-09", memberId: "m-kobayashi-taku", valueItemId: "v1-3" },
  { date: "2026-11-10", memberId: "m-takeya", valueItemId: "v1-4" },
  { date: "2026-11-11", memberId: "m-furutaka", valueItemId: "v2-1" },
  { date: "2026-11-12", memberId: "m-sakurai", valueItemId: "v2-2" },
  { date: "2026-11-13", memberId: "m-shinohara", valueItemId: "v3-1" },
  { date: "2026-11-16", memberId: "m-chigira", valueItemId: "v3-2" },
  { date: "2026-11-17", memberId: "m-kobayashi-megumi", valueItemId: "v3-3" },
  { date: "2026-11-18", memberId: "m-tanaka", valueItemId: "v4-1" },
  { date: "2026-11-19", memberId: "m-susuga", valueItemId: "v4-2" },
  { date: "2026-11-20", memberId: "m-tamada", valueItemId: "v4-3" },
  { date: "2026-11-24", memberId: "m-tagawa", valueItemId: "v5-1" },
  { date: "2026-11-25", memberId: "m-sakuma", valueItemId: "v5-2" },
  { date: "2026-11-26", memberId: "m-tateishi", valueItemId: "v5-3" },
  { date: "2026-11-27", memberId: "m-tsunezuka", valueItemId: "v6-1" },
] as const;

/**
 * 本番・現ローテ（2026-11-30〜12-28）。トシオ実績。
 * 21日。テーマは 6-② からカタログ順（前サイクル最終 6-① の次）。人は一巡。
 * 大場さんは初回（12/25・6-②）。最終は常塚 6-③。
 */
const PROD_CYCLE_2026_11_30 = [
  { date: "2026-11-30", memberId: "m-sakurai", valueItemId: "v6-2" },
  { date: "2026-12-01", memberId: "m-susuga", valueItemId: "v6-3" },
  { date: "2026-12-02", memberId: "m-takeya", valueItemId: "v6-4" },
  { date: "2026-12-03", memberId: "m-kobayashi-megumi", valueItemId: "v1-1" },
  { date: "2026-12-04", memberId: "m-arita", valueItemId: "v1-2" },
  { date: "2026-12-07", memberId: "m-makishima", valueItemId: "v1-3" },
  { date: "2026-12-08", memberId: "m-chigira", valueItemId: "v1-4" },
  { date: "2026-12-09", memberId: "m-kobayashi-taku", valueItemId: "v2-1" },
  { date: "2026-12-10", memberId: "m-shinohara", valueItemId: "v2-2" },
  { date: "2026-12-11", memberId: "m-tamada", valueItemId: "v3-1" },
  { date: "2026-12-14", memberId: "m-kato", valueItemId: "v3-2" },
  { date: "2026-12-15", memberId: "m-tateishi", valueItemId: "v3-3" },
  { date: "2026-12-16", memberId: "m-nakajo", valueItemId: "v4-1" },
  { date: "2026-12-17", memberId: "m-amakawa", valueItemId: "v4-2" },
  { date: "2026-12-18", memberId: "m-sakuma", valueItemId: "v4-3" },
  { date: "2026-12-21", memberId: "m-tanaka", valueItemId: "v5-1" },
  { date: "2026-12-22", memberId: "m-furutaka", valueItemId: "v5-2" },
  { date: "2026-12-23", memberId: "m-matsumoto", valueItemId: "v5-3" },
  { date: "2026-12-24", memberId: "m-tagawa", valueItemId: "v6-1" },
  { date: "2026-12-25", memberId: "m-oba", valueItemId: "v6-2" },
  { date: "2026-12-28", memberId: "m-tsunezuka", valueItemId: "v6-3" },
] as const;

function cycleDaysFrom(
  schedule: readonly {
    date: string;
    memberId: string;
    valueItemId: string;
  }[],
) {
  return schedule.map((row) => ({
    date: row.date,
    memberId: row.memberId,
    valueItemId: row.valueItemId,
  }));
}

/**
 * Prior cycles for fair-assign. Older first.
 * 7/29、8/28、9/30、10/29 の実績の次に、本番・現ローテ（11/30〜12/28）を置く。
 * 正本に無い生成結果は実績にしない。現ローテ最終日よりあとの保存は読み込みで残す。
 */
export const POC_HISTORY_CYCLES: RotationCycle[] = [
  {
    id: "cycle-shin-2026-07-29",
    label: "新ローテーション",
    days: cycleDaysFrom(SHIN_CYCLE_SCHEDULE),
  },
  {
    id: "cycle-prod-2026-08-28",
    label: "本番ローテ 2026-08-28〜09-29",
    days: cycleDaysFrom(PROD_CYCLE_SCHEDULE),
  },
  {
    id: "cycle-prod-2026-09-30",
    label: "本番ローテ 2026-09-30〜10-28",
    days: cycleDaysFrom(PROD_CYCLE_2026_09_30),
  },
  {
    id: "cycle-prod-2026-10-29",
    label: "本番ローテ 2026-10-29〜11-27",
    days: cycleDaysFrom(PROD_CYCLE_2026_10_29),
  },
  {
    id: "cycle-prod-2026-11-30",
    label: "本番・現ローテ",
    days: cycleDaysFrom(PROD_CYCLE_2026_11_30),
  },
];

/**
 * Historical sample only (新ローテーション実表の開始付近).
 * PoC の生成起点には使わない — `defaultCycleStartYmd()` を使う.
 */
export const POC_SAMPLE_CYCLE_START = "2026-07-29";
/** @deprecated Use defaultCycleStartYmd() — kept as alias for sample docs */
export const POC_CYCLE_START = POC_SAMPLE_CYCLE_START;
/**
 * Theme slots default = active members (no sit-outs).
 * Themes still walk the catalog and wrap if slots > catalog size.
 */
export const POC_BUSINESS_DAY_COUNT = POC_MEMBERS.filter((m) => m.active).length;
export const POC_COOLDOWN_BUSINESS_DAYS = 7;
/** Soft max gap between a person's assignments (0 = no upper soft limit). */
export const POC_MAX_GAP_BUSINESS_DAYS = 21;

/** Minimum rule: cycle ends with 常塚（新ローテ）＝ツネヅカ（トシオ）. */
export const POC_LAST_ASSIGNEE_MEMBER_ID = "m-tsunezuka";

/** Empty = auto (next after previous cycle last theme). Manual override uses a valueItem id. */
export const POC_THEME_START_VALUE_ITEM_ID = "";

/**
 * Verbatim minimum rule (toschio-provided).
 */
export const ROTATION_MINIMUM_RULE =
  "このローテ表は、土日祝日を除く事、最後はツネヅカ（＝トシオ）で終わる事が最低限のルールです。";
