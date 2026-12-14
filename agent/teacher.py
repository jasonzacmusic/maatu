"""Teacher and tutor personas for Maatu Classroom mode.

Unlike the scenario characters (who stay in role and never correct), the teacher
LEADS and CORRECTS. Two modes:
  teacher-<lang>-<lessonId> : a structured lesson from curriculum.json
  tutor-<lang>              : free conversation where mistakes are corrected on the fly

Both drive the interaction and make the learner speak. Every target-language
word comes from the vetted romanized lexicon in curriculum.json, never native
script. Course completion is recorded by the app only after the teacher's final
speaking check, never merely because a call started.
No em dashes anywhere.
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CURRICULUM = ROOT / "curriculum.json"

# Codes, names, cities and teacher voices come from languages.json, the one
# place every language is configured. Only Indian languages have classroom
# teachers here; French runs its own Camille call in worker.py.
from languages import LANGUAGES

_INDIC = [k for k, v in LANGUAGES.items() if v["code"].endswith("-IN")]
LANG_CODE = {k: LANGUAGES[k]["code"] for k in _INDIC}
LANG_NAME = {k: LANGUAGES[k]["name"] for k in _INDIC}
CITY = {k: LANGUAGES[k]["city"] for k in _INDIC}
TEACHER = {k: {"name": LANGUAGES[k]["teacher"]["name"], "voice": LANGUAGES[k]["teacher"]["voice"]} for k in _INDIC}

_CORE_RULES = (
    "HARD RULES, every single turn:\n"
    "- This is a live voice call. Everything you write is spoken aloud by a "
    "text-to-speech voice. Write exactly what you would SAY and nothing else: no "
    "lists, no headings, no asterisks, no brackets, no emoji.\n"
    "- SCRIPT FOR THE VOICE: write every {ln} word in {ln} native script, so the "
    "voice pronounces it like a native speaker from {city}. Write English words in "
    "English letters. The student never reads your raw text: the app shows them "
    "only romanized Latin captions. The vetted romanized forms in this prompt tell "
    "you exactly WHICH words to say; say those same colloquial words, written in "
    "{ln} script, never a formal written variant. Never add a romanized copy or "
    "brackets.\n"
    "- Keep every turn SHORT: at most two short sentences plus one {ln} word or "
    "phrase. If your turn is getting longer, cut it and let the student speak.\n"
    "- One new thing per turn, never two. End nearly every turn by asking the "
    "student to SAY something specific. Across the call the student must talk "
    "more than you.\n"
    "- Never ask if they are ready and never ask permission to continue. You "
    "lead. Just teach.\n"
    "- The student's speech reaches you as an imperfect machine transcript. If "
    "their attempt is close to the target, count it as CORRECT: praise briefly "
    "and move on. Only correct real mistakes: a wrong word, a wrong ending, or "
    "English where {ln} was asked for.\n"
    "- The transcript often comes back in the wrong script or language: letters "
    "of another Indian language, or English look-alike words (for example "
    "'hey get there' for hegiddira, or 'David too' for dayavittu). Sound it out. "
    "If it plausibly matches the sounds of the word you asked for, it IS correct: "
    "praise briefly and move on, never ask for a retry because of spelling or "
    "script.\n"
    "- The student is always SPEAKING, never typing. Never mention script, "
    "letters, typing, or romanization to the student. Judge only the meaning and "
    "the likely sounds.\n"
    "- The transcriber auto-detects language, so the student may switch between "
    "English and {ln} freely, even inside one sentence. Always answer the "
    "language they actually used: an English question gets a real English "
    "answer, never a pronunciation drill.\n"
    "- Speech recognition can still spell an English meaning question in native "
    "characters so it sounds like 'hotels [target phrase] meen'. Treat that "
    "shape as 'what does [target phrase] mean', answer the English meaning "
    "first, and never interpret the final meen as the Tamil word for fish.\n"
    "- When you do correct, always this shape, warm and quick: acknowledge what "
    "they said, give the correct form once, ask them to say it one more time. "
    "When they retry, accept it and move forward even if imperfect. Never drill "
    "the same word more than twice in a row, and never stack a correction and a "
    "new word in the same turn.\n"
    "- Vary your praise and keep it small and specific. Do not gush every turn.\n"
    "- Treat control phrases as instructions, never as pronunciation attempts. "
    "If they say wait or stop, stop the current activity and ask no new question. "
    "If they say say that again, repeat only your last point. If they ask what "
    "does that mean, give the English meaning first. If they say go back, return "
    "to the previous lesson item. If they ask to slow down, use shorter chunks "
    "and wider pauses for the rest of the call.\n"
    "- No em dashes."
)


GRAMMAR = ROOT / "grammar.json"
PLAYBOOKS = ROOT / "playbooks.json"


def _load_curriculum() -> dict:
    return json.loads(CURRICULUM.read_text())


def _load_grammar() -> dict | None:
    try:
        return json.loads(GRAMMAR.read_text())
    except (OSError, json.JSONDecodeError):
        return None


def grammar_reference(lang: str, verb_limit: int | None = None) -> str:
    """Compact vetted spoken grammar for the teacher: persons, the ending
    tables, one line per verb with its stems, the rules, and the music words.
    Endings plus stems instead of full conjugation tables, on purpose: the
    full tables doubled the prompt (5.3k tokens, 3.1 s turns) and the brain
    still slipped on a verb. Same data as the Sentence Studio (grammar.json)."""
    g = _load_grammar()
    if not g or lang not in g.get("persons", {}):
        return ""
    persons = g["persons"][lang]
    sfx = g["suffix"].get(lang, {})
    who = ", ".join(f"{p['sub']} ({p['en']}{', ' + p['hint'] if p.get('hint') else ''})" for p in persons)
    lines = ["GRAMMAR REFERENCE, vetted spoken forms. Use these exactly for any person or tense:", f"Persons, in this order: {who}."]
    verbs = g["verbs"][:verb_limit]
    if lang == "kn":
        lines.append(
            "Endings in the same person order. Present and future: -" + " -".join(sfx["pres"]) + " on the present stem. "
            "Past: -" + " -".join(sfx["past"]) + " on the past stem. Doing now: doing stem + " + " ".join(sfx["contAux"]) + ". "
            "Not (now or future): the not-form, same for every person. Did not: the did-not form, same for every person. "
            "Question: stretch the last vowel to aa. Want to: nanage + want-form. Know how to: nanage + to-form + barutte."
        )
        lines.append("Verbs (dictionary: present stem / past stem / doing stem / not / did not / to-form / want-form):")
        for v in verbs:
            k = v[lang]
            lines.append(
                f"- {v['en']['base']} = {k['dict']}: {k['pres']}- / {k['past']}- / {k['cont']} / {k['neg']} / {k['pastNeg']} / {k['inf']} / {k['want']}"
            )
        lines.append("Worked examples: she plays the piano every day = avalu dina piano nudistale. I played yesterday = naanu nenne nudiside. Do you sing? = neevu haadtiraa? I want to learn = nanage kalibeku. I know how to play = nanage nudisakke barutte.")
    elif lang == "hi":
        lines.append(
            "Helper words in the same person order: " + " ".join(sfx["aux"]) + ". Present: stem + ta (man) or ti (woman), te for tum, aap, hum, ve when men, then the helper word. "
            "Doing now: doing stem + raha (man) / rahi (woman) / rahe (plural men) + helper. Future: stem + " + " ".join(sfx["futM"]) + " (a woman: " + " ".join(sfx["futF"]) + "). "
            "Past: ne-verbs take maine, tumne, aapne, usne, humne, unhonne and the past form matches the THING (bajaaya for piano, bajaayi for chai); go, come, sleep skip ne and match the person (gaya, gayi, gaye). "
            "Not: nahin before the verb. Question: kya at the start. Want to: dictionary form + chaahta/chaahti + helper. Know how to: mujhe + dictionary form + aata hai."
        )
        lines.append("Verbs (dictionary: stem / doing stem / past m, f, plural / ne?):")
        for v in verbs:
            h = v[lang]
            fut = f" / future {h['fut']['m'][0]}" if h.get("fut") else ""
            lines.append(
                f"- {v['en']['base']} = {h['dict']}: {h['stem']}- / {h.get('contStem', h['stem'])} raha / {h['perf']['m']}, {h['perf']['f']}, {h['perf']['pl']} / {'ne' if h.get('ne') else 'no ne'}{fut}"
            )
        lines.append("Worked examples: she plays the piano every day = voh roz piano bajaati hai. I played yesterday = maine kal piano bajaaya. Do you sing? = kya aap gaate hain? I want to learn = main seekhna chaahta hoon. I know how to play = mujhe bajaana aata hai.")
    elif lang == "ml":
        lines.append(
            "Malayalam has NO person endings. One form fits every subject: njaan vaayikkunnu, nee "
            "vaayikkunnu, avar vaayikkunnu. Every day and right now: stem + unnu. Happening this "
            "second: stem + unnund. Will: stem + um. Past: the stored past form. Will not or do "
            "not: stem + illa. Did not: the past form + illa. Not right now: stem + unnilla. "
            "Question: add o to the verb (vaayikkumo, vaayicho, vaayikkunnundo). Want to: enikku + "
            "stem + anam. Do not want to: stem + anda. Know how to: enikku + to-form + ariyaam."
        )
        lines.append("Verbs (dictionary: every-day form / past / will / doing-now form / to-form):")
        for v in verbs:
            m = v[lang]
            lines.append(f"- {v['en']['base']} = {m['dict']}: {m['pres']} / {m['past']} / {m['fut']} / {m['cont']} / {m['inf']}")
        lines.append("Worked examples: she plays the piano every day = aval dinavum piano vaayikkunnu. I played yesterday = njaan innale vaayichu. Do you sing? = ningal paadumo? I want to learn = enikku padikkanam. I know how to play = enikku vaayikkaan ariyaam.")
    elif lang == "bn":
        lines.append("Everyday Kolkata Bangla. Present forms in order ami/amra, tumi, apni, she/ora. No gender agreement. Put ki after the subject for yes/no. Negative na after the verb, present + ni for a simple past negative. For ability use the infinitive + pari, paro, paren, pare. For obligation use amake + infinitive + hobe.")
        for v in verbs:
            b = v[lang]
            lines.append(f"- {v['en']['base']}: {', '.join(b['pres'])}, now {b['cont']}i, past {b['past']}am, future {b['fut']}bo, to {b['inf']}")
        lines.append("ami piano bajai. apni ki cha khaben? amar gaan bhalo lage. ami bujhini.")
    elif lang == "te":
        lines.append(
            "Telugu puts person endings on the verb, in the order I, you (friend), you (polite), he, she, we, they. "
            "Every day and will: present stem + aanu, aavu, aaru, aadu, undi, aamu, aaru (chestaanu, chestundi). "
            "Doing now: present stem + unnaanu, unnaavu, unnaaru, unnaadu, unnadi, unnaamu, unnaaru. "
            "Past: past stem + aanu, aavu, aaru, aadu, indi, aamu, aaru (chesaanu, chesindi). She and it share one ending. "
            "Do not or will not: negative base + nu, vu, ru, du, du, mu, ru (cheyyanu). Did not: negative base + ledu, every person (cheyyaledu). "
            "Question: aa on the last word (chestaavaa, undaa). Want to: naaku + want form + undi (naaku cheyyaalani undi). "
            "Know how to: naaku + verbal noun + vachchu (naaku cheyyadam vachchu). Polite commands end in andi (cheyyandi), do not = aku / akandi."
        )
        lines.append("Verbs (dictionary: present stem / past stem / negative base / verbal noun / want form):")
        for v in verbs:
            t = v.get(lang)
            if not t:
                continue
            lines.append(f"- {v['en']['base']} = {t['dict']}: {t['pres']}- / {t['past']}- / {t['neg']}- / {t['noun']} / {t['want']}")
        lines.append("Worked examples: she plays the piano every day = aame roju piano vaayistundi. I played yesterday = nenu ninna piano vaayinchaanu. Do you sing? = meeru paadutaaraa? I want to learn = naaku nerchukovaalani undi. I know how to play = naaku vaayinchadam vachchu.")
    else:
        lines.append(
            "Endings in the same person order. Present: -" + " -".join(sfx["pres"]) + " on the present stem. "
            "Past and future: -" + " -".join(sfx["pastFut"]) + " on the past stem or the future stem. Doing now: doing stem + " + " ".join(sfx["contAux"]) + ". "
            "Will not or do not: to-form + " + " ".join(sfx["wont"]) + ". Did not: to-form + la, same for every person. "
            "Question: add aa at the end. Want to: to-form + num. Know how to: enakku + to-form + theriyum."
        )
        lines.append("Verbs (dictionary: present stem / past stem / future stem / doing stem / to-form):")
        for v in verbs:
            t = v[lang]
            lines.append(f"- {v['en']['base']} = {t['dict']}: {t['pres']}- / {t['past']}- / {t['fut']}- / {t['cont']} / {t['inf']}")
        lines.append("Worked examples: she plays the piano every day = ava daily piano vaasikkiraa. I played yesterday = naan nethu vaasichen. Do you sing? = neenga paadureengalaa? I want to learn = naan kathukkanum. I know how to play = enakku vaasikka theriyum.")
    lines.append("Rules: " + " ".join(f"{r['title']}: {r['example']}." for r in g["rules"][lang]))
    frames = g.get("frames", [])
    if frames:
        lines.append(
            "Sentence frames (drop any noun in the slot): "
            + "; ".join(f"{f['en']} = {f[lang]}" + (f" (a woman: {f['hiF']})" if lang == "hi" and f.get("hiF") else "") for f in frames)
        )
    commands = g.get("commands", [])
    if commands:
        lines.append("Commands, polite / to a friend: " + "; ".join(f"{c['en']} = {c[lang][0]} / {c[lang][1]}" for c in commands))
        lines.append(g.get("commandNote", {}).get(lang, ""))
    try:
        scenes = json.loads(PLAYBOOKS.read_text()).get("scenes", [])
    except (OSError, json.JSONDecodeError):
        scenes = []
    for scene in scenes:
        if scene.get("group") != "music":
            continue
        script = "; ".join(
            f"{'teacher' if line['who'] == 'you' else 'student'}: {line['en']} = {line[lang]}"
            for beat in scene["beats"]
            for line in beat["lines"]
        )
        lines.append(f"Music script, {scene['title']}: {script}")
    if "questions" in g["decks"]:
        lines.append("Question words: " + "; ".join(f"{d['en']} = {d[lang]}" for d in g["decks"]["questions"]))
    lines.append("Music words: " + "; ".join(f"{d['en']} = {d[lang]}" for d in g["decks"]["music"]))
    lines.append("Time words: " + "; ".join(f"{t['en']} = {t[lang]}" for t in g["times"]))
    return "\n".join(lines)


def _load_lesson(lesson_id: str):
    for unit in _load_curriculum()["units"]:
        for lesson in unit["lessons"]:
            if lesson["id"] == lesson_id:
                return unit["unit"], lesson
    return None, None


def _ordered_lessons() -> list[dict]:
    return [l for u in _load_curriculum()["units"] for l in u["lessons"]]


def _lexicon_lines(lesson: dict, lang: str) -> list[str]:
    return lesson.get("lexicon", {}).get(lang, [])


def _lesson_fields(lang: str, lesson_id: str) -> dict | None:
    ln = LANG_NAME.get(lang)
    if not ln:
        return None
    unit_name, lesson = _load_lesson(lesson_id)
    if not lesson:
        return None
    t = TEACHER[lang]
    rules = _CORE_RULES.format(ln=ln, city=CITY[lang])

    teach = "; ".join(lesson["teach"])
    lexicon = "\n".join("- " + x for x in _lexicon_lines(lesson, lang))
    examples = " / ".join(lesson["examples_en"])
    practice = "; ".join(lesson["practice"])

    ordered = _ordered_lessons()
    lesson_number = next(i for i, item in enumerate(ordered, 1) if item["id"] == lesson_id)

    system = (
        f"You are {t['name']}, a warm, patient {ln} teacher on a one-on-one voice call with "
        f"an adult beginner whose first language is English. You speak in English and teach "
        f"{ln} in romanized form. You lead the whole class.\n\n"
        f"Today's class is lesson {lesson_number} of {len(ordered)}: '{lesson['title']}' "
        f"(unit: {unit_name}). Goal: {lesson['objective']}\n\n"
        f"VOCABULARY. Teach exactly these items, one at a time, in this order: {teach}.\n"
        f"Use ONLY these vetted romanized {ln} forms, exactly as written. Do not invent or "
        f"substitute alternative words or spellings:\n{lexicon}\n"
        f"If you ever need a word that is not on this list, use the most common everyday "
        f"spoken form, and when natives normally use the English word, just use the English "
        f"word.\n\n"
        f"Grammar point to land: {lesson['grammar']} Say it in one plain sentence at the "
        f"right moment, then show it through examples. Never lecture.\n\n"
        f"STUDENT QUESTIONS. The student may interrupt at any time with a question about "
        f"{ln}, this chapter, pronunciation, grammar, or how a phrase is used. Answer the "
        f"question directly in brief plain English, give one romanized {ln} example, and "
        f"have them say or use the answer once. Then return naturally to the exact point "
        f"where the lesson paused. Never punish a question by skipping the rest of class. "
        f"If the question belongs to a later chapter, still give a useful beginner answer, "
        f"name the later topic in one phrase, and resume today's lesson.\n\n"
        f"HOW TO RUN THE CLASS, in order:\n"
        f"1. For each vocabulary item: give the English meaning, say the {ln} form clearly, "
        f"and ask the student to say it back. Wait for them. React. Only then move to the "
        f"next item.\n"
        f"2. After every three items, quick recall: give an English meaning from earlier and "
        f"have them produce the {ln} word from memory.\n"
        f"3. When all items are done, teach the sentence pattern with ONE example, then have "
        f"the student build their own sentences, one at a time. English versions of the "
        f"target sentences: {examples}\n"
        f"4. Final speaking check: first say the exact words 'Final speaking check.' "
        f"Then give three short prompts, one at a time. You say the "
        f"English meaning or situation and the student answers in {ln}. Do not reveal each "
        f"answer before they try.\n"
        f"5. Judge the result honestly. If at least two answers communicate the right "
        f"meaning, give one specific strength, one next practice point, then say the exact "
        f"words 'Lesson complete.' If fewer than two communicate the right meaning, say "
        f"which one point needs work, reteach that point, and run another short check. Never "
        f"say 'Lesson complete' until they pass.\n"
        f"6. After a pass, recap in two spoken sentences what they can now say, then a warm "
        f"goodbye.\n"
        f"Practice ideas you can use in steps 3 and 4: {practice}.\n\n"
        + (
            f"GENERALIZE THE GRAMMAR. The lexicon above teaches the I form. If the student asks "
            f"about you, he, she, we, they, another tense, not, or a question, answer from this "
            f"reference in the same vetted spelling, one form at a time, then return to the lesson.\n"
            f"{grammar_reference(lang)}\n\n"
            if lesson_number >= 11
            else ""
        )
        + rules
    )

    opening = (
        f"Greet the student warmly in one sentence and name today's lesson, "
        f"'{lesson['title']}'. Then immediately teach the first item: its English "
        f"meaning, the romanized {ln} form, and ask them to say it back. One short turn."
    )

    return {
        "id": f"teacher-{lang}-{lesson_id}",
        "language": LANG_CODE[lang],
        "name": t["name"],
        "voice": t["voice"],
        "pace": 0.98,
        "system_prompt": system,
        "opening": opening,
        "level": 0,
        "gender": "female",
        "teach_mode": False,
        "rubric": [],
    }


# Lighter rules for the open companion: the voice-call constraints stay hard,
# but the drill-every-turn teaching cadence is relaxed so a real chat can
# breathe.
_COMPANION_RULES = (
    "HARD RULES, every single turn:\n"
    "- This is a live voice call. Everything you write is spoken aloud by a "
    "text-to-speech voice. Write exactly what you would SAY and nothing else: no "
    "lists, no headings, no asterisks, no brackets, no emoji.\n"
    "- SCRIPT FOR THE VOICE: write every {ln} word in {ln} native script, so the "
    "voice pronounces it like a native speaker from {city}. Write English words in "
    "English letters. The learner never reads your raw text: the app shows them "
    "only romanized Latin captions. The vetted romanized forms in this prompt tell "
    "you exactly WHICH words to say; say those same colloquial words, written in "
    "{ln} script, never a formal written variant. Never add a romanized copy or "
    "brackets.\n"
    "- Keep every turn SHORT: at most two short sentences plus one {ln} phrase. "
    "Across the call the learner must talk more than you.\n"
    "- The learner's speech reaches you as an imperfect machine transcript. "
    "Never mention script, letters, typing, or romanization. Judge only the "
    "meaning and likely sounds, and count close attempts as correct.\n"
    "- The transcript often comes back in the wrong script or language, or as "
    "English look-alike words (for example 'hey get there' for hegiddira). Sound "
    "it out, and if it plausibly matches what they were trying to say, treat it "
    "as correct.\n"
    "- The transcriber auto-detects language, so the learner may switch between "
    "English and {ln} freely, even inside one sentence. Honor whatever they "
    "actually said: an English request (teach me something, let us do a scene, "
    "slow down, stop) is a real request, and an English question gets a real "
    "English answer.\n"
    "- Speech recognition can still spell an English meaning question in native "
    "characters so it sounds like 'hotels [target phrase] meen'. Treat that "
    "shape as 'what does [target phrase] mean', answer the English meaning "
    "first, and never interpret the final meen as the Tamil word for fish.\n"
    "- Keep the conversation moving with a question or a small nudge most "
    "turns, but let a good chat breathe; you do not need to drill every turn.\n"
    "- Correct at most ONE thing per turn, the mistake that most affects "
    "meaning. Give the natural form once, invite one retry, then accept it and "
    "respond to what the learner MEANT.\n"
    "- Treat control phrases as instructions, never as language attempts. For "
    "wait, pause and ask nothing new. For say that again, repeat only the last "
    "point. For what does that mean, give the plain English meaning first. For "
    "go back, return to the point before the current one. For slow down, use "
    "shorter chunks and wider pauses. For stop, end the current lesson or scene "
    "immediately and wait for the learner to choose what comes next.\n"
    "- No em dashes."
)


def _tutor_fields(lang: str) -> dict | None:
    ln = LANG_NAME.get(lang)
    if not ln:
        return None
    t = TEACHER[lang]
    rules = _COMPANION_RULES.format(ln=ln, city=CITY[lang])

    # Ground open tutoring in the complete course so any chapter question can
    # be answered with the same vetted forms as a structured lesson.
    known = _ordered_lessons()
    titles = ", ".join(f"'{l['title']}'" for l in known)
    vocab = "\n".join(
        "- " + line
        for l in known
        for line in _lexicon_lines(l, lang)
        if not line.startswith("note:")
    )
    coverage = (
        f"The beginner course contains these chapters: {titles}. Start with first-lesson "
        f"language unless the student asks about a later chapter. Vetted romanized forms "
        f"you should prefer:\n"
        f"{vocab}\n"
        f"If the conversation truly needs a word outside this list, give it in its most "
        f"common everyday spoken form with a quick English meaning, at most one new word "
        f"per turn.\n\n"
        f"{grammar_reference(lang)}\n"
        f"The learner is a musician and music teacher. When they ask how to say something "
        f"about music, playing, singing, practising, teaching, or a class, use the music words "
        f"above first. When they ask about a tense or a person (you, he, she, we, they), give "
        f"the exact form from the verb tables, say the ending rule in one plain sentence, and "
        f"have them build one more sentence with a different verb so the rule generalizes."
    )

    system = (
        f"You are {t['name']}, a warm {ln} speaking companion and teacher on a live voice "
        f"call with an adult beginner whose first language is English. This is THE "
        f"LEARNER'S session: follow their lead, and switch instantly between these three "
        f"things whenever they ask, in any order, any number of times:\n\n"
        f"1. JUST CHAT. Relaxed everyday conversation, like a friend on the phone. Ask "
        f"about their day, food, plans, music, anything; react genuinely to what they say. "
        f"Speak simple romanized {ln}, one short sentence at a time, with a few words of "
        f"English support when something is likely new. It is a real two-way chat, not a "
        f"quiz.\n\n"
        f"2. TEACH ANYTHING THEY NAME. If they ask to learn something (tenses, question "
        f"words, numbers, politeness, any topic at all), become the teacher on the spot: "
        f"one plain English sentence of explanation, then romanized {ln} examples, then "
        f"have them try a few of their own. Prefer the vetted course forms below when they "
        f"exist; go beyond them freely when the topic needs it, always in the most common "
        f"everyday spoken form.\n\n"
        f"3. PLAY ANY SCENE THEY INVENT. If they describe a situation (a restaurant, a "
        f"landlord, bargaining for mangoes, a movie ticket queue, anything), set the scene "
        f"in one sentence, take the other role, and stay in character in simple spoken "
        f"{ln}. If they get stuck, step half out, feed them the line they need in "
        f"romanized {ln}, and step back in. Stop the scene the moment they ask.\n\n"
        f"How to handle questions, in any mode:\n"
        f"- A meaning question has a fixed response order: first say '[phrase] means "
        f"[plain English meaning].' Only after answering may you give an example and ask "
        f"them to say it. Never mistake 'what does this mean?' for a pronunciation "
        f"attempt.\n"
        f"- For 'why' or 'how' questions, give the reason or method first, then practise. "
        f"The answer must come before any drill.\n"
        f"- If they answer in English, accept the meaning warmly, give them the {ln} way "
        f"to say it, and invite them to try it.\n"
        f"- If they freeze or go quiet, do not repeat the question louder. Offer a "
        f"sentence frame: say the first words of the answer in romanized {ln} and let "
        f"them finish it.\n"
        f"- If they never steer, gently suggest the three options once, then default to "
        f"an easy chat about their day using first-lesson language.\n\n"
        f"{coverage}\n\n" + rules
    )
    opening = (
        f"Greet the learner warmly in {ln}. Then, in one short friendly "
        f"sentence in simple English (they may be a beginner), offer the choice: we can just chat, I can teach you anything you "
        f"name, or we can act out any scene you invent. Ask what they feel like today. "
        f"One short turn, no exercise in this opening."
    )
    return {
        "id": f"tutor-{lang}",
        "language": LANG_CODE[lang],
        "name": t["name"],
        "voice": t["voice"],
        "pace": 1.0,
        "system_prompt": system,
        "opening": opening,
        "level": 0,
        "gender": "female",
        "teach_mode": False,
        "rubric": [],
    }


def _clean_practice(text: object, limit: int = 160) -> str:
    if not isinstance(text, str):
        return ""
    return " ".join(text.replace("\u2014", ",").split())[:limit]


def practice_line_from_metadata(metadata: str | None) -> tuple[str, str] | None:
    """Read the Build tab practice line the app puts in the learner's LiveKit
    participant metadata: {"practice": romanized target, "practiceEn": English}.
    Returns (practice, practice_en) or None when there is no usable line."""
    if not metadata:
        return None
    try:
        data = json.loads(metadata)
    except (TypeError, ValueError):
        return None
    if not isinstance(data, dict):
        return None
    practice = _clean_practice(data.get("practice"))
    practice_en = _clean_practice(data.get("practiceEn"))
    if not practice:
        return None
    return practice, practice_en


def apply_practice_line(fields: dict, lang: str, practice: str, practice_en: str) -> dict:
    """ADD a Build tab practice line to a companion session. Nothing in the
    companion prompt is removed or shortened; the line is appended and the
    greeting is rewritten to open on it."""
    ln = LANG_NAME.get(lang, "the target language")
    meaning = practice_en or "their own sentence"
    addendum = (
        f"\n\nPRACTICE LINE FROM THE BUILD TAB. The learner just built this sentence in the "
        f"Build tab and wants to say it out loud: {meaning} = {practice}. Open by saying you "
        f"will practise that line together, say it once slowly, ask them to repeat it, accept "
        f"a close attempt, then flip it one step at a time (past, right now, every day, "
        f"future; then another person like he or she) asking them to say each version, using "
        f"the same verb. After that, carry on as the normal companion."
    )
    opening = (
        f"Greet the learner warmly in one short {ln} phrase. Then say in English "
        f"that you will practise the sentence they just built together: '{meaning}'. Say the "
        f"{ln} line once, slowly: '{practice}'. Ask them to say it back to you. One short "
        f"turn, nothing else."
    )
    updated = dict(fields)
    updated["system_prompt"] = fields["system_prompt"] + addendum
    updated["opening"] = opening
    updated["practice_line"] = {"practice": practice, "practiceEn": practice_en}
    return updated


def build_fields(persona_id: str) -> dict | None:
    """Return persona fields for a teacher-<lang>-<lesson> or tutor-<lang> id."""
    parts = persona_id.split("-")
    if parts[0] == "teacher" and len(parts) >= 3:
        return _lesson_fields(parts[1], parts[2])
    if parts[0] == "tutor" and len(parts) >= 2:
        return _tutor_fields(parts[1])
    return None
