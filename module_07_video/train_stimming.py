"""
Step 3 – train and compare repetitive-movement (stimming) classifiers.

Classes: none / armflapping / headbanging / spinning   (2-second windows of body keypoints)

Models compared
  * Logistic Regression, Random Forest, SVM (RBF), XGBoost – on 95 hand-crafted movement
    features per window (amplitude, speed, dominant frequency, 1.5-7 Hz energy, ...)
  * 1-D CNN (deep learning) – on the raw normalised keypoint signals (14 channels x 30 frames)

Evaluation: 5-fold StratifiedGroupKFold, grouped by VIDEO – windows from the same video are
never split between training and test (otherwise neighbouring, almost identical windows would
leak and inflate the scores). Hyper-parameters are tuned inside each training fold (nested CV).
Selection rule (same as the questionnaire module): highest macro-F1, unless a simpler model is
not significantly worse (corrected resampled t-test, Nadeau & Bengio 2003).

Usage:
    python module_07_video/train_stimming.py
Output:
    backend/video/models/stimming_model.joblib  (used by the app)
    module_07_video/results/  cv_results.csv, summary.json, model_comparison.png, confusion_matrix.png
"""
import argparse
import csv
import json
import sys
import time
from pathlib import Path

import joblib
import numpy as np
from scipy import stats
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (accuracy_score, balanced_accuracy_score, classification_report,
                             confusion_matrix, f1_score, roc_auc_score)
from sklearn.model_selection import GridSearchCV, StratifiedGroupKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
from sklearn.utils.class_weight import compute_sample_weight

HERE = Path(__file__).resolve().parent
BACKEND = HERE.parent / "backend"
sys.path.insert(0, str(BACKEND))

from video.pose_features import (CLASSES, FPS, KP_CONF, LSHO, RSHO, STRIDE, WINDOW,  # noqa: E402
                                 EMB_STRIDE, SIGNAL_NAMES, StimCNN, feature_names, make_windows,
                                 nearest_embedding, window_features, window_signals)

SEED = 42
SIMPLICITY = ["LogisticRegression", "RandomForest", "XGBoost", "SVM_RBF", "CNN_1D"]


# ----------------------------------------------------------------------------- dataset
def load_annotations(path):
    ann = {}
    if Path(path).exists():
        with open(path) as f:
            for r in csv.DictReader(f):
                ann.setdefault(r["video_id"], []).append((float(r["start"]), float(r["end"]), r["category"]))
    return ann


def build_windows(kp_dir, ann, min_overlap=0.6, margin=0.5):
    X_feat, X_sig, y, groups, starts, segids = [], [], [], [], [], []
    files = sorted(Path(kp_dir).glob("*.npz"))
    if not files:
        sys.exit(f"No keypoint files in {kp_dir}. Run extract_keypoints.py first.")
    for f in files:
        d = np.load(f, allow_pickle=True)
        times, kps, source = d["times"], d["kps"], str(d["source"])
        vid = f.stem
        segs = ann.get(vid, [])
        if source == "ssbd" and not segs:
            continue
        for s in make_windows(len(kps), WINDOW, STRIDE):
            w = kps[s:s + WINDOW]
            if (w[:, [LSHO, RSHO], 2].min(axis=1) >= KP_CONF).mean() < 0.5:
                continue                                    # child not visible enough
            if source == "ssbd":
                t0, t1 = times[s], times[s + WINDOW - 1]
                label = None
                near = False
                seg = ""
                for si, (a, b, c) in enumerate(segs):
                    ov = max(0.0, min(t1, b) - max(t0, a)) / max(t1 - t0, 1e-6)
                    if ov >= min_overlap:
                        label = c
                        seg = f"{vid}#{si}"
                    if t1 > a - margin and t0 < b + margin:
                        near = True
                if label is None:
                    if near:
                        continue                            # partly inside a behaviour: ambiguous
                    label = "none"
            else:
                label = source
                seg = f"{vid}#clip" if source != "none" else ""
            X_feat.append(window_features(w, FPS))
            X_sig.append(window_signals(w))
            y.append(CLASSES.index(label))
            groups.append(vid)
            starts.append(s)
            segids.append(seg)
    return (np.array(X_feat), np.array(X_sig), np.array(y), np.array(groups),
            np.array(starts), np.array(segids))


