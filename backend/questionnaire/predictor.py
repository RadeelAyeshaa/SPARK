"""
SPARK – Module 5 (Questionnaire Processing) + questionnaire part of Module 6 (AI Prediction).

Takes the 10 Q-CHAT-10 answers (each scored 0-4), returns:
  - ASD risk probability and a 0-100 severity score
  - severity level (Low / Moderate / High) and risk category (Low Risk / Monitor / Refer)
  - model confidence and an "ambiguous case" flag
  - social / communication / behaviour sub-scores
  - top 3 contributing answers with plain-language explanations (linear SHAP)
"""
import json
import logging
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

logger = logging.getLogger(__name__)

HERE = Path(__file__).resolve().parent
MODEL_PATH = HERE / "qchat_model.joblib"
QUESTIONS_PATH = HERE / "questions.json"
CONFIG_PATH = HERE / "model_config.json"
DATASET_PATH = HERE.parent.parent / "module_05_questionnaire" / "data" / "QCHAT_dataset.sav"

DISCLAIMER = ("This tool is for screening purposes only and does not provide a clinical "
              "diagnosis. Please consult a qualified healthcare professional for medical advice.")


def _retrain(features):
    """Fallback if the saved model can't be loaded (e.g. different scikit-learn version):
    rebuild the same model with the saved hyper-parameters (model_config.json)."""
    import pyreadstat
    from sklearn.linear_model import LogisticRegression
    from sklearn.pipeline import Pipeline
    from sklearn.preprocessing import StandardScaler

    cfg = json.loads(CONFIG_PATH.read_text()) if CONFIG_PATH.exists() else {}
    c = cfg.get("best_params", {}).get("clf__C", 0.1)
    df, _ = pyreadstat.read_sav(str(DATASET_PATH))
    y = (df["group"] == 1).astype(int)
    model = Pipeline([("sc", StandardScaler()),
                      ("clf", LogisticRegression(C=c, max_iter=5000))]).fit(df[features], y)
    sc, clf = model.named_steps["sc"], model.named_steps["clf"]
    bundle = {"model": model, "features": features, "model_name": "LogisticRegression",
              "best_params": {"clf__C": c},
              "weights": dict(zip(features, clf.coef_[0].tolist())),
              "linear": {"mean": dict(zip(features, sc.mean_.tolist())),
                         "scale": dict(zip(features, sc.scale_.tolist())),
                         "coef": dict(zip(features, clf.coef_[0].tolist())),
                         "intercept": float(clf.intercept_[0])},
              "control_means": df.loc[y == 0, features].mean().to_dict(), "threshold": 0.5}
    try:
        joblib.dump(bundle, MODEL_PATH)
    except OSError:
        pass
    return bundle


