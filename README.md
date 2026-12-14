# Maatu

Learn to speak Kannada, Hindi, Tamil, Malayalam, Telugu and Bengali (and everyday French). Two halves that feed each other:

**Talk.** Live voice calls with AI characters in real Indian situations (auto stand, delivery gate, chai stall, kirana, market, clinic, landlord, salon, airport, customer care, music classroom), plus a 16 lesson beginner course and an open companion who will chat, teach any topic on request, or act out any scene you invent. Sarvam Saarika hears you, Sarvam Bulbul V3 answers, over LiveKit.

**Voice & scene.** Pick a translation language, everyday or formal register and adaptive or extended pauses. Preferences are local. A translation is a one-off replay, leaving the lesson in its chosen language. French uses its own realtime detector and a device voice for French translations from Indian calls. The custom scene builder passes an optional fictional role, goal and complication to the companion. Scene details are not stored in preferences.

**Build.** The Sentence Path: tap who, action, what, when with illustrated word tiles and get the spoken line in Kannada, Hindi, Tamil, Malayalam, Telugu, Bengali or French, in beats you can read aloud, then flip the tense or the person. Below it, one practice tool at a time:

- **Review** saved lines on a spaced schedule (0, 1, 3, 7, 14 days)
- **Check** any line you type or speak; every fix is tagged (tense, gender, verb, word order, missing word) with the reusable rule
- **Build** a sentence by tapping who, what, when; the verb ending lights up
- **Shapes** dock a stem to an ending, tens to units, short vowel to long
- **Frames** 20 everyday sentence shapes with a slot for any word
- **Scenes** 16 scripted two-sided conversations, including teaching the major scale and the circle of fifths
- **Commands** what a teacher says, polite and to a friend
- **Flip** one verb through every person and tense
- **Rules** eight per language
- **Decks** 167 words with memory tricks, music first

Everything is romanized Latin, colloquial spoken register (Bangalore, Delhi, Chennai, Kochi, Hyderabad, Kolkata), never native script and no plural endings for beginners. Studio forms come from shared tables in `grammar.json` and `playbooks.json`, which the voice teacher reads too, so the class and the studio can never disagree.

## Where things live

- Plan and briefs: `docs/plan/`
- Standing rules: `CLAUDE.md`
- Status and milestones: `TASKS.md`
- Every default chosen without asking: `DECISIONS.md`
- Frontend: Next.js PWA at the repo root, deploys to Vercel from the `main` branch. Deep links: `/?lang=te&mode=build` (modes: build, course, scenes, chat). `npm run check` builds every situation line in every language
- Voice agent: `agent/` (Python, livekit-agents), hosted on LiveKit Cloud (agent CA_qEYzC3PqfR2e, India region, free Build plan). Redeploy with `PRODUCTION=1 scripts/deploy_cloud_agent.sh`. Calls ask for the worker named `maatu-studio`; a copy run on a Mac registers as `maatu-local` and only answers test probes (`scripts/e2e_voice_probe.py --agent maatu-local`). Language codes, cities, teachers and voices: `languages.json`.

Live at https://maatu.vercel.app

A Nathaniel School of Music project by Jason Zac.

### Quiet Coach · 0.2.1

One learner reply can arrive as several final caption segments. Group them until the partner replies, a standalone control starts or the call ends. Keep repeated attempts with distinct segment IDs. The call clock shows when the first final fragment arrived. Timestamps are approximate. No new microphone recording or polling is involved.

Grammar is the fraction of assessed replies marked grammatically acceptable. Show the percentage after three assessments. English translation, code-switching, uncertain recognition and style suggestions do not count. Word match is a separate text exercise against a supplied repetition prompt. It uses word edits divided by the total longer token counts across drills. The coach has no audio pronunciation score. Both measures are estimates and the learner can inspect the source text.

Run the offline regression suite with npm run check. The coach cases include split location descriptions, retries, controls, short samples, word ordering, meaning-changing numbers, an extended call and a constrained Bengali agreement table.
