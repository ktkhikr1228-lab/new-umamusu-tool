"""Run trainer-guide extraction from an ephemeral GitHub intake folder and prepare PR outputs.

Placement: backend/tools/extract_from_intake.py

Reads intake/<event>/metadata.json and strategy subfolders (1_nige, 2_senkou, 3_sashi, 4_oikomi),
invokes the existing backend/tools/extract_trainer_guide.py for each strategy with images,
merges known skills (matching skill_master.json) into frontend/src/data/race_data.json,
and writes a Markdown PR summary highlighting any unknown_skill rows for review on GitHub.
"""
from __future__ import annotations

import argparse
import csv
import json
import subprocess
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
EXTRACT_SCRIPT = REPO_ROOT / "backend" / "tools" / "extract_trainer_guide.py"
SKILL_MASTER_PATH = REPO_ROOT / "frontend" / "src" / "data" / "skill_master.json"
RACE_DATA_PATH = REPO_ROOT / "frontend" / "src" / "data" / "race_data.json"
EXTRACTED_DIR = REPO_ROOT / "backend" / "data" / "guide_import" / "extracted"

STRATEGY_DIR_MAP = [
    ("1_nige", "逃げ", "nige"),
    ("2_senkou", "先行", "senkou"),
    ("3_sashi", "差し", "sashi"),
    ("4_oikomi", "追込", "oikomi"),
]
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}


def has_images(directory: Path) -> bool:
    if not directory.is_dir():
        return False
    return any(
        p.is_file() and p.suffix.lower() in IMAGE_EXTENSIONS
        for p in directory.rglob("*")
    )


def normalize_skill(name: str) -> str:
    return (name or "").strip().translate(str.maketrans({"〇": "○", "◯": "○"}))


def load_skill_master(path: Path) -> dict[str, str]:
    raw = json.loads(path.read_text(encoding="utf-8-sig"))
    return {normalize_skill(item): item for item in raw if isinstance(item, str) and item.strip()}


def merge_into_race_data(
    race_data: dict[str, Any],
    race: str,
    strategy: str,
    rows: list[dict[str, str]],
    master_map: dict[str, str],
) -> tuple[int, list[dict[str, str]]]:
    """Merge valid skills into race_data without deleting existing entries."""
    race_entry = race_data.setdefault(race, {})
    strat_entry = race_entry.setdefault(
        strategy, {"super_recommended": [], "recommended": []}
    )

    super_list: list[str] = list(strat_entry.get("super_recommended", []))
    rec_list: list[str] = list(strat_entry.get("recommended", []))
    super_set = set(super_list)
    rec_set = set(rec_list)

    added_count = 0
    needs_review: list[dict[str, str]] = []

    for row in rows:
        skill_raw = row.get("skill", "")
        memo = row.get("memo", "")
        tier = row.get("tier", "recommended")
        canonical = master_map.get(normalize_skill(skill_raw))

        if not canonical or "unknown_skill" in memo:
            needs_review.append(row)
            continue

        if tier == "super_recommended":
            if canonical not in super_set:
                super_list.append(canonical)
                super_set.add(canonical)
                added_count += 1
            if canonical in rec_set:
                rec_list = [s for s in rec_list if s != canonical]
                rec_set.discard(canonical)
        else:
            if canonical not in super_set and canonical not in rec_set:
                rec_list.append(canonical)
                rec_set.add(canonical)
                added_count += 1

    strat_entry["super_recommended"] = super_list
    strat_entry["recommended"] = rec_list
    return added_count, needs_review


def build_summary_markdown(
    event: str,
    race: str,
    per_strategy_stats: list[dict[str, Any]],
    all_needs_review: list[dict[str, str]],
) -> str:
    lines = [
        f"## トレーナーガイド自動抽出結果: `{event}` ({race})",
        "",
        "| 脚質 | 抽出行数 | race_data 新規追加 | 要確認 (unknown_skill) |",
        "| --- | ---: | ---: | ---: |",
    ]
    for st in per_strategy_stats:
        lines.append(
            f"| {st['strategy']} | {st['total']} | +{st['added']} | {st['review']} |"
        )
    lines.append("")

    if all_needs_review:
        lines.append("### 要確認スキル（`skill_master.json` 未一致・誤読候補）")
        lines.append("")
        lines.append("| 脚質 | 区分 | 抽出スキル名 | 元画像 | メモ |")
        lines.append("| --- | --- | --- | --- | --- |")
        for row in all_needs_review:
            lines.append(
                f"| {row.get('strategy', '')} | {row.get('tier', '')} | "
                f"`{row.get('skill', '')}` | `{row.get('source_file', '')}` | {row.get('memo', '')} |"
            )
        lines.append("")
        lines.append(
            "上記スキルを確認し、必要であれば GitHub の Web エディタで "
            "`frontend/src/data/race_data.json` を修正してからマージしてください。"
        )
    else:
        lines.append("要確認スキルはありませんでした。差分を確認して問題なければそのままマージできます。")

    lines.append("")
    lines.append("※スクリーンショットを格納した一時ブランチ（`intake/*`）はワークフロー完了時に自動削除されます。")
    return "\n".join(lines) + "\n"


