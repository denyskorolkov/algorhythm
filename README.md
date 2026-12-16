# Algorhythm

Some words in a LeetCode statement give away the algorithm. Others look the same and lead you into the wrong one.

Algorhythm reads the statement, highlights both kinds, and lets you check your solution on the same page.

**[Open the page](https://algo.routinerun.com/)** · [Русская версия](README.ru.md)

- A **marker** is a phrase that votes for a pattern: "contiguous subarray" votes for a sliding window.
- An **antimarker** takes the vote back: `-1000 <= nums[i]` breaks the window and sends you to prefix sums.

## What is on the page

- **Read.** 55 problems retold in our own words, with markers and antimarkers shown in the text. You can paste your own statement too.
- **From the phrase to the code.** So far for the sliding window family: five problems share one piece of code and differ in four knobs. The page shows which phrase set each knob, which lines of code it changed, and which problems are one or two knobs away. If no phrase set a knob, it says so.
- **Write and run.** Every problem has an editor, in Python or TypeScript, and ready tests, and you can add your own. The code runs in your browser: Python with [Pyodide](https://pyodide.org), TypeScript with [Sucrase](https://github.com/alangpierce/sucrase), which removes the types.
- **Patterns.** 16 patterns with the invariant each one keeps, and step-by-step runs on inputs that work and inputs that break it.
- **Train.** Read a statement, name the pattern, see what you mix up.
- **Detector.** How the votes were counted, and where not to trust them.

The page speaks English and Russian.

## Build it yourself

You need Python 3.11 or newer. There is nothing to install.

```bash
python3 -m algorhythm.build
```

Then open `dist/index.html`. It is one file that works offline. The internet is needed for two things: the fonts, and the first press of the Run button (about 6 MB for Python, 0.1 MB for TypeScript).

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

This is measured apart from the patterns. We set the right values by hand for 144 problems tagged Sliding Window, chose the phrases on 109 of them and tested once on the other 35. The table counts three knobs: what to remember, when to shrink, when to write the answer down.

| On 35 unseen problems | Right | Wrong | No phrase |
|---|---|---|---|
| Our code has the needed value, 50 cases | 30 | 1 | 19 |
| It does not have it yet, 55 cases | | 11 | 44 |

The second row is the weak spot: "how many subarrays with at least…" looks like a value we have and needs another one. The 55 retold problems on the page are not part of this test, and two of them, 904 and 992, are among the 35.

## What is where

| Path | What is inside |
|---|---|
| `kb/*.toml` | facts without words: phrases, arrows between patterns, problems, test cases |
| `kb/engines.toml`, `kb/recipes.toml` | the knobs of a family, the phrases that set them, and the value of every knob for every problem |
| `kb/*.json` | counted by the code, never edited by hand |
| `lang/<language>/` | every word of the page, one folder per language |
| `code/<language>/` | skeletons, engines, solutions and the test runner, one folder per code language |
| `web/img/<set>/` | pictures, one folder per set |
| `algorhythm/detect.py` | the whole detector, 36 lines |
| `algorhythm/knobs.py` | reads the knobs, glues the code, finds the neighbors |
| `algorhythm/traces.py` | the recorded step-by-step runs |
| `web/` | the page template, styles and scripts |

Want to add a marker, a language or a picture set? See [CONTRIBUTING.md](CONTRIBUTING.md).

## Where the data comes from

- The votes are counted on the open dataset [newfacade/LeetCodeDataset](https://huggingface.co/datasets/newfacade/LeetCodeDataset). The statements belong to their authors, so they are not in this repository and not on the page. Only the counts are.
- The 55 problems are retold, the solutions are ours, and so is the data in the tests. Each problem links to the original on LeetCode. This project is not affiliated with LeetCode.
- The pictures were made with ChatGPT and Gemini.

## License

[MIT](LICENSE) for the code, the texts and the pictures.
