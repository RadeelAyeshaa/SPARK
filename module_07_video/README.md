# Module 7 – Video Analysis

The parent records a 2–3 minute guided play video (or uploads one). SPARK measures four
behaviours linked to early autism signs and shows them next to the questionnaire result.

| Behaviour | AI model | What is measured |
|---|---|---|
| **Eye contact** | YOLO11n-Pose (pretrained deep CNN, 17 COCO keypoints incl. nose, eyes, ears) | % of time the child's head faces the camera / parent, looks per minute, longest look |
| **Response to name** | same keypoints + timestamps from the guided recording | did the child turn to the camera within 5 s of each name call, and how fast |
| **Facial expressions** | FER-2013 expression CNN (7 emotions), weights from the open-source DeepFace project, re-implemented in PyTorch | expression distribution, number of smiles, expression variety |
| **Repetitive movements** | **our own classifier, trained on SSBD**: pose features + features from a pretrained video network (R(2+1)D-18, Kinetics-400, transfer learning); 5 models compared incl. a 1-D CNN | episodes of arm flapping, head banging and spinning with start/end time |

## 1. Pipeline

```
video ─► frames @15 fps ─► YOLO11-Pose ─► child's 17 keypoints per frame
                                  │
           ┌──────────────────────┼─────────────────────────────┐
           ▼                      ▼                             ▼
  head orientation        face crop (from keypoints)    2-s sliding windows (30 frames, step 0.5 s)
  (nose vs. eyes, ears)   ─► expression CNN (~5 fps)    ─► 14 normalised movement signals
           │                      │                     ─► stimming classifier
  eye contact %,           emotions, smiles               ─► arm flapping / head banging /
  response to name                                            spinning / none, merged into episodes
```

* **Person selection:** the largest person in the first frame, then the person closest to the
  previous position (simple tracking). Parents are asked to keep only the child in the picture.
* **Normalisation:** keypoints are made relative to the shoulders and divided by body size, so
  the features don't depend on where the child is or how far from the camera.
* **Privacy:** the uploaded video is written to a temporary file, analysed and deleted at once.

## 2. Guided recording (response to name)

Response to name can only be measured if we know *when* the name was called. The recording page
shows timed prompts (play → *call the name* → keep playing → show a toy → …). The parent taps
**"I called the name"**, which stores the exact second. If they forget to tap, the prompt time is
used. For uploaded videos the parent can type the times (e.g. `0:15, 0:45`).

Rules: if the child was already facing the parent when called, that call is not counted.
A response is 2 consecutive frames facing the camera within 5 s. If the child is not in the picture,
the call is marked "not visible", not "no response".

### Parent script (shown step by step while recording, ~2½ min)

| Time | Step | Parent says | Targets |
|---|---|---|---|
| 0:00 | Get ready to play (floor, eye level, 1–2 m) | "Let's play together!" | warm-up |
| 0:12 | **Call the name 1** – child looking at toy, no touching/waving | "*Name*!" | response to name |
| 0:20 | Keep playing, look at the child's face | "What's this? Wow, look at the blocks!" | eye contact |
| 0:35 | Point at something across the room | "Look! Look at that!" | eye contact / joint attention |
| 0:45 | **Call the name 2** | "*Name*!" | response to name |
| 0:53 | Hold a favourite toy next to your face and smile | "Look what I have! Do you want it?" | expressions (social smile) |
| 1:08 | Peek-a-boo ×3 | "Where's Mummy/Daddy?… Peek-a-boo!" | expressions |
| 1:25 | **Call the name 3** | "*Name*!" | response to name |
| 1:33 | Free play with favourite toy, don't interrupt | "You play. I'm watching!" | repetitive movements |
| 2:30 | Stop recording | "All done! Great job!" | – |

Name calls are ≥ 30 s apart and the parent is told to call only when the child is looking away,
so a turn of the head can be attributed to the name. The child's first name is filled in from
their profile.

## 3. Repetitive-movement model (trained by us)

