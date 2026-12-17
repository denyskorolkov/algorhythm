# Algorhythm

Some words in a LeetCode statement give away the algorithm. Others look the same and lead you into the wrong one.

Algorhythm reads the statement, highlights both kinds, and lets you check your solution on the same page.

**[Open the page](https://algo.routinerun.com/)** · [Русская версия](README.ru.md)

- A **marker** is a phrase that votes for a pattern: "contiguous subarray" votes for a sliding window.
- An **antimarker** takes the vote back: `-1000 <= nums[i]` breaks the window and sends you to prefix sums.

## What is on the page

- **Learn.** All 55 problems in one path, from simple to complex, with the patterns taking turns. Every problem goes through the same steps: syntax, pattern, structure, loops, conditions, code, complexity. Press “I know it” and the thing gets out of the way, in this problem and in the next ones: the steps of DFS or `enumerate` are learned once. Learning goes on from the first thing you do not know yet.
- **Check.** What you know comes back as a question the next day, then in 3, 7, 16, 35 and 90 days. The page checks the answer itself: tap the words of the statement that hint at it, then pick the answer, build the steps in order or put the missing lines of code back. It needs 65% hits, and the time sets the next gap: a quick answer jumps over a level, a slow one stays on the same. When more is due than 15 questions, the check takes in turn what you learned last and what waits the longest; what you know well waits. What you did not recall returns to its step in learning. After two weeks away there is an exam: 30 questions, a little of everything you know.
- **Terms and interview questions.** Every step can show its terms, optional: the words said at an interview and what the basic operations cost (a hash lookup O(1), sorting O(n log n), popleft O(1)). The last step has questions as at an interview: the pattern and why it beats brute force, the invariant, the data structure, the complexity, small inputs to test on, what if a word of the statement changes. They are put together from what the page knows, so every problem has them. Both can be marked and come back in the check. The Terms tab lists every term, narrowed like Syntax: the problems passed, a pattern, a level or one problem.
- **The page of a problem.** Pick a step: the words that answer it light up in the statement, and a number or a pattern appears next to it. Besides the seven steps there are data, subproblems, cache and difference. On the last one you replace a word of the statement and see whether the code still holds. How to find the answer yourself is under “Hints”, closed until you open it. If no words say it directly, the page tells you so. You can paste your own statement, then it is a guess from the words. Under the statement there are links to the same problem on LeetCode, NeetCode and LeetCode Wiki.
- **The solution line by line.** On the page of a problem the code runs step by step: you see what lies in the hash map, the stack, the queue or the heap, where the pointers stand and which values went into the condition. It starts before the first line, and Reset brings it back there. The inputs go from the tiniest one to the whole problem. You can change the code or the input right there: your code runs on every input and stops on the one where it breaks. The run is always in Python.
- **What to learn by heart.** A bar in the code marks what only this problem of its family has, a star marks the lines that the statement does not give. The grey lines are the frame of the family: once you know it, they fold.
- **Understand this first.** Nineteen concepts, from a running sum to "do and undo", each with the smallest run. Rules find in the code which ones a problem needs.
- **A page for every pattern.** The board shows how much of each pattern you know. Inside is how it works step by step and why it is faster than trying everything. Which words come back from problem to problem, which ones change, and which line of code each of them changes. Below are step-by-step runs on inputs that work and inputs that break it.
- **Links.** Everything has an address: `#1` is Two Sum, `#1-cond` is its conditions, `#syntax-enumerate` is one piece of syntax.
- **Your progress.** There are no accounts: it stays in your browser. Save a copy as a file or as text, give it to an AI assistant, or load it on another device. Loading joins the two: the later answer stays.
- **Sync between devices.** One progress on a phone and a laptop, with no sign-in and no email. Turn it on and the page gives a code like `K7QM-2XRA-9DFE`: type it on another device, open its link or scan its QR code. From then on every change goes to [sync.routinerun.com](https://github.com/routinerun/learn-sync) and the devices meet by themselves; when two wrote at once, the page joins both, so nothing learned is lost. The server keeps only the progress, under a SHA-256 fingerprint of the code, without request logs, and deletes it on request or after two years untouched. What is kept is on [/privacy/](https://algo.routinerun.com/privacy/). The copy above still works without sync.
- **Pages for search engines.** The page itself is one file with `#addresses`, which a search engine sees as one address. So the build also writes a plain page for every problem and pattern in every language: `/problems/two-sum/`, `/ru/patterns/hash/`. Each has its own title, description, language links and the text of the problem, and leads into the page at its place. A `sitemap.xml` lists them all.
- **Visitors.** A Cloudflare Web Analytics counter, without cookies, once its token is in `kb/site.toml`. It is not loaded for a reader whose browser asks not to be tracked (Global Privacy Control), nor for a copy opened from the disk.
- **The Routine Run method.** The page is built on the [Routine Run method](https://github.com/routinerun/routinerun/blob/main/method/method.md): one step at a time, what you know folds into one line, your head is for decisions, not for remembering steps. The method is more than the app: the Routine Run app is one part of it and is not needed to learn here, it only extends the learning.
- **Moves.** Twelve steps that different patterns share, such as "throw out what can no longer win". They are found in the code of the solutions by rules, each lives in three patterns or more, and 49 of the 55 problems use at least one.
- **Syntax.** The pieces of Python or TypeScript that the solutions really use, with a tick on those you know. Narrow them down to passed problems, a pattern, a difficulty or one problem.
- **Search.** From any page, by pattern, problem, number, complexity or a phrase. Press `/`.
- **Read.** 55 problems retold in our own words, with markers and antimarkers shown in the text. You can paste your own statement too.
- **From the phrase to the code.** 38 of the 55 problems come down to 11 pieces of shared code that differ only in their knobs. The other 17 do not, and the page says why. It shows which phrase set each knob, which lines of code it changed, and which problems are one or two knobs away. If no phrase set a knob, it says so.
- **Bring the input to the right form.** Sort it, count it, turn it into sums from the start: for every problem the page shows the form, how to get there and what smaller problems the solution is made of. To tell whether sorting is allowed, we shuffled the input and looked whether the answer changed.
- **From the simplest input to the whole problem.** A few tiny inputs in order of difficulty, each with the lines of code it first needs. They are also the first tests in the editor.
- **Write and run.** Every problem has an editor, in Python or TypeScript, and ready tests, and you can add your own. The code runs in your browser: Python with [Pyodide](https://pyodide.org), TypeScript with [Sucrase](https://github.com/alangpierce/sucrase), which removes the types.
- **Train.** Read a statement, name the pattern, see what you mix up.
- **Detector.** How the votes were counted, and where not to trust them.

The page speaks English and Russian. The theme is light or dark, as your system says or as you pick.

## Build it yourself

You need Python 3.11 or newer. There is nothing to install.

```bash
python3 -m algorhythm.build
```

Then open `dist/index.html`. It is one file that works offline. The internet is needed for two things: the fonts, and the first press of Run or Show the run (about 6 MB for Python, 0.1 MB for TypeScript).

## How good is the detector

We took 2114 LeetCode problems with tags, counted the votes on 1595 and tested on the other 519.

| On 519 unseen problems | First place | Top three |
|---|---|---|
| Detector | 50% | 76% |
| Always naming the most common patterns | 28% | 62% |

Two things to know before you trust these numbers:

- Antimarkers explain mistakes, but we have not proven that they improve accuracy. On unseen problems, first place was right 44 times out of 72 with them and 45 without.
- We looked at the test problems several times along the way, so 50% and 76% may be slightly too high.

## How well do phrases set the knobs

This is measured apart from the patterns. An AI model set the right values from memory for 144 problems tagged Sliding Window, and nobody double-checked them. We chose the phrases on 109 of them and tested once on the other 35. The table counts three knobs: what to remember, when to shrink, when to write the answer down.

| On 35 unseen problems | Right | Wrong | No phrase |
|---|---|---|---|
| Our code has the needed value, 50 cases | 30 | 1 | 19 |
| It does not have it yet, 55 cases | | 11 | 44 |

The second row is the weak spot: "how many subarrays with at least…" looks like a value we have and needs another one. The 55 retold problems on the page are not part of this test, and two of them, 904 and 992, are among the 35.

The other ten engines were checked on 68 unseen problems where the detector names the right pattern, up to 8 per engine. A second AI model set the right values without seeing our phrases.

| On 68 unseen problems | Right | Wrong | No phrase |
|---|---|---|---|
| Our code has the needed value, 92 cases | 33 | 2 | 57 |
| It does not have it, 108 cases | | 12 | 96 |

Only 8 of the 68 come down to our knobs in full, 5 of them on trees. So for a statement of your own the glued code is a start, not an answer.

Phrases also hint at the form of the input, and weakly: on 519 unseen problems the hint to sort fired 6 times and agreed with the LeetCode tag 4 times, while 72 problems carry that tag.

The complexity of every problem is written by hand. A test only checks that it does not contradict the limit in the statement.

## What is where

| Path | What is inside |
|---|---|
| `kb/*.toml` | facts without words: phrases, arrows between patterns, problems, test cases |
| `kb/engines.toml`, `kb/recipes.toml` | the knobs of a family, the phrases that set them, and the value of every knob for every problem |
| `kb/axes.toml` | the axes of the analyzer: complexity, data, subproblems and cache of every problem, and the phrases that hint at them |
| `kb/sites.toml` | other sites that have the same problem, and their addresses |
| `kb/concepts.toml` | what to understand before a problem, and the rules that find it in the code |
| `kb/terms.toml` | the terms of an interview and the price of basic operations, and the rules that find them in a problem |
| `kb/site.toml` | the address of the site, the token of the visitor counter and the sync server |
| `algorhythm/pages.py` | a plain page for every problem and pattern in every language, the privacy page, the sitemap, robots.txt and 404.html |
| `kb/moves.toml` | the moves that patterns share, and the rules that find them in the code |
| `kb/shapes.toml`, `kb/ladder.toml` | the forms of an input and their phrases; which tiny inputs to try for each problem |
| `kb/*.json` | counted by the code, never edited by hand |
| `lang/<language>/` | every word of the page, one folder per language |
| `code/<language>/` | skeletons, engines, forms, solutions and the test runner, one folder per code language |
| `web/img/<set>/` | pictures, one folder per set |
| `algorhythm/detect.py` | the whole detector, 36 lines |
| `algorhythm/knobs.py` | reads the knobs, glues the code, finds the neighbors |
| `algorhythm/ladder.py` | climbs from the simplest input, shuffles the input to see whether order matters |
| `algorhythm/blanks.py` | changes one sign or name in a line of code and keeps what gives a wrong answer: the wrong options of the check |
| `algorhythm/path.py`, `web/memory.js` | the order of the problems, the days between reviews, the copy of the progress and its sync |
| `web/qr.js` | a QR code for the sync link, with no library |
| `algorhythm/shapes.py` | the input before and after, and how well phrases hint at a form |
| `algorhythm/walks.py`, `code/python/trace.py` | every solution run line by line, and the structures it keeps its data in |
| `algorhythm/traces.py` | the recorded step-by-step runs |
| `web/` | the page template, styles and scripts |

Want to add a marker, a language or a picture set? See [CONTRIBUTING.md](CONTRIBUTING.md).

## Where the data comes from

- The votes are counted on the open dataset [newfacade/LeetCodeDataset](https://huggingface.co/datasets/newfacade/LeetCodeDataset). The statements belong to their authors, so they are not in this repository and not on the page. Only the counts are.
- The 55 problems are retold, the solutions are ours, and so is the data in the tests. Each problem links to the original on LeetCode. This project is not affiliated with LeetCode.
- The pictures were made with ChatGPT and Gemini.

## Licences

- Code: `algorhythm/`, `web/`, `code/`, `tests/`: [MIT](LICENSE).
- Texts and pictures: the words of the page in `lang/`, the retold problems, the READMEs, the pictures: [CC BY 4.0](LICENSE-CONTENT). Take them, with a link to Algorhythm.
- Data: the facts in `kb/` (markers, phrases, knobs, tests, terms): [CC0](LICENSE-DATA). The retold statements in `kb/problems.toml` are texts, under CC BY 4.0.

Versions up to December 2026 were published under MIT as a whole, and stay so.
