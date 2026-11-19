# Stage 2 — interactive lessons

Lessons stand **mixed in with the problems** (no separator), right before the first problem that needs them: the «Базовая теория» lessons at the start of level 1 (replacing those problems, one per condition), lessons for later tools at the start of their level. Lessons cover everything the approved solutions (stage 1) need that the student hasn't learned yet: every new Python tool gets its lesson before the first problem using it (e.g. `.count` in task 8 level 2 → a lesson animating how it walks a string and counts). A lesson has a title, topics and conditions like a problem; finishing it paints its conditions yellow («урок пройден», between unsolved and solved).

## Workflow

1. **Script first, as text** (the cheapest thing to fix): per slide a title, one sentence on what the student sees and does, and the numbers. Check every number by brute force. The tutor edits the script; only then build.
2. **Build** by copying the golden example and changing its slide functions; keep the engine and the look.
3. **Check every slide in Playwright**: play each interaction to the end, screenshot, look at it. No console errors, no text out of its box, no scrollbar.
4. Publish as an artifact (`proposals.md`); save the page into `tools/content/lessons/`.

## Principles (tutor, 19.11.2026)

- **Continue the previous lesson's pictures and moves.** The lessons of a level are one sequence: reuse the representation the student already learned (lesson 1 of 15 → coloured number line, substitute x one at a time, slider for A). Never switch to a new kind of picture (e.g. a bar chart) when the known one can show the idea. (20.11.2026, lesson 2 of 15 rejected for this)
- **Concrete examples before the general idea**: first substitute a specific value (A = 5) and solve it x by x, colouring each cell; repeat for several A on several rows so the pattern shows itself; only then give the slider to explore, and only then name the rule.
- **The idea before the code.** A code lesson starts from what the previous lesson did by hand (reuse its slide), shows why that is tedious, shows what the computer does instead as an animation (every combination, slow at first, then sped up, a ✓/✗ per candidate), and only then writes the code. (20.11.2026, lesson 3 of 15 rejected for jumping straight to code)
- **Every calculation is animated**: values drag from where they come from into where they are used (x from the number line into the expression, the result back into the cell, the expression's parts into the code line).
- **Small numbers** (x ≥ 10, A > 2x − 2), so the student can check them in their head.
- **Reveal in order**: a new row or box appears only after the previous one finished animating; the conclusion appears when the last one is almost done.
- **Show substituted values**: write (8 > 2x − 2), not (A > 2x − 2), and name the key point on the number line (where 8 = 2x − 2, x = 5). A one-line transformation (A > 2x − 2 → x < A/2 + 1) may follow.
- **Review questions test the idea, never recall of a number** from a slide (not «какое A было в уроке?» but «как найти наименьшее A ползунком?»). (20.11.2026)
- **Code is built block by block**, one slide per block: the first slide has 1–2 lines that already run and show something (`for A …: print(A)`), each next slide adds one block (new lines marked), runs again and shows what the new block changed. Never show a whole program at once. (20.11.2026)
- **A new Python tool = its own lesson** (here `all()` and generators get a lesson after the loops lesson), placed before the first problem that uses it.
- **Every picture explains itself**: labelled axes, obvious meaning. If a picture needs a paragraph to be understood, it is the wrong picture. Check: would a weak student know what they see without reading?
- **One idea per lesson.** Length follows the idea — as many slides as it needs, rarely more than 10. Never pile several ideas into one big lesson.
- **No tedious work for the student.** Never make them calculate ranges of values or click many times. Interaction must be quick, visual and fun: dragging A to move a parabola, yes; clicking 30 cells one by one, no. Watching, doing and watch-then-do are all fine — pick what is least boring for the idea.
- **The fewer words the better — show, don't tell.** Reveal text gradually as the student acts, never everything up front.
- Some slides are purely informational; others need the student's input before moving on.
- **The ending is a review**: the last slide asks a short question per idea of the lesson; each right answer adds a tile with that learned idea, so the summary builds itself as the student remembers what they did.
- **Keep the same structure from slide to slide** (switch the example only when really needed), and **morph between slides**: boxes and values that stay move and change shape into their new place — never vanish and reappear — so the student sees how one slide becomes the next.
- Animations start when the student presses play; afterwards only «Ещё раз» (replay).
- **A wrong answer is shown on the picture**: the slide animates what that answer would give (e.g. A = 4 → the parabola touches the axis), then the student tries again.
- **Code is watched, not typed**: shown and animated line by line; typing waits for the problems.
- **Every new function gets a moving picture of what it does inside**: e.g. `.count` — an array with a counter that walks element by element, checks each one and ticks up on a match.
- **Introduce a new tool through what the student already knows**: first solve the same thing the old way (`for` + `if` + a counter), then show the new tool doing it in one line — so it's clear *why* we use it (shorter, faster, fewer mistakes).
- **The first slide is the overview**: a real-looking exam wording with the part this lesson explains highlighted, and under it the tiles of what we'll learn (the same tiles the ending review rebuilds).
- **Emotion in small doses**: an occasional emoji where it adds feeling (😮 at a surprise, ✅ at success) — never decoration on every line. Otherwise diagrams only.
- Desktop only for now: on a phone the slide just scales down.

## What a good lesson is (from the golden example)

- **One running example through the whole lesson.** The same expression or numbers on every slide, changed one step at a time — never a new example per slide.
- **One new idea per slide**; the title names it.
- **One kind of interaction per lesson** (e.g. a play button that animates), reused on every slide. Don't invent a new control per slide.
- **Show, don't tell**: the animation shows the idea; text only names what was shown, and appears at the end.
- **Slide = title + one line of description + a few numbered boxes** («1 · Дано», «2 · График»…). Up to 3–4 boxes. No text outside boxes beyond the title and that one line.
- **First slide**: the overview — description and skill tiles (picture, title, short line). The last slide applies the idea (a question with answer tiles finishes the lesson).

## Look

- Theory-board style (`tools/content/boardkit.py`): white slide, ink `#141a2a` 2-px outlines, solid offset shadows in the role colour, mono uppercase title tabs; titles in Unbounded (bigger on the first slide), text in Golos, maths and code in JetBrains Mono **with ligatures off** (they turn `>=` `==` `!=` into single glyphs).
- The slide is 960×540, scaled to fit the lesson area — shrink, never scroll. Text in a box shrinks to fit.
- The lesson's step bar sits right under the card header: wide, clickable steps; prev / next there. The right solution panel is folded by default and can be opened (code in the lesson can open in it).
- Code looks like VS Code Dark Modern (CLAUDE.md «Code looks the same everywhere»).

## Engine notes (tools/content/lessons/task15-a1.html)

- Give a box the same `key(el, 'name')` on neighbouring slides and it slides into its new place (`morph`); everything else fades in. Rebuild the previous slide's end state as the next slide's start, so nothing jumps.
- `overview(s, mark, tiles)` / `review(s, state, items)` make the first and last slides; `dano(s, part)` the shared «Дано» box with a highlighted part.
- Without Docker, test in the Windows Edge: `playwright-core` in `C:\Users\Public\pw`, `chromium.launch({ executablePath: msedge.exe })`.

## Эталоны

- Task 15а, lesson 1 «Логические неравенства» (`tools/content/lessons/task15-a1.html`, first lesson box; artifact https://claude.ai/artifact/G7bR4YEoqBjw93RAJyU4cA). The tutor's own slide-by-slide script; judged «awesome»: one parabola carried through every slide, each slide adds one thing, a play button animates it.
- Lessons 2 and 3 (same file), rebuilt 20.11.2026 on these rules — one example `(x ≥ 30) ∨ (A > 2x + 5)` → A = 64 through both; waiting for the tutor's verdict.
- **Counter-example**, the first versions of lessons 2 and 3: judged «too complicated, not smooth» — a new expression on almost every slide, a different control on every slide (cells, flag, slider, bars, steppers), 4–5 boxes and two-line descriptions.