### Dataset – SSBD
Self-Stimulatory Behaviour Dataset (Rajagopalan, Dhall & Goecke, ICCV Workshops 2013): 75 YouTube
videos of children (~90 s each) annotated with arm-flapping, head-banging and spinning segments.
Many links are now offline (other papers report ~59 still available). Windows outside the annotated
segments are used as the **"none"** class (the "no-class" idea of SSBD+, Lokegaonkar et al. 2023).

Window labelling: ≥ 60 % overlap with a behaviour segment → that behaviour; no overlap and
≥ 0.5 s away from any segment → none; anything in between is ambiguous and dropped. Windows where
the child's shoulders are visible in < 50 % of frames are dropped.

### Features and models
* 95 hand-crafted features per window: for each of 13 signals (wrists, elbows, head, body sway,
  signed shoulder width) – std, range, speed, dominant frequency, energy share in the 1.5–7 Hz
  band (typical stimming rhythm), energy below 1.5 Hz, zero-crossing rate; plus shoulder
  left/right flips (spinning), face visibility.
* Models: Logistic Regression, Random Forest, SVM (RBF), XGBoost on the features;
  **1-D CNN** (3 conv layers, batch-norm, global pooling, dropout, AdamW, cosine LR, noise/scale
  augmentation, class-weighted loss) on the raw 14 × 30 signals.

### Version 2: transfer learning + feature fusion
Version 1 (pose features only) reached window macro-F1 0.46 (Random Forest): spinning was found
well (66 %), but arm flapping (28 %) and head banging (15 %) were mostly missed, because the
skeleton has wrists but no fingers and many YouTube clips are blurry/shaky.

Version 2 adds **appearance and motion features from a pretrained deep video network**:
every ~1 s a 2-s clip of the child (cropped around the pose keypoints, 16 frames, 112×112)
goes through **R(2+1)D-18 pretrained on Kinetics-400** (400 human actions), used frozen as a
feature extractor → 512 features. These are concatenated with the 95 pose features
(**early fusion**, 607 features) and the same models are trained on them.

An **ablation study** trains the selected model on pose only, video only and fusion, to show
what each part contributes (`results/ablation.png`).

### Version 2 result: fusion did NOT help
Window macro-F1: LR fusion 0.365, RF 0.337, XGBoost 0.332, SVM 0.215, 1-D CNN 0.390 (v1 RF pose: 0.464).
Ablation (LR): pose 0.409 / video 0.318 / fusion 0.365; clip accuracy pose **0.744** / video 0.411 /
fusion 0.511. The frozen Kinetics features mostly encode the *scene* (background, clothing,
lighting), which helps recognise a video but not the behaviour in an unseen video; with only 57
videos the classifiers over-fit to it. Lesson: generic frozen embeddings are not enough – the
video network must be **fine-tuned** on the task, which needs a GPU (→ v3).

### Version 3: fine-tuned VideoMAE (Google Colab GPU)
`colab_finetune_videomae.ipynb` fine-tunes **VideoMAE-Base** (video transformer, self-supervised
masked-autoencoder pre-training, fine-tuned on Kinetics-400; Tong et al., NeurIPS 2022) end-to-end
on 2.1-s child crops (16 frames at 7.5 fps, 224×224) for the 4 classes.
Training: AdamW (lr 5e-5, wd 0.05), cosine schedule with 10 % warm-up, mixed precision, batch 8
(4 × 2 accumulation), 3 epochs; each epoch uses all behaviour clips + 0.8× as many random "none"
clips, class-weighted loss; augmentation = horizontal flip, random resized crop (75–100 %),
brightness/contrast. Same grouped 5-fold CV and the same labelling rules as v1/v2, so the
numbers are directly comparable. Outputs: `summary_videomae.json`,
`confusion_matrix_videomae.png`, `versions_comparison.png`.

The v3 results are saved with the model in `summary_videomae.json` (see *Running v3* below).

### Evaluation
* **5-fold StratifiedGroupKFold grouped by video:** all windows of one video are either in
  training or in test. Without grouping, neighbouring 2-s windows (75 % overlap) would leak and
  give unrealistically high scores.
