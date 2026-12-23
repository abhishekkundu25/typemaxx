# What makes typing practice work, and what fettle should change

Research date: 24 December 2026. Papers, reports, source code and our own numbers only.

**Short answer.** Nobody has shown that training your weak letter combinations makes ordinary typing faster. Old classroom reviews say special drills lose to ordinary prose. One lab study shows that practised pairs do get faster, at least within the hour. So fettle's idea is plausible but unproven, and the best next step is to let it test itself.

"Own analysis" marks numbers we computed for this note. The method is at the end.

## What to add or change, in order

### 1. Test whether the drills work

- **What.** Choose the weak spots, then train a random half. Check both halves days later, in ordinary text that targets neither.
- **Evidence for the problem: strong.** Weak spots get better without training, because an extreme score is partly bad luck. In our own analysis, each person's three slowest pairs were 78% slower than their average. In the other half of the same person's text they were only 21% slower. Most were seen once per half, so fettle's scores should fall back less.
- **Today.** Every counted run updates the model, drills and repeated texts included ([app.ts:267](../../src/app.ts#L267)). A pair can cool from luck, or from a few minutes of repetition.
- **Size.** Medium.
- **Measure.** Trained minus untrained change in pace and misses, after at least a day.

### 2. Make varied text the main dose, and drills the small one

- **What.** Alternate each adapt text with an ordinary one. In drills, show the bare gram once, not twice in every five.
- **Evidence: moderate.** See question 2. No study gives the right ratio, so alternating is our guess.
- **Today.** At least 70% of adapt words hold a target ([text.ts:32](../../src/core/text.ts#L32)). Drills are two bare grams, then three words ([text.ts:43](../../src/core/text.ts#L43)).
- **Size.** Small.
- **Measure.** Weekly speed on quotes, comparing weeks with each mix.

### 3. Add a push run

- **What.** A pace marker 1 to 2 wpm above your *recent* speed, with errors tolerated. Repeat the text until you reach the pace, then get a new text. Follow with a run at a comfortable speed.
- **Evidence: moderate from old typing classes, contradicted by lab work.** See question 3.
- **Today.** No pace target. Results compare you with your best ever ([wording.ts:43](../../src/ui/results/wording.ts#L43)), which is usually a lucky run.
- **Size.** Medium.
- **Measure.** Speed and accuracy on normal runs the next day.

### 4. Rank weak spots by time lost in real English

- **What.** Multiply the cost per occurrence by how often the gram occurs in English.
- **Evidence: none from trials.** It is arithmetic: fixing a rare triple saves almost nothing. Amphetype already [weights by count](https://gitlab.com/franksh/amphetype/-/blob/ae8a31bb6bf61d4c262ee3af40f45bc5a025b695/amphetype/StatWidgets.py#L89).
- **Today.** Ranked by cost per occurrence only ([weakness.ts:100](../../src/core/weakness.ts#L100)). Counts from our own texts cannot stand in for English, because plain text picks every listed word equally often ([text.ts:143](../../src/core/text.ts#L143)).
- **Size.** Small. It needs a frequency table.
- **Measure.** Predicted seconds saved per 1,000 keys, against the real change.

### 5. Ask for different evidence by gram length

- **What.** Trust pairs sooner and letters later. Let a triple outrank its pair only after many sightings.
- **Evidence: moderate (own analysis).** See the table under question 1.
- **Today.** One minimum of 3 sightings and one prior of 10 for all lengths ([weakness.ts:18](../../src/core/weakness.ts#L18)).
- **How much it matters.** Simulated typists with no weakness of their own still got six targets. Only 12% to 19% of those were weak again in a second history of the same typist. With five real weaknesses it was 74% to 88%. Median heat was 0.21 to 0.38 for the first group and 0.48 to 0.55 for the second. So adapt should also be able to say "nothing stands out" and give ordinary text.
- **Size.** Small. Start with priors near 20 for letters and 5 for pairs, then tune on real exports.
- **Measure.** How many of today's top six are still in the top twelve next week, untrained.

### 6. Bring weak spots back on later days

- **What.** Retire a spot only after it holds up on two later days (two is our guess).
- **Evidence: moderate.** See question 4.
- **Today.** Heat has no dates. A spot leaves as soon as its number drops.
- **Size.** Medium. The model needs a date per gram.
- **Measure.** Share of retired spots that return within a month.

### 7. Show the cost of starting a word

- **What.** One number: time into the first letter, divided by time between letters. If it is high, suggest quotes and reading ahead.
- **Evidence: strong that it matters, none that it can be trained.** Starting words took 25% of typing time in our own analysis. The ratio is a stable trait (split-half r = 0.74).
- **Today.** Time across a space is dropped ([weakness.ts:196](../../src/core/weakness.ts#L196)).
- **Size.** Small.
- **Measure.** The ratio itself, over weeks.

### 8. Show rollover, but do not drill it

- **What.** The share of keys pressed before the last one is released.
- **Evidence: strong as a marker of speed, none as training.** See question 5.
- **Today.** Typing uses key-down only ([field.ts:56](../../src/ui/stage/field.ts#L56)).
- **Size.** Small to medium. It must stay inside the keystroke budget.
- **Measure.** Whether rollover rises before speed does, or only with it.

### 9. Train the keys you confuse

- **What.** Learn which wrong key was hit. When two neighbours are often swapped, such as r and t, give words that hold both.
- **Evidence: weak.** The same 1974 review that rejects letter-sequence drills [recommends this one](https://files.eric.ed.gov/fulltext/ED107884.pdf) (p. 15). It says hitting a nearby key is the cause of most errors. It argues from how people learn to tell similar things apart, and cites no trial. It also recommends sentences full of capitals for badly timed Shift.
- **Today.** Each stroke records the typed key ([types.ts:47](../../src/core/types.ts#L47)), but the model keeps only that it was a miss. Capitals are folded to lower case.
- **Size.** Medium.
- **Measure.** Swaps per 1,000 keys for that pair, in ordinary text.

## What fettle already does right

- It learns pairs, which carry most of the usable timing signal, and stops at three letters.
- Adapt uses real words and mixes up to six targets.
- It counts slowness as well as misses, and distrusts thin evidence.
- It shows text ahead, which skilled typists need.

## What not to build

| Idea | Why not |
|---|---|
| Four-letter grams | Almost no extra signal, far less data |
| Weak spots for each space-and-letter pair | The personal signal is weak: about 76 sightings each for a reliable estimate |
| Rhythm drills, repeating mistyped words, demanding perfect copy | All listed as [ineffective](https://files.eric.ed.gov/fulltext/ED107884.pdf) in a 1974 review |
| A timer for rests of a few seconds | The gain [vanished within seconds](https://pmc.ncbi.nlm.nih.gov/articles/PMC12595466/) after training (finger sequences, not typing) |
| Finger-placement lessons for people who already type | [No speed difference](https://userinterfaces.aalto.fi/how-we-type/resources/HowWeType_CHI16.pdf) between 13 touch typists and 17 others |

## Findings by question

### 1. Unit of practice

**Typing.** Skilled typists handle a familiar word as one unit in memory, while a nonword [loads memory roughly letter by letter](https://repository.essex.ac.uk/26184/1/Yamaguchi_Logan_JEPLMC_AcceptedDraft.pdf). Key timing follows letter, pair and triple frequency. Across 346 online typists the mean correlations were [−0.410, −0.280 and −0.220](https://www.crumplab.com/publications/Crump/files/4991/Behmer%20and%20Crump%20-%202017%20-%20Crunching%20big%20data%20with%20finger%20tips%20How%20typists%20t.pdf). Faster typists leaned less on letters and slightly more on pairs and triples.

Own analysis, 12,500 people:

| Unit | Timing variance explained in new people | Sightings for reliability 0.5 | For 0.8 |
|---|---|---|---|
| Letter | 6.8% | 19 | 76 |
| Pair | 16.5% | 4 | 16 |
| Triple | 19.9% | 3 | 12 |
| Four letters | 20.8% | – | – |
| Word and position | 20.9% | – | – |

"Reliability" here is about personal weakness, after removing what is slow for everyone. The triple row flatters triples, because most of its signal belongs to the pair inside. To show that a triple is worse than its pair takes about 18 sightings for 0.5 and 72 for 0.8.

**How long that takes.** With the `english 1k` list, the median triple needs about 31,000 keys for 10 sightings. That is about 105 minutes at 60 wpm. The median pair needs about 7,800.

**Longer grams and spaces.** We found no study that trained grams longer than three against shorter ones, and none that trained transitions across a space.

### 2. Bare drills, real words or prose

**Typing, against drills.** Leonard West reviewed decades of classroom studies. His 1974 report says no special content or letter sequence was ever found to beat [ordinary prose](https://files.eric.ed.gov/fulltext/ED107884.pdf). It calls letter-sequence drills for accuracy "totally useless". It accepts nonsense drill only for the first few seconds at a new reach. It does recommend words that mix two confused neighbouring keys, and practice loaded with capitals or punctuation for people who get those wrong (item 9). His 1971 review adds that repetition itself had been tested directly by [only one small study](https://files.eric.ed.gov/fulltext/ED051377.pdf), which found no advantage.

Limits: these are secondary summaries, mostly of classroom learners on typewriters. Nothing he describes picks targets from each person's own keystroke timing.

**Typing, for drills.** [Crump and Logan](https://www.crumplab.com/publications/Crump/files/3903/Crump%20and%20Logan%20-%202010%20-%20Episodic%20contributions%20to%20sequential%20control%20Lear.pdf) had 32 skilled typists (mean 78 WPM) practise 20 words, 24 times each, on a normal keyboard. Afterwards:

- Practised pairs were 12 ms faster than unpractised pairs.
- Pairs inside a practised word were 14 ms faster than other pairs.
- New words made from practised letters gained only 5 ms, and that gain was gone by the second test block.
- Words made from other letters showed no reliable gain.

So practice helps what you practise, and spreads little. The test came in the same session, so it says nothing about lasting gains.

**Other skills.** A meta-analysis of 37 transfer studies found that practising parts [did not generally hurt](https://doi.org/10.1177/0018720812451994) when the parts run in sequence, but did when they run at the same time (abstract only). Typing is a bit of both.

### 3. Speed against accuracy

**Typing.**

- West's reviews say to separate the two: long spells of forced speed with loose error limits, then [shorter spells of accuracy](https://files.eric.ed.gov/fulltext/ED018630.pdf). Accuracy comes from typing slightly below the speed at which errors pile up.
- He also reports [almost no relation](https://files.eric.ed.gov/fulltext/ED107884.pdf) between speed and accuracy. Newer data disagree. Among 168,960 online volunteers, faster typists [made and corrected fewer mistakes](https://userinterfaces.aalto.fi/136Mkeystrokes/resources/chi-18-analysis.pdf) (r = −0.40 with keystrokes per character).
- There is a ceiling on pushing. Skilled typists [could not go faster than 100 ms per key](https://doi.org/10.1037/a0030512) when trading accuracy for speed (abstract only).

**Other skills.** Lab studies weaken the case for pushing. Speed instructions improved performance during practice, but [the knowledge gained was the same](https://pmc.ncbi.nlm.nih.gov/articles/PMC9588023/) later. Another study, on fixed key sequences, found [stronger sequencing](https://doi.org/10.1080/00222895.2018.1528202) after speed instructions (abstract only).

**Correcting errors.** Typists slow down after their own real errors [even when the screen hides them](https://www.crumplab.com/publications/Crump/files/3899/Logan%20and%20Crump%20-%202010%20-%20Cognitive%20Illusions%20of%20Authorship%20Reveal%20Hierarchi.pdf). We found no trial of forced correction against free correction.

### 4. Schedule

**Typing.**

- *Session length.* [Baddeley and Longman](https://gwern.net/doc/psychology/spaced-repetition/1978-baddeley.pdf) trained 72 postal workers, 18 per schedule. After a nominal 60 hours, one hour a day gave 79.31 correct keystrokes per minute. Two 2-hour sessions a day gave 64.78. The fastest group liked its schedule least, so do not judge practice by how it feels.
- *Retention.* About 30% of speed was lost over nine months without practice, mostly in the first three.
- *Spacing repeats.* Typists who practised nonwords with about 60 trials between repeats later typed them at [170 ms per key](https://repository.essex.ac.uk/26184/1/Yamaguchi_Logan_JEPLMC_AcceptedDraft.pdf). With 20 trials between, it was 180 ms, and for new nonwords 197 ms (24 typists, same session).

No study here tested sessions of 5 to 30 minutes. Any daily dose fettle suggests would be a guess.

**Other skills.**

- *Mixing.* Interleaving beat blocking for retention in the laboratory (SMD 0.92). In applied settings the effect was [small and not significant](https://pmc.ncbi.nlm.nih.gov/articles/PMC11237090/) (0.23, 95% CI −0.16 to 0.62).
- *Spreading out.* Players of an online game who spread their first ten plays over more than a day [did better afterwards](https://eprints.whiterose.ac.uk/id/eprint/83582/1/stafford_and_dewar_postprint.pdf), but only slightly (d = 0.11, observational).
- *Plateaus.* One reanalysis links dips to [trying new methods](https://doi.org/10.1111/cogs.12412) before a leap (abstract only).

### 5. What separates fast typists

All of this is typing evidence, and all of it is correlation.

| Trait | Evidence | Can a browser see it? | Shown to be trainable? |
|---|---|---|---|
| Rollover | [r = 0.73 with speed](https://userinterfaces.aalto.fi/136Mkeystrokes/resources/chi-18-analysis.pdf). Fastest 10%: 49.9% of keys. Slowest 10%: 7.6% | Yes, with key-up | No study found |
| Number of fingers | [r = 0.38](https://userinterfaces.aalto.fi/136Mkeystrokes/resources/chi-18-analysis.pdf), but [r = 0.157](https://pmc.ncbi.nlm.nih.gov/articles/PMC9356123/) in 1,301 French students | No | No study found |
| Same finger for the same key | [Predicts speed](https://userinterfaces.aalto.fi/how-we-type/resources/HowWeType_CHI16.pdf) in 30 people | No | No study found |
| Hand alternation | About [5–20 ms faster](https://userinterfaces.aalto.fi/136Mkeystrokes/resources/chi-18-analysis.pdf), but slower for slow typists | Only by assuming standard fingering | It belongs to the text, not the typist |
| Same key, same timing | [Related to skill](https://pubmed.ncbi.nlm.nih.gov/6237168/), 17 to 104 net wpm (abstract only) | Yes | No study found |
| Reading ahead | [Related to skill](https://pubmed.ncbi.nlm.nih.gov/6237168/) (abstract only) | Yes, by hiding text | No study found |

Rollover may be mostly a result of speed. Fast typists hold keys for about 104 ms and press a new one every 122 ms, so overlap is almost forced. That reading is ours.

fettle's `consistency` score measures an even pace over the run ([metrics.ts:105](../../src/core/metrics.ts#L105)). The research trait is different: the *same* keys taking the same time on each occasion. In our own analysis that was only weakly related to speed (0.17).

### 6. Goals and feedback

**Typing.** The evidence conflicts.

- Among 60 students, wanting to type fast went with higher speed, [but only for those who had taken a typing class](https://www.humanw.tu-darmstadt.de/media/orgpsy/keithericsson2007_preprint.pdf).
- In a preregistered study of 1,301 students, fast and slow groups [did not differ in deliberate practice](https://pmc.ncbi.nlm.nih.gov/articles/PMC9356123/) (p = 0.70). They did differ in time spent typing.
- West recommends a personal goal [1–2 wpm above your last speed](https://files.eric.ed.gov/fulltext/ED107884.pdf), and knowing at once whether you met it.

Both student studies only observed people, so neither shows cause.

**Other behaviour.** Across 141 papers of randomised trials, setting goals had a [small positive effect](https://doi.org/10.1037/ccp0000260), d = 0.34 (abstract only). That is behaviour change, not motor learning.

### 7. What other trainers do

| Trainer | Unit and score | How it picks text | When is it learned? |
|---|---|---|---|
| [keybr](https://github.com/aradzie/keybr.com/blob/05a37bc5265f65ff538c59c613db29442f345d51/packages/keybr-lesson/lib/guided.ts) | Letters. Smoothed time against a target speed. Misses are counted but not scored | Words, or word-like strings, that hold the one weakest letter | When the letter reaches the target, 35 wpm by default. Then a new letter unlocks |
| [Monkeytype weakspot](https://github.com/monkeytypegame/monkeytype/blob/b03a2876651ae88743037329418e94128a29a317/frontend/src/ts/test/weak-spot.ts) | Letters. Moving average of time, plus 5,000 ms per miss | Best scoring of 20 random words | Never. Scores live in page memory |
| [Monkeytype practise words](https://github.com/monkeytypegame/monkeytype/blob/b03a2876651ae88743037329418e94128a29a317/frontend/src/ts/test/engine/practise-words.ts) | Missed words, missed words with the word before, or slow words | Shuffled repeats from the last test | Never |
| [ngram-type](https://github.com/ranelpadon/ngram-type/blob/b31347e82df2e8cc6167b7e09fef0a58ce38f4f7/app.js) | Fixed lists of common 2, 3 and 4-letter grams, and words. No personal score | Bare grams, repeated | When a line passes 40 wpm and 100% accuracy by default |
| [Amphetype](https://gitlab.com/franksh/amphetype/-/blob/ae8a31bb6bf61d4c262ee3af40f45bc5a025b695/amphetype/StatWidgets.py) | Keys, triples and words. "Damage" is count × time² × (1 + miss rate) | The user sends a list to the lesson maker | The user decides |
| [TypeRacer](https://blog.typeracer.com/2011/12/16/ghost-racing-and-practice-racetracks) | None found | Race a replay of your last run on the same text | When you beat it |

None of the code or pages we read cites a test of its method. fettle lacks two things here: Amphetype's weighting by count, and keybr's fixed bar for "learned".

## Could not verify

- **The studies behind West's claims.** We read his reviews, not the trials. Two relevant theses (Mach 1971, Shannon 1980) were blocked to us. We did not find the Army comparison he cites (Showell 1972), which ranked his method first of ten.
- **Preview span in characters.** We could not open Salthouse's full papers.
- **Any controlled trial of adaptive weak-key practice.** We found none.

## Open questions

- Does practising with hidden letters widen how far a typist reads ahead, and does speed follow? Ahead mode was built on 24 December 2026 without a trial to point to. "Starting a word" on ordinary runs is the number to watch.

- Does a trained weak spot stay fast in ordinary text a week later? Item 1 answers this for fettle's own users.
- Is a miss really worth five strokes ([weakness.ts:22](../../src/core/weakness.ts#L22))? Exports could tell us.
- How many minutes a day are enough for someone who already types well?

## Method of our own analysis

Data: the [136M Keystrokes dataset](https://userinterfaces.aalto.fi/136Mkeystrokes/) by Dhakal, Feit, Kristensson and Oulasvirta, free for research and non-commercial use. We took the first 20,729 participant files, not a random sample. We kept sentences typed without any error or correction, lower-case letters and spaces, and gaps under 1.5 seconds. That left 2,068,046 gaps from 12,500 people with at least 60 each.

Timing was logged and centred on each sentence or person. Variance explained was measured on people left out of the averages. Personal signal is the covariance of the same gram, for the same person, in different sentences. Error-free sentences say nothing about misses, and each person typed only a few minutes.

The simulation in item 5 used the synthetic typists of `src/core/weakness.fixture.ts`: 20 per group, 5 to 40 runs of 50 words from `english 1k` (10 to 40 for the group with weaknesses). Real typists vary in other ways, so read it as a warning and not as a rate.

Coverage figures count each word in the repo's list once, as plain text draws them.