def run(args: argparse.Namespace) -> int:
    intake_root: Path = args.intake_dir
    meta_files = sorted(intake_root.glob("*/metadata.json"))
    if not meta_files:
        raise FileNotFoundError(f"No metadata.json found under {intake_root}")

    meta_path = meta_files[0]
    event_dir = meta_path.parent
    meta = json.loads(meta_path.read_text(encoding="utf-8-sig"))
    event = str(meta["event"]).strip()
    race = str(meta["race"]).strip()

    master_map = load_skill_master(args.skill_master)
    race_data = json.loads(args.race_data.read_text(encoding="utf-8-sig"))

    per_strategy_stats: list[dict[str, Any]] = []
    all_needs_review: list[dict[str, str]] = []
    total_added = 0

    for dir_name, strat_ja, strat_slug in STRATEGY_DIR_MAP:
        strat_dir = event_dir / dir_name
        if not has_images(strat_dir):
            continue

        out_csv = args.csv_output_dir / f"{event}_{strat_slug}.csv"
        out_csv.parent.mkdir(parents=True, exist_ok=True)

        cmd = [
            sys.executable,
            str(EXTRACT_SCRIPT),
            "--input-dir",
            str(strat_dir),
            "--race",
            race,
            "--strategy",
            strat_ja,
            "--output",
            str(out_csv),
            "--model",
            args.model,
            "--delay-seconds",
            str(args.delay_seconds),
            "--skill-master",
            str(args.skill_master),
        ]
        if args.dry_run:
            cmd.append("--dry-run")

        print(f"Running extraction for {strat_ja}: {' '.join(cmd)}")
        subprocess.run(cmd, check=True)

        rows: list[dict[str, str]] = []
        if out_csv.exists():
            with out_csv.open("r", encoding="utf-8-sig", newline="") as f:
                rows = list(csv.DictReader(f))

        added, review_rows = merge_into_race_data(race_data, race, strat_ja, rows, master_map)
        total_added += added
        all_needs_review.extend(review_rows)
        per_strategy_stats.append(
            {
                "strategy": strat_ja,
                "total": len(rows),
                "added": added,
                "review": len(review_rows),
            }
        )

    if not args.dry_run:
        args.race_data.write_text(
            json.dumps(race_data, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )

    summary_md = build_summary_markdown(event, race, per_strategy_stats, all_needs_review)
    if args.summary_output:
        args.summary_output.parent.mkdir(parents=True, exist_ok=True)
        args.summary_output.write_text(summary_md, encoding="utf-8")

    if args.github_output:
        with args.github_output.open("a", encoding="utf-8") as gh:
            gh.write(f"event={event}\n")
            gh.write(f"race={race}\n")
            gh.write(f"added={total_added}\n")
            gh.write(f"review_count={len(all_needs_review)}\n")

    print(summary_md)
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Extract guide skills from ephemeral intake branch.")
    p.add_argument("--intake-dir", required=True, type=Path, help="Path to intake/ directory.")
    p.add_argument("--race-data", type=Path, default=RACE_DATA_PATH)
    p.add_argument("--skill-master", type=Path, default=SKILL_MASTER_PATH)
    p.add_argument("--csv-output-dir", type=Path, default=EXTRACTED_DIR)
    p.add_argument("--model", default="gemini-2.5-flash")
    p.add_argument("--delay-seconds", type=float, default=5.0)
    p.add_argument("--summary-output", type=Path)
    p.add_argument("--github-output", type=Path)
    p.add_argument("--dry-run", action="store_true")
    return p


if __name__ == "__main__":
    raise SystemExit(run(build_parser().parse_args()))