* Hyper-parameters tuned inside each training fold (inner 3-fold grouped grid search, macro-F1).
* Metrics: macro-F1 (main, classes are imbalanced), accuracy, balanced accuracy, macro AUC.
* Selection rule (same as Module 5): highest macro-F1 unless a simpler model is not significantly
  worse (corrected resampled t-test, Nadeau & Bengio 2003).
* **Clip level** (how most SSBD papers report): every annotated behaviour segment is classified
  by averaging the out-of-fold window probabilities inside it (3 classes). Also reports how many
  segments were detected as a behaviour at all.
* Outputs: `results/summary.json`, `results/ablation.png`, `results/cv_results.csv`, `results/model_comparison.png`,
  `results/confusion_matrix.png`.

**Version 1 results (pose only, 57 videos, 7,198 windows, grouped 5-fold CV):**

| Model | Macro-F1 | Accuracy | Macro AUC |
|---|---|---|---|
| **Random Forest (selected)** | **0.46 ± 0.12** | 0.64 | 0.76 |
| XGBoost | 0.47 ± 0.11 | 0.56 | 0.75 |
| SVM (RBF) | 0.42 ± 0.11 | 0.64 | 0.72 |
| Logistic Regression | 0.41 ± 0.11 | 0.46 | 0.72 |
| 1-D CNN | 0.39 ± 0.06 | 0.56 | 0.68 |

Per class (RF, out-of-fold): none F1 0.74, arm flapping 0.31, head banging 0.20, spinning 0.64.

**Latest results (pose only, SSBD + SSBD+, 87 videos, 10,783 windows, same grouped 5-fold CV):**

| Model | Macro-F1 | Accuracy | Macro AUC |
|---|---|---|---|
| **Random Forest (selected)** | **0.49 ± 0.04** | 0.71 | 0.79 |
| XGBoost | 0.48 ± 0.04 | 0.62 | 0.78 |
| SVM (RBF) | 0.44 ± 0.07 | 0.73 | 0.76 |
| Logistic Regression | 0.44 ± 0.03 | 0.52 | 0.75 |
| 1-D CNN | 0.43 ± 0.06 | 0.65 | 0.72 |

Per class (RF, out-of-fold): none F1 0.81, arm flapping 0.37, head banging 0.17, spinning 0.65.
Clip level: the right movement was named in 80.1 % of 141 labelled clips (macro-F1 0.75).
Source: `results/summary.json`.

## 4. How to run

```bash
pip install -r backend/requirements-training.txt

# 1) get the SSBD annotation files (XML) from the dataset page:
#    https://rolandgoecke.net/research/datasets/ssbd/   -> unzip, note the "Annotations" folder
python module_07_video/prepare_ssbd.py --ann_folder "C:/path/to/ssbd-release/Annotations"

# 2) pose keypoints for every video (slow, once)
python module_07_video/extract_keypoints.py
#    optional: add your own labelled clips: my_clips/none/*.mp4, my_clips/armflapping/*.mp4 ...
python module_07_video/extract_keypoints.py --extra_folder my_clips

# 2b) pretrained video-network features (downloads R(2+1)D-18 once, ~120 MB; slow, once)
python module_07_video/extract_clip_embeddings.py

# 3) train + compare models -> backend/video/models/stimming_model.joblib
python module_07_video/train_stimming.py               # uses fusion automatically if 2b was run
python module_07_video/train_stimming.py --features pose   # version 1 (pose only)

# 4) restart the backend; the app uses the new model automatically
```

API: `POST /predict/video` (multipart: `video` file, `name_calls` JSON list of seconds,
optional `child_age_months`). Without a trained stimming model the other three measures still work.

### More data: SSBD + SSBD+
SSBD+ (Lokegaonkar et al. 2023, github.com/sarl-iiitb/SSBDPlus-Dataset) adds 36 YouTube videos annotated
by certified experts (Bubbles Centre for Autism), same XML format: +22 arm-flapping, +10 spinning,
+5 head-banging videos (65 segments). Combined with the 57 SSBD videos still online.

