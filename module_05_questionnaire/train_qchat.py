"""
SPARK – Module 5/6: Questionnaire model training (Q-CHAT-10).

Usage:  python train_qchat.py <path_to_QCHAT_dataset.sav> <output_dir>

Pipeline
  1. Load + clean the SPSS file (drop leaking columns, fix one entry error).
  2. Use the 10 items of the published Q-CHAT-10 short form.
  3. Nested cross-validation for 4 model families:
       outer loop: 5-fold stratified CV repeated 5 times (25 test folds) -> honest performance
       inner loop: 5-fold grid search on the training part only -> hyper-parameters
  4. Compare models with the corrected resampled t-test (Nadeau & Bengio, 2003).
  5. Selection rule (fixed BEFORE looking at results):
       pick the model with the highest mean ROC-AUC; if a more interpretable model is not
       significantly worse (p >= 0.05), pick that one instead.
       Interpretability order: LogisticRegression > RandomForest > XGBoost > SVM.
  6. Refit the chosen model on all data; its hyper-parameters are tuned with log-loss
     (probabilities are shown to parents, so they must be calibrated). Check calibration, save.
"""
import json
import sys
import warnings
from pathlib import Path

import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import pyreadstat
from scipy import stats
from sklearn.calibration import calibration_curve
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (ConfusionMatrixDisplay, RocCurveDisplay, brier_score_loss,
                             confusion_matrix, make_scorer, recall_score, roc_auc_score)
from sklearn.model_selection import (GridSearchCV, RepeatedStratifiedKFold, StratifiedKFold,
                                     cross_val_predict, cross_validate)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
from xgboost import XGBClassifier

warnings.filterwarnings("ignore")
SEED = 42
N_SPLITS, N_REPEATS = 5, 5

# Q-CHAT-10 (Allison et al., 2012) = these 10 items of the Q-CHAT-25
QCHAT10_ITEMS = (1, 2, 5, 6, 9, 10, 15, 17, 19, 25)
FEATURES = [f"qchat{i}recode" for i in QCHAT10_ITEMS]
INTERPRETABILITY = ["LogisticRegression", "RandomForest", "XGBoost", "SVM_RBF"]


def load(path):
    df, _ = pyreadstat.read_sav(path)
    report = {"rows": len(df), "columns": df.shape[1]}
    bad = df["qchat4recode"] > 4                     # one impossible value (11) -> entry error
    report["fixed_entry_errors"] = int(bad.sum())
    df.loc[bad, "qchat4recode"] = np.nan
    df["qchat4recode"] = df["qchat4recode"].fillna(df["qchat4recode"].median())
    report["missing_values_in_features"] = int(df[FEATURES].isna().sum().sum())
    y = (df["group"] == 1).astype(int)              # 1 = ASD, 0 = control (group 7)
    report["class_counts"] = {"ASD": int(y.sum()), "control": int((1 - y).sum())}
    report["age_months_range"] = [int(df.age.min()), int(df.age.max())]
    return df, y, report


def model_grid():
    """Model families and the hyper-parameter grids searched in the inner loop."""
    return {
        "LogisticRegression": (
            Pipeline([("sc", StandardScaler()),
                      ("clf", LogisticRegression(max_iter=5000))]),
            {"clf__C": [0.01, 0.03, 0.1, 0.3, 1, 3, 10]}),
        "RandomForest": (
            RandomForestClassifier(n_estimators=300, random_state=SEED, n_jobs=1),
            {"max_depth": [None, 3, 5], "min_samples_leaf": [1, 3, 5, 10],
             "max_features": ["sqrt", 0.5]}),
        "SVM_RBF": (
            Pipeline([("sc", StandardScaler()),
                      ("clf", SVC(probability=True, random_state=SEED))]),
            {"clf__C": [0.1, 0.3, 1, 3, 10], "clf__gamma": ["scale", 0.01, 0.03, 0.1]}),
        "XGBoost": (
            XGBClassifier(subsample=0.8, colsample_bytree=0.8, eval_metric="logloss",
                          random_state=SEED, n_jobs=1),
            {"max_depth": [1, 2, 3], "learning_rate": [0.03, 0.1],
             "n_estimators": [100, 300]}),
    }


SCORING = {
    "accuracy": "accuracy",
    "precision": "precision",
    "sensitivity": "recall",
    "specificity": make_scorer(recall_score, pos_label=0),
    "f1": "f1",
    "roc_auc": "roc_auc",
}