def load_video_features(emb_dir, groups, starts):
    """Pretrained-network embedding for every window (nearest clip). Returns (X, mask of windows found)."""
    X = np.zeros((len(groups), 512), dtype=np.float32)
    mask = np.zeros(len(groups), dtype=bool)
    for vid in np.unique(groups):
        f = Path(emb_dir) / f"{vid}.npz"
        if not f.exists():
            continue
        d = np.load(f)
        idx = np.where(groups == vid)[0]
        X[idx] = nearest_embedding(starts[idx], d["starts"], d["emb"])
        mask[idx] = True
    return X, mask


# ----------------------------------------------------------------------------- models
def classical_models():
    import xgboost as xgb
    return {
        "LogisticRegression": (Pipeline([("sc", StandardScaler()),
                                         ("clf", LogisticRegression(max_iter=3000, class_weight="balanced"))]),
                               {"clf__C": [0.03, 0.3, 3]}),
        "RandomForest": (RandomForestClassifier(n_estimators=300, class_weight="balanced_subsample",
                                                random_state=SEED, n_jobs=-1),
                         {"max_depth": [None, 10], "min_samples_leaf": [1, 5]}),
        "SVM_RBF": (Pipeline([("sc", StandardScaler()),
                              ("clf", SVC(probability=True, class_weight="balanced", random_state=SEED))]),
                    {"clf__C": [1, 10], "clf__gamma": ["scale", 0.01]}),
        "XGBoost": (xgb.XGBClassifier(n_estimators=300, subsample=0.8, colsample_bytree=0.8,
                                      eval_metric="mlogloss", random_state=SEED, n_jobs=-1),
                    {"max_depth": [3, 5], "learning_rate": [0.05, 0.15]}),
    }


def fit_classical(name, base, grid, X, y, g):
    inner = StratifiedGroupKFold(n_splits=3, shuffle=True, random_state=SEED)
    gs = GridSearchCV(base, grid, scoring="f1_macro", cv=inner, n_jobs=1)
    fit_params = {}
    if name == "XGBoost":
        fit_params = {"sample_weight": compute_sample_weight("balanced", y)}
    gs.fit(X, y, groups=g, **fit_params)
    return gs.best_estimator_, gs.best_params_


def train_cnn(X, y, epochs=40, seed=SEED):
    import torch
    torch.manual_seed(seed)
    np.random.seed(seed)
    mean = X.mean(axis=(0, 2))
    std = X.std(axis=(0, 2)) + 1e-6
    Xn = (X - mean[None, :, None]) / std[None, :, None]
    model = StimCNN(X.shape[1], len(CLASSES))
    counts = np.bincount(y, minlength=len(CLASSES)).astype(float)
    weights = torch.tensor(counts.sum() / np.maximum(counts, 1) / len(CLASSES), dtype=torch.float32)
    loss_fn = torch.nn.CrossEntropyLoss(weight=weights)
    opt = torch.optim.AdamW(model.parameters(), lr=2e-3, weight_decay=1e-3)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, epochs)
    Xt, yt = torch.tensor(Xn, dtype=torch.float32), torch.tensor(y)
    for _ in range(epochs):
        model.train()
        perm = torch.randperm(len(Xt))
        for i in range(0, len(Xt), 64):
            idx = perm[i:i + 64]
            xb = Xt[idx]
            xb = xb * (1 + 0.1 * torch.randn(len(idx), 1, 1)) + 0.02 * torch.randn_like(xb)  # augmentation
            opt.zero_grad()
            loss_fn(model(xb), yt[idx]).backward()
            opt.step()
        sched.step()
    model.eval()
    return model, mean.astype(np.float32), std.astype(np.float32)


