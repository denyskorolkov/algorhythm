# Contributing

Almost everything here is data. You can add a marker, a page language or a picture set without touching the code.

Three commands cover most changes:

```bash
python3 -m algorhythm.check
```

```bash
python3 -m unittest discover tests
```

```bash
python3 -m algorhythm.build
```

`check` prints what is missing, one line per string, skeleton or picture. The tests fail on the same list.

You need Python 3.11 or newer. Some tests need Node and are skipped without it. The TypeScript ones need Node 22.13 or newer. Pillow is needed only to cut pictures.

## Add a marker

1. Describe it in `kb/markers.toml`: the phrase (`re`), where to look (`look`), and the patterns it may vote for (`for`).
2. Add its `name` and `why` to `lang/*/markers.toml`, in every language. If you do not speak one of them, use machine translation and say so in the pull request.
3. Count how strong the votes are. The first run downloads the dataset into `.cache/`, which git ignores:

```bash
python3 -m algorhythm.learn
```

4. See whether unseen problems got better or worse:

```bash
python3 -m algorhythm.evaluate
```

Please do not tune phrases until the unseen problems look good. We have already looked at them several times, and each look makes the number less honest. Work on the training problems (`python3 -m algorhythm.mine`), then evaluate once.

Keep the keys of existing markers and patterns. The votes are stored under them.

An antimarker is the same story: `kb/antimarkers.toml` and `lang/*/antimarkers.toml`.

## Add a page language

1. Copy `lang/en` to a folder named by the language code, for example `lang/de`.
2. Translate the text on the right of every `=`. Keep the keys and the names in braces: `{n}`, `{name}`.
3. Set `name` in `page.toml` to the name of the language in that language. The switch shows it.
4. A phrase with a number lists the plural forms of your language: `{ one = "…", other = "…" }` in English, `one`, `few`, `many`, `other` in Russian. A test knows which forms your language has.
5. Run `check`.

Problem statements stay in English, because that is what the detector reads.

## Add a code language

Create a folder in `code/`, for example `code/java`. Python and TypeScript are there to copy from:

- `language.toml`: the name, the indent and the empty function a reader starts from. If the language writes types, list them in `[types]`, and if it writes `twoSum` and not `two_sum`, add `names = "camel"`. See `code/typescript`.
- `shapes.toml`: how to bring the input to the right form, for the same problems as in `code/python`. The last line is the new form.
- `engines.toml`: the shared code of a family and the code of every knob value, the same keys as in `code/python`.
- `keys.toml`: the lines to know by heart, by engine, or by problem when it has no engine.
- `syntax.toml`: the pieces of syntax the solutions use, each with a regex that finds it, a short example that can be run (`code`) and what it prints (`gives`, a test compares it). The words live in `lang/*/syntax.toml`, and `[pieces.<id>.<code language>]` there takes the command apart: a part of it and what that part does. Without this file the Syntax tab is empty for the language.
- `skeletons.toml`: the same 21 keys as in `code/python`. Write comments as `{{key}}`: their words come from `lang/*/code.toml`, so they are already translated.
- `solutions/`: one file per problem, named `0001-two-sum.java`. No comments, so there is nothing to translate.

The switch on the page gets the new language by itself. With this much the page shows the skeletons and solutions.

The Run button needs two more pieces, and these are code:

- `run.*` in the folder, which builds the inputs and compares the answers. `code/python/run.py` and `code/typescript/run.js` do the same job, copy the closer one.
- an engine in `web/run.js`, and its name as `engine` in `language.toml`. Python uses `pyodide`, TypeScript uses `sucrase`.

## Add a picture set

A set is a folder in `web/img/` with the same `.webp` files as the main set: patterns, families, axes and `pens`. Copy the names from `web/img/ink`.

1. Put the files in `web/img/<set>/`. Dark drawings on white paper work best: the page keeps white behind them in the dark theme too.
2. Add `name` and `credit` to `lang/*/sets.toml`. Say how the pictures were made.
3. Run `check`.

The page shows a switch as soon as there are two sets. Only the `ink` set is built into the page. The others are copied to `dist/img/` and loaded when a reader picks them, so a new set does not make the page heavier.

If you draw a whole sheet at once, put `patterns`, `families` and `pens` into `art/<set>/` and let the script cut them:

```bash
python3 -m algorhythm.crop ink
```

## Add a problem

1. Retell the statement in your own words in `kb/problems.toml`. Please do not copy the text from LeetCode. Set its `level`: easy, medium or hard. The path on the Learn page places it by itself.
2. Add the note in `lang/*/problems.toml`.
3. Describe the call, its types and at least two test cases in `kb/tests.toml`, with your own data. The top of the file explains the format. A good case breaks the wrong pattern, not only wrong code.
4. Put a solution in `code/python/solutions/` and in `code/typescript/solutions/`.
5. Add a recipe to `kb/recipes.toml`, or an exception, and the answer to the check question (or the reason) to `lang/*/recipes.toml`.
6. If the input must take another form first, name it as `shape` in the recipe, add a tiny example to `[samples]` in `kb/shapes.toml` and the code to `code/*/shapes.toml`.
7. Add the line to know by heart to `code/*/keys.toml` if the problem is an exception.
8. Say in `kb/ladder.toml` which tiny inputs to try, then run `python3 -m algorhythm.ladder` (about 3 seconds).

## Add a recipe or a knob value

A recipe says: this problem is the shared code plus one value for every knob. A test glues the code and runs it against `kb/tests.toml`.

- A new value needs three things: its phrase in `kb/engines.toml`, its code in `code/*/engines.toml` and its words in `lang/*/engines.toml`. `check` lists what is missing.
- If a problem does not fit, do not bend the engine. Write `exception = true` in `kb/recipes.toml` and the reason in `lang/*/recipes.toml`.
- Choose phrases on the training problems with `python3 -m algorhythm.knobs`. The right values are in `kb/labels.toml`: both parts for the window, unseen problems only for the other engines. Do not tune phrases on those.

## What you cannot recount

`kb/branches.json` was counted from a private file of solutions, so `algorhythm/branches.py` needs a file of your own to run. It stores only function names, LeetCode numbers and counts.