def corrected_ttest(a, b, n_train, n_test):
    """Nadeau & Bengio corrected resampled t-test for repeated k-fold CV scores."""
    d = np.asarray(a) - np.asarray(b)
    k = len(d)
    var = d.var(ddof=1)
    if var == 0:
        return 0.0, 1.0
    t = d.mean() / np.sqrt((1 / k + n_test / n_train) * var)
    p = 2 * stats.t.sf(abs(t), df=k - 1)
    return float(t), float(p)


def main(sav_path, out_dir):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    df, y, report = load(sav_path)
    X = df[FEATURES]
    outer = RepeatedStratifiedKFold(n_splits=N_SPLITS, n_repeats=N_REPEATS, random_state=SEED)
    inner = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)

    # ---------------- nested CV
    rows, fold_auc = [], {}
    for name, (est, grid) in model_grid().items():
        search = GridSearchCV(est, grid, cv=inner, scoring="roc_auc", n_jobs=-1)
        res = cross_validate(search, X, y, cv=outer, scoring=SCORING, return_estimator=True)
        fold_auc[name] = res["test_roc_auc"]
        chosen = pd.Series([json.dumps(e.best_params_, sort_keys=True)
                            for e in res["estimator"]]).value_counts()
        row = {"model": name}
        for k in SCORING:
            row[k] = round(res[f"test_{k}"].mean(), 3)
            row[k + "_sd"] = round(res[f"test_{k}"].std(), 3)
        row["most_chosen_params"] = chosen.index[0]
        rows.append(row)
        print(f"{name:20s} AUC={row['roc_auc']:.3f}±{row['roc_auc_sd']:.3f} "
              f"acc={row['accuracy']:.3f} prec={row['precision']:.3f} "
              f"sens={row['sensitivity']:.3f} spec={row['specificity']:.3f}")
    results = pd.DataFrame(rows)

    # ---------------- statistical comparison vs the best-AUC model
    n = len(y)
    n_test = n // N_SPLITS
    n_train = n - n_test
    best_auc_model = results.sort_values("roc_auc", ascending=False).iloc[0]["model"]
    pvals = {}
    for name in fold_auc:
        if name == best_auc_model:
            pvals[name] = None
            continue
        _, p = corrected_ttest(fold_auc[best_auc_model], fold_auc[name], n_train, n_test)
        pvals[name] = round(p, 3)
    results["p_vs_best_auc"] = results["model"].map(pvals)
    results.to_csv(out / "cv_results.csv", index=False)

    # ---------------- selection rule
    selected = best_auc_model
    for name in INTERPRETABILITY:
        if name == best_auc_model:
            break
        if pvals[name] is not None and pvals[name] >= 0.05:
            selected = name
            break
    print(f"\nHighest AUC: {best_auc_model}; selected (rule): {selected}")

    # ---------------- final fit: grid search on all data
    # ROC-AUC only measures ranking, so it happily picks heavy regularisation that squeezes
    # all probabilities towards 0.5. Because the app shows the probability itself as the
    # 0-100 severity score, the final hyper-parameters are tuned with log-loss, which
    # rewards well-calibrated probabilities.
    est, grid = model_grid()[selected]
    final_search = GridSearchCV(est, grid, cv=inner, scoring="neg_log_loss", n_jobs=-1).fit(X, y)
    final = final_search.best_estimator_
    best_params = final_search.best_params_

    # out-of-fold predictions of the final configuration (for CM / ROC / calibration)
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)
    oof = cross_val_predict(model_grid()[selected][0].set_params(**best_params), X, y,
                            cv=skf, method="predict_proba")[:, 1]
    pred = (oof >= 0.5).astype(int)
    cm = confusion_matrix(y, pred)
    tn, fp, fn, tp = cm.ravel()

    # threshold table (screening trade-off)
    thr_rows = []
    for t in (0.3, 0.4, 0.5, 0.6, 0.7):
        p_ = (oof >= t).astype(int)
        c = confusion_matrix(y, p_).ravel()
        thr_rows.append({"threshold": t,
                         "sensitivity": round(c[3] / (c[3] + c[2]), 3),
                         "specificity": round(c[0] / (c[0] + c[1]), 3),
                         "precision": round(c[3] / max(c[3] + c[1], 1), 3)})
    pd.DataFrame(thr_rows).to_csv(out / "threshold_table.csv", index=False)

    # ---------------- charts
    fig, ax = plt.subplots(figsize=(8, 4.5))
    r = results.set_index("model").loc[INTERPRETABILITY]
    ax.bar(r.index, r["roc_auc"], yerr=r["roc_auc_sd"], capsize=4,
           color=["#4E8DE3" if m == selected else "#B9CDEB" for m in r.index])
    for i, v in enumerate(r["roc_auc"]):
        ax.text(i, v + 0.045, f"{v:.3f}", ha="center", fontsize=10)
    ax.set_ylim(0.5, 1.05)
    ax.set_ylabel("ROC-AUC (nested 5x5 CV)")
    ax.set_title("Q-CHAT-10 model comparison (dark = selected)")
    fig.tight_layout()
    fig.savefig(out / "model_comparison.png", dpi=150)

    fig, ax = plt.subplots(1, 3, figsize=(15, 4.5))
    ConfusionMatrixDisplay(cm, display_labels=["Control", "ASD"]).plot(
        ax=ax[0], colorbar=False, cmap="Blues")
    ax[0].set_title(f"{selected} – out-of-fold, threshold 0.5")
    RocCurveDisplay.from_predictions(y, oof, ax=ax[1], name=selected)
    ax[1].plot([0, 1], [0, 1], "--", color="grey")
    ax[1].set_title("ROC curve")
    frac_pos, mean_pred = calibration_curve(y, oof, n_bins=6, strategy="quantile")
    ax[2].plot(mean_pred, frac_pos, "o-", label=selected)
    ax[2].plot([0, 1], [0, 1], "--", color="grey", label="perfect")
    ax[2].set_xlabel("Predicted probability of ASD")
    ax[2].set_ylabel("Actual fraction with ASD")
    ax[2].set_title("Calibration")
    ax[2].legend()
    fig.tight_layout()
    fig.savefig(out / "confusion_roc_calibration.png", dpi=150)

    # weights per question (+ = towards ASD)
    if selected == "LogisticRegression":
        sc, clf = final.named_steps["sc"], final.named_steps["clf"]
        weights = dict(zip(FEATURES, (clf.coef_[0]).tolist()))     # per 1 SD of the answer
        linear = {"mean": dict(zip(FEATURES, sc.mean_.tolist())),
                  "scale": dict(zip(FEATURES, sc.scale_.tolist())),
                  "coef": weights, "intercept": float(clf.intercept_[0])}
    else:
        imp = getattr(final, "feature_importances_", np.zeros(len(FEATURES)))
        weights = dict(zip(FEATURES, imp.tolist()))
        linear = None
    fig, ax = plt.subplots(figsize=(8, 5))
    s = pd.Series(weights).sort_values()
    s.index = [i.replace("qchat", "Q").replace("recode", "") for i in s.index]
    s.plot.barh(ax=ax, color="#d1495b")
    ax.set_title("Question weights in the final model (bigger = stronger ASD signal)")
    fig.tight_layout()
    fig.savefig(out / "item_weights.png", dpi=150)

    bundle = {"model": final, "features": FEATURES, "model_name": selected,
              "best_params": best_params, "weights": weights, "linear": linear,
              "control_means": df.loc[y == 0, FEATURES].mean().to_dict(), "threshold": 0.5}
    joblib.dump(bundle, out / "qchat_model.joblib")
    (out / "model_config.json").write_text(json.dumps(
        {"model_name": selected, "best_params": best_params, "features": FEATURES}, indent=2))

    bands = pd.crosstab(pd.cut(oof * 100, [-1, 30, 70, 100], labels=["Low", "Moderate", "High"]),
                        y.map({1: "ASD", 0: "control"}))
    summary_bands = {b: bands.loc[b].to_dict() for b in bands.index}

    summary = {
        **report,
        "features": FEATURES,
        "cv": f"nested: outer {N_SPLITS}-fold x {N_REPEATS} repeats, inner 5-fold grid search",
        "highest_auc_model": best_auc_model,
        "selected_model": selected,
        "selected_best_params": best_params,
        "final_tuning_metric": "neg_log_loss",
        "risk_bands_out_of_fold": summary_bands,
        "final_oof_metrics_threshold_0.5": {
            "accuracy": round((tp + tn) / cm.sum(), 3),
            "precision": round(tp / (tp + fp), 3),
            "sensitivity": round(tp / (tp + fn), 3),
            "specificity": round(tn / (tn + fp), 3),
            "roc_auc": round(roc_auc_score(y, oof), 3),
            "brier_score": round(brier_score_loss(y, oof), 3),
            "confusion_matrix": {"TN": int(tn), "FP": int(fp), "FN": int(fn), "TP": int(tp)},
        },
        "weights": {k: round(v, 3) for k, v in weights.items()},
    }
    (out / "summary.json").write_text(json.dumps(summary, indent=2))
    print(results.drop(columns=[c for c in results.columns if c.endswith("_sd")]).to_string())
    print(pd.DataFrame(thr_rows).to_string(index=False))
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