def cnn_proba(model, mean, std, X):
    import torch
    Xn = (X - mean[None, :, None]) / std[None, :, None]
    with torch.no_grad():
        return torch.softmax(model(torch.tensor(Xn, dtype=torch.float32)), 1).numpy()


def scores(y, proba):
    pred = proba.argmax(1)
    present = np.unique(y)
    try:
        auc = roc_auc_score(y, proba[:, present] / proba[:, present].sum(1, keepdims=True),
                            multi_class="ovr", labels=present, average="macro") if len(present) > 2 else np.nan
    except ValueError:
        auc = np.nan
    return {"macro_f1": f1_score(y, pred, average="macro", labels=present, zero_division=0),
            "accuracy": accuracy_score(y, pred),
            "balanced_accuracy": balanced_accuracy_score(y, pred),
            "macro_auc": auc}


def corrected_ttest(a, b, n_train, n_test):
    """Nadeau & Bengio corrected resampled t-test for k-fold scores."""
    d = np.array(a) - np.array(b)
    k = len(d)
    var = d.var(ddof=1)
    if var == 0:
        return 1.0
    t = d.mean() / np.sqrt((1 / k + n_test / n_train) * var)
    return float(2 * stats.t.sf(abs(t), k - 1))


# ----------------------------------------------------------------------------- main
def evaluate(name, X, y, g, splits, models, cnn_X=None, cnn_epochs=40, verbose=True):
    """Outer-CV evaluation of one model on one feature matrix. Returns fold scores, oof probs, params."""
    oof = np.zeros((len(y), len(CLASSES)))
    fold_scores, params = [], []
    for k, (tr, te) in enumerate(splits, 1):
        t0 = time.time()
        if name == "CNN_1D":
            cnn, mean, std = train_cnn(cnn_X[tr], y[tr], cnn_epochs)
            p = cnn_proba(cnn, mean, std, cnn_X[te])
        else:
            base, grid = models[name]
            est, bp = fit_classical(name, base, grid, X[tr], y[tr], g[tr])
            p = np.zeros((len(te), len(CLASSES)))
            p[:, est.classes_] = est.predict_proba(X[te])
            params.append(bp)
        oof[te] = p
        fold_scores.append(scores(y[te], p))
        if verbose:
            print(f"  fold {k}: macro-F1 {fold_scores[-1]['macro_f1']:.3f}  ({time.time() - t0:.0f}s)")
    return fold_scores, oof, params


