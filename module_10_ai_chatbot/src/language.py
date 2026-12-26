"""
Decides which language the bot should reply in.

The AI tends to stick to the language used earlier in the chat, so we work it
out here and tell it.
"""

import re

ENGLISH = "English"
URDU = "Urdu, written in Urdu script"
ROMAN_URDU = "Roman Urdu (Urdu written in English letters, never Urdu script)"

URDU_SCRIPT = re.compile(r"[\u0600-\u06FF]")

# Common Urdu words that are not also English words
ROMAN_URDU_WORDS = set(
    "kya kia kyun kyu kaise kese kaisa kab kahan kahaan kaun kon kitna kitne kitni hai hain hy "
    "hoon hun ho hota hoti hote raha rahi rahe tha thi thay ka ki ke ko se mein mai main mera meri "
    "mere mujhe hum hamara hamari aap ap apka apki aapka aapki ye yeh wo woh is ka nahi nahin nai "
    "nhi aur ya lekin magar agar bacha bachay bache bachon bachi beta beti bolta bolti bolna karta "
    "karti karna karen karein karo kar batao bataen batayen btao chahiye sakta sakti sakte ilaj "
    "ilaaj bimari haan han jee ji acha theek thik shukriya abhi bohat bahut".split()
) - {"is", "main", "ho", "han", "hun", "hum", "ya", "se", "ap", "mere", "nai", "ka"}

# Short replies that don't show a language of their own
NEUTRAL_WORDS = set("ok okay yes no yeah yep sure please thanks more".split())


# A message made up only of these just asks for a language, without a new question
REQUEST_WORDS = set(
    "english urdu roman please plz pls in mein me mai main batao bataen bolo likho karo jawab do "
    "speak reply answer talk write say tell explain it that this again now can could you to only".split()
)


def _words(text):
    return re.findall(r"[a-z]+", text.lower())


def _requested(text):
    """The language a parent asks for ("english please", "urdu mein batao"), or None."""
    words = _words(text)
    if len(words) > 8:
        return None
    if "urdu" in words:
        return ROMAN_URDU if "roman" in words else URDU
    return ENGLISH if "english" in words else None


def _detected(text):
    """The language a message is clearly written in, or None if it could be English."""
    if URDU_SCRIPT.search(text):
        return URDU
    words = _words(text)
    matches = sum(word in ROMAN_URDU_WORDS for word in words)
    if matches >= 2 or (matches and len(words) <= 2):
        return ROMAN_URDU
    return None


def is_language_request(text):
    """True for "english please", but not for "what is autism in urdu"."""
    return _requested(text) is not None and set(_words(text)) <= REQUEST_WORDS


def reply_language(message, history=()):
    language = _requested(message) or _detected(message)
    if language:
        return language

    earlier = [m["content"] for m in reversed(history) if m["role"] == "user"]
    for text in earlier:  # a language they asked for stays until they ask again
        if _requested(text):
            return _requested(text)
    words = _words(message)
    if earlier and words and set(words) <= NEUTRAL_WORDS:
        return reply_language(earlier[0])
    return ENGLISH
