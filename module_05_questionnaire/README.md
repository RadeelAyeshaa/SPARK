# Module 5 – Questionnaire Processing (+ questionnaire part of Module 6)

Final model: **Logistic Regression on the 10 Q-CHAT-10 questions**
ROC-AUC 0.943 · accuracy 86.1 % · precision 88.5 % · sensitivity 85.5 % · specificity 86.8 %
(nested 5×5 cross-validation, mean over 25 test folds)

---

## 1. Dataset

`data/QCHAT_dataset.sav` (SPSS) – Q-CHAT (Quantitative Checklist for Autism in Toddlers), Polish sample.

| | |
|---|---|
| Children | 252 – **135 diagnosed with ASD**, **117 typically developing controls** |
| Balance | 54 % / 46 % → no resampling (SMOTE etc.) needed |
| Age | 18–24 months |
| Questions | all 25 Q-CHAT items, already scored 0–4 (0 = typical, 4 = most autism-like) |
| Other columns | sex, preterm, birthweight, siblings, mother's education, sibling with ASD |
| Label | `group`: 1 = ASD (clinical diagnosis), 7 = control |
| Missing values | none in the questionnaire items |

**Why it suits SPARK:** the labels are real clinical diagnoses, and Q-CHAT is a validated
screening tool for exactly the toddler age group SPARK targets.
(The popular Kaggle "Autism screening for toddlers" Q-CHAT-10 dataset was **not** used: its label is
calculated from the questionnaire score itself, so models trained on it only learn to add up the
answers and get a meaningless ~100 % accuracy.)

## 2. Data cleaning

| Problem | Action | Why |
|---|---|---|
| `child_id` prefix gives away the group (`FS…` ≈ ASD, `bdbp…` ≈ control) | column dropped | the groups were recruited at different sites; the model must not learn the ID |
| `Sum_QCHAT` = sum of the 25 items | dropped | it duplicates the inputs |
| `qchat4recode = 11` for one child (allowed range 0–4) | replaced with the median | data-entry error |
| demographics (sex, preterm, …) | not used | Module 5 is a questionnaire-only model; these inputs are not collected in the app |

## 3. Choosing the questions (25 → 10)

Goal: a short questionnaire so parents stay focused, without losing accuracy.

1. All 25 items, a data-selected 20 and the published **Q-CHAT-10** were first compared with the same
   procedure (4 models, fixed sensible hyper-parameters, 5×5 repeated CV; for the 20-item set the
   selection was redone inside every fold):

   | Question set | Best ROC-AUC (any model) |
   |---|---|
   | 25 items | 0.947 |
   | 20 items | 0.940 |
   | **10 items (Q-CHAT-10)** | **0.937** |

   The differences (≤ 0.01) are much smaller than the fold-to-fold spread (± 0.035), i.e. **the 15
   extra questions add nothing measurable.** (With proper tuning, section 6, the 10-item set reaches 0.943–0.945.)
2. **Q-CHAT-10** was chosen rather than a data-picked 10 because it is a **published, validated
   short form** (Allison et al., 2012). That is easier to defend than items picked from 252 children.
3. Redundancy check (Spearman correlation): the strongest overlaps are Q5↔Q6 (0.74, both about pointing)
   and Q1↔Q2 (0.73, name response and eye contact). Both pairs were kept because they measure
   clinically distinct behaviours (pointing to *ask* vs pointing to *share*, a key early autism sign).
   Q5/Q6 were reworded with **ASK** / **SHOW** so parents don't feel they are repeated.
4. Answers keep the original 5-point Q-CHAT scale (Always…Never, Many times a day…Never, etc.)
   because that is what the model was trained on. Option position = score (0–4).

| # | Q-CHAT item | Area |
|---|---|---|
| 1 | Q1 looks when name is called | social |
| 2 | Q2 ease of eye contact | social |
| 3 | Q5 points to ask for things | communication |
| 4 | Q6 points to share interest | communication |
| 5 | Q9 pretend play | play & behaviour |
| 6 | Q10 follows your gaze | social |
| 7 | Q15 comforts others who are upset | social |
| 8 | Q17 first words typical/unusual | communication |
| 9 | Q19 uses simple gestures | communication |
| 10 | Q25 stares at nothing | play & behaviour |

## 4. Models compared