class QuestionnairePredictor:
    def __init__(self):
        self.questions = json.loads(QUESTIONS_PATH.read_text(encoding="utf-8"))
        self.by_key = {q["feature_key"]: q for q in self.questions}
        features = [q["feature_key"] for q in self.questions]
        try:
            self.bundle = joblib.load(MODEL_PATH)
        except Exception as e:  # version mismatch etc.
            logger.warning("Saved model could not be loaded (%s) – retraining from dataset", e)
            self.bundle = _retrain(features)
        self.model = self.bundle["model"]
        self.features = self.bundle["features"]
        self.linear = self.bundle.get("linear")
        self.explainer = None
        if self.linear is None:          # tree models -> SHAP TreeExplainer
            try:
                import shap
                self.explainer = shap.TreeExplainer(self.model)
            except Exception as e:
                logger.warning("SHAP unavailable (%s) – using importance-based explanations", e)

    # ------------------------------------------------------------------ helpers
    def _contributions(self, x: pd.DataFrame) -> np.ndarray:
        """Per-question contribution towards ASD risk (positive = increases risk).
        Logistic regression: exact linear SHAP value in log-odds = coef * standardised answer
        (how far this answer is from the average child, times the question's weight)."""
        if self.linear is not None:
            lin = self.linear
            return np.array([lin["coef"][f] * (x.iloc[0][f] - lin["mean"][f]) / lin["scale"][f]
                             for f in self.features])
        if self.explainer is not None:
            sv = self.explainer.shap_values(x)
            sv = np.asarray(sv)
            if sv.ndim == 3:            # (n, features, classes)
                sv = sv[0, :, 1]
            elif sv.ndim == 2 and sv.shape[0] == 2:  # old shap: list per class
                sv = sv[1]
            else:
                sv = sv[0]
            return sv
        w = np.array([self.bundle["weights"][f] for f in self.features])
        base = np.array([self.bundle["control_means"][f] for f in self.features])
        return w * (x.iloc[0].values - base)

    @staticmethod
    def _severity_level(score):
        if score <= 30:
            return "Low"
        if score <= 70:
            return "Moderate"
        return "High"

    @staticmethod
    def _risk_category(score):
        if score <= 30:
            return {"category": "Low Risk", "color": "green",
                    "recommendation": "No referral needed. Keep enjoying everyday play and "
                                      "talking with your child, and continue routine check-ups."}
        if score <= 70:
            return {"category": "Monitor", "color": "yellow",
                    "recommendation": "Continue to monitor at home. Try the suggested activities "
                                      "and repeat the screening in 2–3 months, or sooner if you "
                                      "are worried."}
        return {"category": "Refer", "color": "red",
                "recommendation": "Please consult your doctor or a developmental specialist "
                                  "for a full assessment."}

    # ------------------------------------------------------------------ main API
    def validate(self, answers: dict):
        missing = [f for f in self.features if f not in answers]
        bad = [f for f in self.features if f in answers and
               (not isinstance(answers[f], (int, float)) or not 0 <= answers[f] <= 4)]
        return missing, bad

    def predict(self, answers: dict) -> dict:
        x = pd.DataFrame([[float(answers[f]) for f in self.features]], columns=self.features)
        proba = float(self.model.predict_proba(x)[0, 1])
        severity = int(round(proba * 100))
        confidence = round(max(proba, 1 - proba) * 100, 1)

        contrib = self._contributions(x)

        def factor(i, direction):
            f = self.features[i]
            q = self.by_key[f]
            score = int(answers[f])
            label = q["factor_label"] if direction == "concern" else "Reassuring answer"
            return {
                "feature_key": f,
                "question_number": q["question_number"],
                "direction": direction,
                "factor": label,
                "answer": q["options"][score],
                "contribution": round(float(contrib[i]), 4),
                "explanation": f"{label}: you answered \"{q['options'][score]}\" "
                               f"to \"{q['question_text']}\"",
            }

        # Concerns = answers in the atypical range (score >= 2) that push risk up.
        concern_idx = [i for i in np.argsort(contrib)[::-1]
                       if contrib[i] > 0.005 and answers[self.features[i]] >= 2][:3]
        top = [factor(i, "concern") for i in concern_idx]
        # Fill remaining slots with the answers that lowered risk the most.
        for i in np.argsort(contrib):
            if len(top) == 3 or contrib[i] >= 0:
                break
            top.append(factor(i, "reassuring"))

        subscores = {}
        for cat in ("social", "communication", "behaviour"):
            keys = [q["feature_key"] for q in self.questions if q["category"] == cat]
            total = sum(float(answers[k]) for k in keys)
            subscores[cat] = {"score": total, "max": 4 * len(keys),
                              "percent": round(100 * total / (4 * len(keys)), 1)}

        return {
            "asd_probability": round(proba, 4),
            "prediction": "ASD traits likely" if proba >= self.bundle["threshold"]
                          else "Typical development likely",
            "severity_score": severity,
            "severity_level": self._severity_level(severity),
            **self._risk_category(severity),
            "confidence": confidence,
            "needs_followup": 0.4 <= proba <= 0.6,
            "total_score": int(sum(float(answers[f]) for f in self.features)),
            "max_total_score": 4 * len(self.features),
            "subscores": subscores,
            "top_factors": top,
            "model": self.bundle["model_name"],
            "disclaimer": DISCLAIMER,
        }
