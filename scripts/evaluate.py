"""
Project intent model training and evaluation.
Runs stratified cross-validation through the runtime intent detector and prints accuracy,
per-intent precision/recall/F1, confusion matrix, and warns if any intent has < 10 examples.
Usage: python scripts/evaluate.py <project_code> or python scripts/evaluate.py --all-local
"""
import argparse
from collections import Counter
from pathlib import Path
import sys
import warnings

# Suppress sklearn convergence/undetermined metric warnings during CV
warnings.filterwarnings("ignore")

root_dir = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(root_dir / "python"))

from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
from sklearn.model_selection import StratifiedKFold

from nlp.intent_detector import detect_intent, normalize_intent_example
from nlp.entity_extractor import extract_entities
from nlp.preprocessing import preprocess_text
from nlp.profile_loader import build_profile_context, load_profile
from nlp.profile_models import ProjectProfile


def evaluate_project(ctx):
    profile = ctx.profile

    print("=" * 70)
    print(f"  Evaluating Intent Model for Project: {profile.project_code}")
    print("=" * 70)

    # 1. Inspect example counts and issue warnings if < 10
    has_low_count = False
    for it in profile.intents:
        cnt = len(it.examples)
        if cnt < 10:
            print(f"⚠️  WARNING: Intent '{it.name}' has only {cnt} examples (< 10 recommended).")
            has_low_count = True
    if not has_low_count:
        print("✅ All intents have >= 10 examples.")

    labels_by_example: dict[str, str] = {}
    for it in profile.intents:
        for ex in it.examples:
            norm_ex = normalize_intent_example(ex)
            if not norm_ex:
                continue
            if norm_ex in labels_by_example and labels_by_example[norm_ex] != it.name:
                raise SystemExit("Evaluation requires consistent labels for duplicate examples.")
            labels_by_example[norm_ex] = it.name

    X = list(labels_by_example)
    y = list(labels_by_example.values())
    counts = Counter(y)
    if len(counts) < 2 or min(counts.values()) < 2:
        raise SystemExit("Evaluation requires at least two intents with two distinct examples each.")
    n_splits = min(5, min(counts.values()))

    print(f"\nRunning {n_splits}-Fold Stratified Cross-Validation on {len(X)} examples across {len(counts)} intents...")

    cv = StratifiedKFold(n_splits=n_splits, shuffle=True, random_state=42)
    y_pred = ["Unknown"] * len(X)
    for train_indices, test_indices in cv.split(X, y):
        training = {intent.name: [] for intent in profile.intents}
        for index in train_indices:
            training[y[index]].append(X[index])
        fold_intents = [
            intent.model_copy(update={"examples": training[intent.name]})
            for intent in profile.intents
        ]
        fold = build_profile_context(profile.model_copy(update={"intents": fold_intents}))
        for index in test_indices:
            question = X[index]
            normalized = preprocess_text(question, profile.normalization_lexicon, fold.symspell, fold.vocabulary)
            entities = extract_entities(question, normalized, fold.profile)
            y_pred[index] = detect_intent(
                normalized, question, entities, fold.profile, fold.intent_model
            ).intent_name

    acc = accuracy_score(y, y_pred)
    print("\n" + "=" * 70)
    print(f"  Runtime intent accuracy (cross-validation): {acc * 100:.2f}%")
    print("=" * 70)

    labels = sorted(set(y) | set(y_pred))
    print("\nPer-Intent Precision, Recall, and F1-Score:")
    print("-" * 70)
    print(classification_report(y, y_pred, labels=labels, zero_division=0))

    print("\nConfusion Matrix:")
    print("-" * 70)
    cm = confusion_matrix(y, y_pred, labels=labels)
    # Print header
    header_indices = "  ".join(f"{i:>3}" for i in range(len(labels)))
    print(f"{'':>25} | {header_indices}")
    print("-" * (28 + len(header_indices)))
    for idx, (label, row) in enumerate(zip(labels, cm)):
        row_str = "  ".join(f"{val:>3}" for val in row)
        print(f"[{idx:>2}] {label:>20} | {row_str}")

    print("\nLegend:")
    for idx, label in enumerate(labels):
        print(f"  [{idx:>2}] {label}")

    print("=" * 70)
    print(f"Evaluation complete for '{profile.project_code}'.\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train and evaluate project intent models.")
    selection = parser.add_mutually_exclusive_group()
    selection.add_argument("project_code", nargs="?")
    selection.add_argument("--all-local", action="store_true", help="Use every JSON file in profiles/.")
    args = parser.parse_args()
    if args.all_local:
        profiles = sorted((root_dir / "profiles").glob("*.json"))
        if not profiles:
            parser.error("No local profiles found.")
        for path in profiles:
            profile = ProjectProfile.model_validate_json(path.read_text(encoding="utf-8"))
            ctx = build_profile_context(profile)
            if ctx.intent_model.pipeline is None:
                parser.error(f"Could not fit an intent classifier for {profile.project_code}.")
            print(f"Fitted {profile.project_code} on {len(ctx.intent_model.exact_map)} distinct labeled examples.")
            evaluate_project(ctx)
    else:
        evaluate_project(load_profile(args.project_code or "protect"))