| Model | Why included | Hyper-parameters searched |
|---|---|---|
| Logistic Regression (+ standard scaling) | simple, transparent baseline; gives a weight per question | C ∈ {0.01, 0.03, 0.1, 0.3, 1, 3, 10} |
| Random Forest | handles non-linear patterns, robust | max_depth {None, 3, 5}, min_samples_leaf {1, 3, 5, 10}, max_features {sqrt, 0.5}; 300 trees |
| SVM (RBF kernel, + scaling) | strong on small datasets | C {0.1, 0.3, 1, 3, 10}, gamma {scale, 0.01, 0.03, 0.1} |
| XGBoost | gradient boosting, often best on tabular data | max_depth {1, 2, 3}, learning_rate {0.03, 0.1}, n_estimators {100, 300}; subsample 0.8 |

## 5. Training and evaluation procedure – nested cross-validation

With only 252 children a single 80/20 split is unreliable (the result changes a lot depending on which
50 children land in the test set). So **nested cross-validation** was used:

```
OUTER loop  (performance estimate)
  5-fold stratified CV, repeated 5 times with different shuffles  -> 25 train/test splits
  for each split:
      INNER loop (hyper-parameter tuning) – uses the 80 % training part ONLY
          5-fold stratified CV grid search, score = ROC-AUC
          -> best hyper-parameters for this split
      retrain on the whole 80 % with those settings
      evaluate once on the untouched 20 % test part
  report mean ± SD over the 25 test folds
```

* **Stratified** = every fold keeps the 54/46 ASD/control ratio.
* The test children are **never** used for tuning, so the scores are not optimistically biased.
* Scaling is inside a Pipeline, so it is also learned from training folds only (no data leakage).
* Random seed 42 everywhere → fully reproducible.

## 6. Results (nested CV, mean of 25 test folds)

| Model | ROC-AUC | Accuracy | Precision | Sensitivity | Specificity | F1 | p vs best |
|---|---|---|---|---|---|---|---|
| **Logistic Regression** | 0.943 ± 0.031 | 0.861 | **0.885** | 0.855 | **0.868** | 0.866 | 0.81 |
| Random Forest | 0.939 ± 0.037 | 0.854 | 0.868 | 0.862 | 0.844 | 0.862 | 0.49 |
| SVM (RBF) | **0.945** ± 0.035 | 0.863 | 0.883 | 0.862 | 0.863 | 0.869 | – |
| XGBoost | 0.933 ± 0.037 | 0.856 | 0.880 | 0.855 | 0.858 | 0.864 | 0.15 |

Charts: `results/model_comparison.png`, `results/confusion_roc_calibration.png`, `results/item_weights.png`.

### How the winner was chosen

**Statistical test:** the *corrected resampled t-test* (Nadeau & Bengio, 2003) compares each model's
25 fold AUCs with the best one. (A normal t-test is too optimistic here because the training sets of
different folds overlap; the correction accounts for that.)
**Result: no model is significantly better than another (all p > 0.05).**

**Selection rule (decided before looking at the results):**
take the highest mean ROC-AUC, **but** if a more interpretable model is not significantly worse,
take that one (order: Logistic Regression > Random Forest > XGBoost > SVM).

SVM had the highest AUC (0.945), but Logistic Regression is statistically equal (0.943, p = 0.81),
has the **highest precision and specificity**, and is fully explainable → **Logistic Regression selected.**
This supports BO-4 (explainable predictions): each question has one clear weight and every
prediction can be broken down exactly.

> XGBoost was *not* the best – it was the weakest of the four (0.933), although not significantly.
> With 10 inputs, 252 children and an almost linear "more concerns = more risk" pattern, a complex
> model has nothing extra to learn.

## 7. Final model and calibration

The severity score shown to parents **is** the predicted probability × 100, so the probabilities must be
trustworthy (calibrated), not just well-ranked.

* With AUC as the tuning metric the grid search picked very strong regularisation (C = 0.01). This
  squeezed all probabilities towards 0.5: a child with perfectly typical answers still got 14 %, and
  54 typically developing children fell in the "Moderate" band.
* **Fix:** the final model's C is tuned with **log-loss** (which rewards correct probabilities) →
  **C = 0.1**. Brier score improved from 0.123 to **0.102**, and the calibration curve now follows the
  diagonal (`results/confusion_roc_calibration.png`).

Final model: `StandardScaler → LogisticRegression(C = 0.1)`, trained on all 252 children.

Out-of-fold results of this exact configuration (threshold 0.5):
accuracy 85.7 % · precision 87.8 % · sensitivity 85.2 % · specificity 86.3 % · ROC-AUC 0.934 · Brier 0.102

|  | predicted Control | predicted ASD |
|---|---|---|
| **Control (117)** | 101 | 16 |
| **ASD (135)** | 20 | 115 |

Risk bands (out-of-fold):

| Band | Typically developing | ASD |
|---|---|---|
| Low (0–30) | 86 | 8 |
| Moderate (31–70) | 24 | 32 |
| High (71–100) | 7 | 95 |

