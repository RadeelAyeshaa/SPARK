# Requirements analysis

What SPARK must do, how well it must do it, and where each requirement stands. The full details are in the project's SRS document.

## Users

| Actor | Role |
| --- | --- |
| Parent or caregiver | The only user. Signs in, adds a child, completes the screening and reads the result. |
| Supabase | Outside service. Handles sign-in and stores child profiles and questions. |
| Groq | Outside service. Writes the chatbot's replies. |

Doctors do not need an account. The parent shows them the result.

## Scope

| Included | Not included |
| --- | --- |
| Early autism risk screening | Medical diagnosis |
| Children aged 12 to 36 months | Other developmental delays |

## Functional requirements

| ID | Requirement | What it means | Status |
| --- | --- | --- | --- |
| FR-101 | Video recording and file check | Record a guided play video or upload one (MP4, AVI, MOV, WEBM, MKV, up to 200 MB) | Working |
| FR-102 | Questionnaire form and scoring | 10 questions, each scored 0 to 4 | Complete |
| FR-103 | Video check and vision analysis | Refuse videos without a child, then measure eye contact, response to name and expressions | Working |
| FR-104 | Motion analysis | Find arm flapping, head banging and spinning | Working |
| FR-105 | Speech analysis | Measure the child's words and sounds | Built, testing next |
| FR-106 | Risk prediction and late fusion | Give a risk level, then join the scores of all parts | Risk level complete, late fusion planned |
| FR-107 | Results and explanation | Show the risk level, the top 3 reasons and the next step | Working |
| FR-108 | Home exercises | Suggest activities that match the result | Planned |
| FR-109 | PDF report | Download a report to show a doctor | Planned |
| FR-110 | AI chatbot | Answer parents' questions from trusted facts, with sources | Complete |
| FR-111 | Progress tracking | Keep past reports and compare them | In progress |
| FR-112 | Login and child profile | Create an account, sign in and add a child | Working |

## Non-functional requirements

These are the main ones. Use the SRS for the complete list and its numbering.

| Quality | Target | How it is met | Status |
| --- | --- | --- | --- |
| Accuracy | Risk model precision above 80% | 88.5% in nested cross-validation on 252 toddlers | Met |
| Explainability | Every result shows its reasons | The model gives the exact effect of each answer | Met |
| Reliability | The chatbot still replies if its main AI model is unavailable | Backup models, then stored answers | Met |
| Privacy | Uploaded videos are not kept | The server deletes the video after analysis, even if the analysis fails | Met |
| Security | A parent sees only their own children | Database access rules in Supabase | Set in `database/supabase_setup.sql` |
| Input checking | Wrong input is refused with a clear reason | Missing answers are listed, and unsuitable videos are refused | Met |
| Usability | Simple words and clear steps | One question at a time, guided recording | Built, user testing planned |

## Software requirements

| Part | Needs | Listed in |
| --- | --- | --- |
| Backend | Python 3.11 or newer | `backend/requirements.txt` |
| Website | Node.js 22 or newer | `frontend/package.json` |
| Services | Supabase project, Groq API key | `.env.example` files |

## Assumptions and limits

- The risk model was trained on children aged 18 to 24 months, so results outside that range are less certain.
- Eye contact is estimated from the direction of the head, not the eyes.
- SPARK needs the internet for sign-in and for AI-written chatbot replies.
- SPARK supports a parent's decision to see a doctor. It does not replace one.
