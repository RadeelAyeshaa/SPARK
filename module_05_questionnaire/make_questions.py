"""Builds questions.json (backend) and seed_screening_questions.sql (Supabase)
from one list, so the app's questions always match the model's features.
Option order = score 0..4 (0 = typical, 4 = most autism-like), exactly as in the dataset."""
import json
import sys
from pathlib import Path

ALWAYS = ["Always", "Usually", "Sometimes", "Rarely", "Never"]
FREQ_GOOD = ["Many times a day", "A few times a day", "A few times a week",
             "Less than once a week", "Never"]
FREQ_BAD = list(reversed(FREQ_GOOD))  # Never ... Many times a day

Q = [
    # Q-CHAT-10 items (Allison et al., 2012). Categories: social / communication / behaviour
    (1, "social", "Does your child look at you when you call his/her name?", ALWAYS,
     "Responds less to name"),
    (2, "social", "How easy is it for you to get eye contact with your child?",
     ["Very easy", "Quite easy", "Quite difficult", "Very difficult", "Impossible"],
     "Limited eye contact"),
    (5, "communication",
     "Does your child point to ASK for something he/she wants (e.g. a toy that is out of reach)?",
     FREQ_GOOD, "Rarely points to ask for things"),
    (6, "communication",
     "Does your child point just to SHOW you something interesting (e.g. a dog or an aeroplane), "
     "not because he/she wants it?",
     FREQ_GOOD, "Rarely points to share interest"),
    (9, "behaviour", "Does your child pretend play (e.g. care for dolls, talk on a toy phone)?",
     FREQ_GOOD, "Little pretend play"),
    (10, "social", "Does your child follow where you are looking?", FREQ_GOOD,
     "Rarely follows your gaze"),
    (15, "social",
     "If you or someone in the family is visibly upset, does your child try to comfort them "
     "(e.g. hugging, stroking hair)?",
     ALWAYS, "Rarely tries to comfort others"),
    (17, "communication", "How would you describe your child's first words?",
     ["Very typical", "Quite typical", "Slightly unusual", "Very unusual",
      "My child does not speak yet"], "Unusual first words"),
    (19, "communication", "Does your child use simple gestures (e.g. waving goodbye)?", FREQ_GOOD,
     "Uses few gestures"),
    (25, "behaviour", "Does your child stare at nothing with no apparent purpose?", FREQ_BAD,
     "Stares at nothing"),
]


def sql_str(s):
    return "'" + s.replace("'", "''") + "'"


def main(out_dir):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    questions = []
    for n, (item, cat, text, opts, factor) in enumerate(Q, 1):
        assert len(opts) == 5
        questions.append({"question_number": n, "qchat_item": item,
                          "feature_key": f"qchat{item}recode", "category": cat,
                          "question_text": text, "options": opts, "factor_label": factor})
    (out / "questions.json").write_text(json.dumps(questions, indent=2, ensure_ascii=False))

    lines = [
        "-- SPARK: replace questions with the 10 Q-CHAT-10 items the model was trained on.",
        "-- Run in Supabase > SQL Editor. Old questions are deactivated (not deleted).",
        "-- Option order matters: position 0..4 = score 0..4 used by the model.",
        "",
        "alter table screening_questions add column if not exists feature_key text;",
        "alter table screening_questions add column if not exists factor_label text;",
        "",
        "update screening_questions set is_active = false;",
        "",
    ]
    for q in questions:
        opts = json.dumps(q["options"], ensure_ascii=False)
        lines.append(
            "insert into screening_questions (question_number, question_text, category, options, "
            "feature_key, factor_label, is_active) values ("
            f"{q['question_number']}, {sql_str(q['question_text'])}, {sql_str(q['category'])}, "
            f"{sql_str(opts)}::jsonb, {sql_str(q['feature_key'])}, {sql_str(q['factor_label'])}, true);")
    lines += ["", "-- Check:",
              "select question_number, feature_key, category, question_text from screening_questions "
              "where is_active order by question_number;"]
    (out / "seed_screening_questions.sql").write_text("\n".join(lines) + "\n")
    print(f"wrote {len(questions)} questions")


if __name__ == "__main__":
    main(sys.argv[1])