Threshold trade-off (`results/threshold_table.csv`):

| Threshold | Sensitivity | Specificity | Precision |
|---|---|---|---|
| 0.3 | 0.941 | 0.735 | 0.804 |
| 0.4 | 0.889 | 0.821 | 0.851 |
| **0.5** | **0.852** | **0.863** | **0.878** |
| 0.6 | 0.793 | 0.906 | 0.907 |

0.5 is used: it meets **BO-2 (precision > 80 %)**. The "Monitor" band (31–70) still catches
borderline children, so few are simply missed.

### Question weights (standardised coefficients; all positive = more concern → more risk)
Q5 point to ask 0.56 · Q2 eye contact 0.55 · Q6 point to share 0.50 · Q15 comforting 0.41 ·
Q1 name response 0.38 · Q25 staring 0.31 · Q9 pretend play 0.28 · Q19 gestures 0.26 ·
Q17 first words 0.20 · Q10 gaze following 0.18

## 8. What the API returns (`backend/questionnaire/predictor.py`)

* `severity_score` 0–100 → `severity_level` Low (0–30) / Moderate (31–70) / High (71–100)
* `category` Low Risk / Monitor / Refer + colour + plain-language recommendation
* `confidence` = max(p, 1 − p); `needs_followup` = true when p is between 0.4 and 0.6 (ambiguous case)
* `subscores` for social / communication / play & behaviour
* `top_factors`: top 3 answers that raised the risk (only answers scored ≥ 2), otherwise the most
  reassuring answers. Each answer's contribution is its exact linear SHAP value:
  `weight × (answer − average answer) / SD` (in log-odds).

## 9. Limitations

* Small sample (252) from one country; needs external validation on other populations.
* Children were 18–24 months old; the app allows 12–36, so results outside that range are less certain
  (the API adds an `age_note`).
* Binary: ASD vs typical development only. Speech and cognitive delay need the video/speech modules.
* Cases and controls came from different recruitment sites (see `child_id`), so real-world accuracy
  is likely lower than these numbers.
* It is a screening aid, not a diagnosis (disclaimer is shown with every result).

## 10. How to reproduce

```bash
pip install -r backend/requirements-training.txt
# train + evaluate (~6 min); writes everything to results/
python module_05_questionnaire/train_qchat.py module_05_questionnaire/data/QCHAT_dataset.sav module_05_questionnaire/results
python module_05_questionnaire/make_questions.py module_05_questionnaire/results
# copy the model to the backend
copy module_05_questionnaire\results\qchat_model.joblib backend\questionnaire\
copy module_05_questionnaire\results\questions.json backend\questionnaire\
copy module_05_questionnaire\results\model_config.json backend\questionnaire\
```
Then run `results/seed_screening_questions.sql` in Supabase → SQL Editor.

### References
* Allison C. et al. (2008). The Q-CHAT: a normally distributed quantitative measure of autistic traits at 18–24 months of age. *J Autism Dev Disord*.
* Allison C., Auyeung B., Baron-Cohen S. (2012). Toward brief "red flags" for autism screening: the short AQ and the short Q-CHAT in 1,000 cases and 3,000 controls. *J Am Acad Child Adolesc Psychiatry*.
* Nadeau C., Bengio Y. (2003). Inference for the generalization error. *Machine Learning*.

## 11. Testing the model with many answer sets

* **Model Test Lab** (`/model-lab` in the app, "Model lab" in the header): add as many attempts as
  you like (presets: typical child, mostly 2nd option, mild concerns, clear concerns, random,
  random × 10, blank), edit any answer, and every attempt is re-scored automatically and shown in
  one comparison table. "Export CSV" saves all attempts with their predictions.
  Uses `POST /predict/questionnaire/batch` (`{"attempts": [{"name": ..., "answers": {...}}]}`).
* **Screening history**: every completed questionnaire is saved per child (browser storage) and
  listed under "Previous screenings" on the questionnaire and result pages.

**Sanity checks (final model):**

| Answers | Severity | Result |
|---|---|---|
| all 0 (most typical option everywhere) | 3 | Low Risk |
| all 1 (2nd option everywhere) | 38 | Monitor |
| all 2 | 93 | Refer |
| all 3 or 4 | 100 | Refer |
| typical + one question at 4 | 5–29 | Low Risk |
| 10,000 uniformly random answer sets | – | 1 % Low · 12 % Monitor · 87 % Refer |

**Why random answers are mostly "Refer":** random clicking averages 2.0 points per question.
Typically developing toddlers in the data averaged 0.67 and toddlers with ASD 2.02, so a random
answer sheet looks like the ASD group. That is correct behaviour, not a bug.