```bash
git clone https://github.com/sarl-iiitb/SSBDPlus-Dataset module_07_video/SSBDPlus-Dataset
python module_07_video/prepare_ssbd.py --ann_folder module_07_video/ssbd-release/Annotations module_07_video/SSBDPlus-Dataset/actions
python module_07_video/extract_keypoints.py          # only the new videos are processed
python module_07_video/train_stimming.py --features pose   # v1 Random Forest on the bigger dataset
python module_07_video/make_colab_bundle.py          # then re-upload ssbd_colab.zip and Run all in Colab
```
The notebook now also trains the pose Random Forest on the same clips and folds and evaluates an
**ensemble** (average of RF and VideoMAE probabilities); the best of the three is exported for the app.

### Running v3 (Colab)
```bash
python module_07_video/make_colab_bundle.py      # -> module_07_video/ssbd_colab.zip
```
1. Upload `ssbd_colab.zip` to Google Drive: `My Drive/SPARK/ssbd_colab.zip`.
2. Open `colab_finetune_videomae.ipynb` in Google Colab (colab.research.google.com → Upload).
3. Runtime → Change runtime type → **T4 GPU**; then Runtime → **Run all** (~2–3 h; resumes after a disconnect).
4. From `My Drive/SPARK/videomae_results_ssbd_plus/` download `spark_videomae_model.zip` and `stimming_model.joblib`.
5. Unzip into `backend/video/models/` (→ `backend/video/models/videomae_stim/`), copy
   `stimming_model.joblib` there too (replaces the old one), `python -m pip install transformers`,
   restart the backend.

## 5. Concern flags (shown to parents)

| Flag | Condition |
|---|---|
| Eye contact | face visible ≥ 40 % of the time and facing the camera < 30 % |
| Response to name | turned to the name in < 50 % of the measurable calls |
| Expressions | no smiles and > 80 % neutral |
| Repetitive movements | ≥ 5 s of detected stimming |

0 flags → *No concerns observed*, 1 → *Some*, 2+ → *Several*. If the child is visible < 40 % of
the time the result is *Video not clear enough – please record again*. **These thresholds are
screening heuristics, not validated clinical cut-offs.**

## 6. Limitations

* No public dataset of toddler home videos with diagnoses exists, so the **combined video result
  cannot be validated** against diagnoses; only the stimming classifier is evaluated (on SSBD).
* SSBD is small (≤ 75 videos, fewer still online), from YouTube, mostly older children, and the
  "none" class comes from the same children's non-stimming moments.
* Eye contact is approximated by **head orientation** (pose keypoints), not true eye gaze.
* The expression CNN was trained on adult faces (FER-2013); children's expressions and poor
  lighting reduce accuracy.
* Person selection assumes the child is the main person in the picture.

## 7. References
* Rajagopalan S. S., Dhall A., Goecke R. (2013). Self-Stimulatory Behaviours in the Wild for Autism Diagnosis. *ICCV Workshops*.
* Lokegaonkar V. et al. (2023). Introducing SSBD+ Dataset with a Convolutional Pipeline for detecting Self-Stimulatory Behaviours in Children using raw videos. arXiv:2311.15072.
* Jocher G. et al. Ultralytics YOLO11 (pose estimation), 2024.
* Goodfellow I. et al. (2013). Challenges in Representation Learning: FER-2013. *ICONIP*.
* Serengil S., Ozpinar A. (2020). LightFace / DeepFace: A Hybrid Deep Face Recognition Framework.
* Tong Z., Song Y., Wang J., Wang L. (2022). VideoMAE: Masked Autoencoders are Data-Efficient Learners for Self-Supervised Video Pre-Training. *NeurIPS*.
* Lakkapragada A. et al. (2022). The Classification of Abnormal Hand Movement to Aid in Autism Detection: Machine Learning Study. *JMIR Biomedical Engineering*.
* Nadeau C., Bengio Y. (2003). Inference for the generalization error. *Machine Learning*.