def segment_scores(oof, y, segids):
    """Clip-level evaluation (how most SSBD papers report): every annotated behaviour segment is
    classified by averaging the window probabilities inside it and taking the most likely
    behaviour (none excluded). Also reports how many segments were detected at all."""
    beh = [CLASSES.index(c) for c in CLASSES if c != "none"]
    true, pred, detected = [], [], []
    for sid in np.unique(segids[segids != ""]):
        idx = segids == sid
        p = oof[idx].mean(0)
        true.append(int(np.bincount(y[idx]).argmax()))
        pred.append(beh[int(np.argmax(p[beh]))])
        detected.append(p[CLASSES.index("none")] < 0.5)
    true, pred = np.array(true), np.array(pred)
    if len(true) == 0:
        return None
    labels = sorted(set(true))
    return {"segments": int(len(true)),
            "accuracy": float(accuracy_score(true, pred)),
            "macro_f1": float(f1_score(true, pred, average="macro", labels=labels, zero_division=0)),
            "detected_percent": float(100 * np.mean(detected)),
            "confusion_matrix": confusion_matrix(true, pred, labels=beh).tolist(),
            "labels": [CLASSES[b] for b in beh]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--keypoints", default=str(HERE / "data" / "keypoints"))
    ap.add_argument("--embeddings", default=str(HERE / "data" / "embeddings"))
    ap.add_argument("--annotations", default=str(HERE / "data" / "ssbd_annotations.csv"))
    ap.add_argument("--results", default=str(HERE / "results"))
    ap.add_argument("--model_out", default=str(BACKEND / "video" / "models" / "stimming_model.joblib"))
    ap.add_argument("--features", choices=["auto", "pose", "fusion"], default="auto",
                    help="fusion = pose features + pretrained video-network features")
    ap.add_argument("--folds", type=int, default=5)
    ap.add_argument("--cnn_epochs", type=int, default=40)
    args = ap.parse_args()
    res_dir = Path(args.results)
    res_dir.mkdir(parents=True, exist_ok=True)

    Xf, Xs, y, g, starts, segids = build_windows(args.keypoints, load_annotations(args.annotations))
    if len(y) == 0:
        sys.exit("No training windows found. Check that the keypoint files match the video ids in "
                 "ssbd_annotations.csv and that the child is visible in the videos.")

    feature_set = args.features
    if feature_set == "auto":
        feature_set = "fusion" if any(Path(args.embeddings).glob("*.npz")) else "pose"
    Xv = None
    if feature_set == "fusion":
        Xv, mask = load_video_features(args.embeddings, g, starts)
        if mask.sum() == 0:
            sys.exit("No embeddings found – run extract_clip_embeddings.py first, or use --features pose.")
        if (~mask).any():
            print(f"{(~mask).sum()} windows without video features are left out.")
        Xf, Xs, y, g, starts, segids, Xv = (a[mask] for a in (Xf, Xs, y, g, starts, segids, Xv))
    sets = {"pose": Xf}
    if Xv is not None:
        sets["video"] = Xv
        sets["fusion"] = np.hstack([Xf, Xv])
    X_main = sets[feature_set]

    counts = {CLASSES[i]: int((y == i).sum()) for i in range(len(CLASSES))}
    print(f"{len(y)} windows from {len(set(g))} videos: {counts}")
    print(f"Feature set: {feature_set} ({X_main.shape[1]} features per window)")
    missing = [c for c, n in counts.items() if n == 0]
    if missing:
        print(f"WARNING: no windows for {missing} – those classes cannot be learned.")

    outer = StratifiedGroupKFold(n_splits=args.folds, shuffle=True, random_state=SEED)
    splits = list(outer.split(X_main, y, g))
    models = classical_models()
    fold_scores, oof, best_params = {}, {}, {}

    for name in list(models) + ["CNN_1D"]:
        label = name if name == "CNN_1D" else f"{name} [{feature_set}]"
        print(f"\n{label}")
        fs, o, bp = evaluate(name, X_main, y, g, splits, models, Xs, args.cnn_epochs)
        fold_scores[name], oof[name], best_params[name] = fs, o, bp

    # ---- summary + selection
    def summarise(fs):
        return {k: float(np.nanmean([f[k] for f in fs])) for k in fs[0]}
    mean_s = {m: summarise(v) for m, v in fold_scores.items()}
    sd_f1 = {m: float(np.std([f["macro_f1"] for f in v])) for m, v in fold_scores.items()}
    top = max(mean_s, key=lambda m: mean_s[m]["macro_f1"])
    n_te = len(y) / len(splits)
    n_tr = len(y) - n_te
    pvals = {m: (None if m == top else corrected_ttest([f["macro_f1"] for f in fold_scores[top]],
                                                         [f["macro_f1"] for f in fold_scores[m]], n_tr, n_te))
             for m in fold_scores}
    selected = top
    for m in SIMPLICITY:                       # simplest model that is not significantly worse
        if m == top or (pvals[m] is not None and pvals[m] > 0.05):
            selected = m
            break

    # ---- ablation: the selected classical model on each feature set
    ablation = {}
    if len(sets) > 1 and selected != "CNN_1D":
        for fs_name, X in sets.items():
            if fs_name == feature_set:
                ablation[fs_name] = {"macro_f1": mean_s[selected]["macro_f1"], "sd": sd_f1[selected],
                                     "accuracy": mean_s[selected]["accuracy"],
                                     "segment": segment_scores(oof[selected], y, segids)}
                continue
            print(f"\nAblation: {selected} [{fs_name}]")
            fs, o, _ = evaluate(selected, X, y, g, splits, models, verbose=True)
            ablation[fs_name] = {"macro_f1": summarise(fs)["macro_f1"],
                                 "sd": float(np.std([f["macro_f1"] for f in fs])),
                                 "accuracy": summarise(fs)["accuracy"],
                                 "segment": segment_scores(o, y, segids)}

    print("\n=== Window level (2-s windows, 4 classes incl. none) ===")
    print("Model             macro-F1        accuracy  bal.acc  AUC    p vs best")
    for m in fold_scores:
        s = mean_s[m]
        p = "-" if pvals[m] is None else f"{pvals[m]:.3f}"
        print(f"{m:17s} {s['macro_f1']:.3f} ± {sd_f1[m]:.3f}   {s['accuracy']:.3f}     "
              f"{s['balanced_accuracy']:.3f}    {s['macro_auc']:.3f}  {p}")
    print(f"Highest macro-F1: {top}   ->   selected: {selected}")

    seg = segment_scores(oof[selected], y, segids)
    if seg:
        print(f"\n=== Clip level ({seg['segments']} annotated behaviour segments, 3 classes) ===")
        print(f"{selected}: accuracy {seg['accuracy']:.3f}, macro-F1 {seg['macro_f1']:.3f}, "
              f"detected as a behaviour {seg['detected_percent']:.0f}%")
    if ablation:
        print("\n=== Ablation (" + selected + ") ===")
        print("Features   window macro-F1   clip accuracy")
        for k, v in ablation.items():
            ca = v["segment"]["accuracy"] if v["segment"] else float("nan")
            print(f"{k:9s}  {v['macro_f1']:.3f} ± {v['sd']:.3f}     {ca:.3f}")

    with open(res_dir / "cv_results.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["model", "features", "fold", "macro_f1", "accuracy", "balanced_accuracy", "macro_auc"])
        for m, v in fold_scores.items():
            for i, s in enumerate(v, 1):
                w.writerow([m, "pose_signals" if m == "CNN_1D" else feature_set, i, s["macro_f1"],
                            s["accuracy"], s["balanced_accuracy"], s["macro_auc"]])

    pred = oof[selected].argmax(1)
    present = sorted(set(y))
    report = classification_report(y, pred, labels=present, target_names=[CLASSES[i] for i in present],
                                   output_dict=True, zero_division=0)
    cm = confusion_matrix(y, pred, labels=list(range(len(CLASSES))))

    # ---- final model on all data
    print(f"\nTraining final {selected} on all {len(y)} windows ...")
    used = "pose_signals" if selected == "CNN_1D" else feature_set
    bundle = {"classes": CLASSES, "window": WINDOW, "stride": STRIDE, "fps": FPS,
              "emb_stride": EMB_STRIDE, "feature_set": "pose" if selected == "CNN_1D" else feature_set,
              "model_name": f"{selected} on {used} features (trained on SSBD, window macro-F1 "
                            f"{mean_s[selected]['macro_f1']:.2f})",
              "feature_names": feature_names(), "signal_names": SIGNAL_NAMES}
    if selected == "CNN_1D":
        cnn, mean, std = train_cnn(Xs, y, args.cnn_epochs)
        bundle.update(type="cnn", state_dict={k: v.cpu() for k, v in cnn.state_dict().items()},
                      mean=mean, std=std)
    else:
        base, grid = models[selected]
        est, bp = fit_classical(selected, base, grid, X_main, y, g)
        if list(est.classes_) != list(range(len(CLASSES))):
            sys.exit("Every class needs at least some windows to train the final model.")
        bundle.update(type="sklearn", model=est, best_params=bp)
    Path(args.model_out).parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(bundle, args.model_out)
    print("Saved", args.model_out)

    summary = {"windows": len(y), "videos": len(set(g)), "class_counts": counts,
               "feature_set": feature_set, "n_features": int(X_main.shape[1]),
               "cv": f"{len(splits)}-fold StratifiedGroupKFold by video, inner 3-fold grid search",
               "results": {m: {**{k: round(v, 3) for k, v in mean_s[m].items()},
                               "macro_f1_sd": round(sd_f1[m], 3),
                               "p_vs_best": None if pvals[m] is None else round(pvals[m], 3)}
                           for m in mean_s},
               "highest_macro_f1": top, "selected_model": selected,
               "clip_level": seg, "ablation": ablation,
               "per_class_out_of_fold": {k: {kk: round(vv, 3) for kk, vv in v.items()}
                                         if isinstance(v, dict) else round(v, 3) for k, v in report.items()},
               "confusion_matrix": {"labels": CLASSES, "matrix": cm.tolist()},
               "best_params_per_fold": {m: [{k: str(v) for k, v in bp.items()} for bp in b]
                                        for m, b in best_params.items()}}
    (res_dir / "summary.json").write_text(json.dumps(summary, indent=2, default=float))
    plots(mean_s, sd_f1, selected, cm, res_dir, ablation)
    print(f"Results written to {res_dir}")


def plots(mean_s, sd_f1, selected, cm, res_dir, ablation=None):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    names = list(mean_s)
    fig, ax = plt.subplots(figsize=(7, 3.6))
    vals = [mean_s[m]["macro_f1"] for m in names]
    colors = ["#4E8DE3" if m == selected else "#B9C9DE" for m in names]
    ax.bar(names, vals, yerr=[sd_f1[m] for m in names], color=colors, capsize=4)
    for i, v in enumerate(vals):
        ax.text(i, v + 0.02, f"{v:.2f}", ha="center", fontsize=9)
    ax.set_ylim(0, 1.05)
    ax.set_ylabel("Macro-F1 (grouped 5-fold CV)")
    ax.set_title("Repetitive-movement classifiers")
    ax.spines[["top", "right"]].set_visible(False)
    plt.xticks(rotation=15)
    plt.tight_layout()
    plt.savefig(res_dir / "model_comparison.png", dpi=150)
    plt.close()

    fig, ax = plt.subplots(figsize=(4.8, 4.2))
    norm = cm / np.maximum(cm.sum(1, keepdims=True), 1)
    ax.imshow(norm, cmap="Blues", vmin=0, vmax=1)
    ax.set_xticks(range(len(CLASSES)), CLASSES, rotation=30)
    ax.set_yticks(range(len(CLASSES)), CLASSES)
    for i in range(len(CLASSES)):
        for j in range(len(CLASSES)):
            ax.text(j, i, f"{cm[i, j]}\n{norm[i, j]:.0%}", ha="center", va="center", fontsize=8,
                    color="white" if norm[i, j] > 0.5 else "#243B67")
    ax.set_xlabel("Predicted")
    ax.set_ylabel("True")
    ax.set_title(f"Out-of-fold confusion matrix – {selected}")
    plt.tight_layout()
    plt.savefig(res_dir / "confusion_matrix.png", dpi=150)
    plt.close()

    if ablation:
        names = list(ablation)
        fig, ax = plt.subplots(figsize=(5.5, 3.4))
        vals = [ablation[n]["macro_f1"] for n in names]
        ax.bar(names, vals, yerr=[ablation[n]["sd"] for n in names], capsize=4,
               color=["#4E8DE3" if n == "fusion" else "#B9C9DE" for n in names])
        for i, v in enumerate(vals):
            ax.text(i, v + 0.02, f"{v:.2f}", ha="center", fontsize=9)
        ax.set_ylim(0, 1.05)
        ax.set_ylabel("Window macro-F1")
        ax.set_title(f"Ablation – {selected}: pose vs video vs fusion")
        ax.spines[["top", "right"]].set_visible(False)
        plt.tight_layout()
        plt.savefig(res_dir / "ablation.png", dpi=150)
        plt.close()


if __name__ == "__main__":
    main()
