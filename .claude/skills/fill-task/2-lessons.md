# Stage 2 — interactive lessons

Lessons stand **mixed in with the problems** (no separator), right before the first problem that needs them: the «Базовая теория» lessons at the start of level 1 (replacing those problems, one per condition), lessons for later tools at the start of their level. Lessons cover everything the approved solutions (stage 1) need that the student hasn't learned yet: every new Python tool gets its lesson before the first problem using it (e.g. `.count` in task 8 level 2 → a lesson animating how it walks a string and counts). A lesson has a title, topics and conditions like a problem; finishing it paints its conditions yellow («урок пройден», between unsolved and solved).

## Workflow

1. **Script first, as text** (the cheapest thing to fix): per slide a title, one sentence on what the student sees and does, and the numbers. Check every number by brute force. The tutor edits the script; only then build.
2. **Build straight into the app module** (`frontend/src/lessons/taskNN<v><level>.js`, registered in `index.js`) from the shared pieces; keep the engine and the look. No separate mockup page.
3. **Preview** with `tools/content/lessons/preview.sh <set> out.html` (one page, lesson tabs) and **check every slide**: `tools/content/lessons/check/play_all.js out.html shots/` in the Playwright image plays each step, answers each quiz, and reports overflow and console errors; look at the screenshots.
4. Publish the preview as an artifact for the tutor; fix the module and republish per remark. Deploy and place the lessons **hidden** (`is_hidden`), the tutor unhides them with the eye in the problem strip.

## Principles (tutor, 19.11.2026)

- **Do, don't watch; quizzes last** (22.11.2026, tutor redid all of 15а levels 2–3 for this): wherever the student can act, let them act - drag parts into place (`dnd`), fix numbers in code and run it (`fixCode`), move a slider and answer with its position (`sliderQuiz`), pick from a short track (`boundPick`), toggle a few bits or values. A multiple-choice question is the last resort. Never tedious: a handful of big targets, never dozens of small cells.
- **Show the present state, never ask to remember** (22.11.2026): the expression, its substituted values in the case being discussed and how they are calculated are on the slide. No «возьмём выражение из прошлого урока» without showing it.
- **Show an error where it happens** (22.11.2026): a crash (division by zero) is animated through the calculation up to the failing part.
- **A new operator comes from a known one** (22.11.2026): `&` from `and` (try all four cases), then the student computes it column by column and converts to decimal.
- **Text that appears during an animation stays** (22.11.2026): notes only add lines (`logNote`), never replace one the student is still reading.
- **The first step shows the lesson's title** (22.11.2026), so the student knows what the lesson is about.
- **Verify every Python claim by running it** (22.11.2026: a slide said `x & 5 != 0` is `x & (5 != 0)`; in Python `&` binds tighter than `!=`, the real trap is a comparison chain with `<=`).

- **Continue the previous lesson's pictures and moves.** The lessons of a level are one sequence: reuse the representation the student already learned (lesson 1 of 15 → coloured number line, substitute x one at a time, slider for A). Never switch to a new kind of picture (e.g. a bar chart) when the known one can show the idea. (20.11.2026, lesson 2 of 15 rejected for this)
- **Concrete examples before the general idea**: first substitute a specific value (A = 5) and solve it x by x, colouring each cell; repeat for several A on several rows so the pattern shows itself; only then give the slider to explore, and only then name the rule.
- **The idea before the code.** A code lesson starts from what the previous lesson did by hand (reuse its slide), shows why that is tedious, shows what the computer does instead as an animation (every combination, slow at first, then sped up, a ✓/✗ per candidate), and only then writes the code. (20.11.2026, lesson 3 of 15 rejected for jumping straight to code)
- **Every calculation is animated**: values drag from where they come from into where they are used (x from the number line into the expression, the result back into the cell, the expression's parts into the code line).
- **Small numbers** (x ≥ 10, A > 2x − 2), so the student can check them in their head.
- **Reveal in order**: a new row or box appears only after the previous one finished animating; the conclusion appears when the last one is almost done.
- **Substitution = aligned rows**: «Шаблон» (placeholders), «Подставили», «Посчитали», «Итог» — token under token, never wrapped. Each row grows from the one above: the computed part turns into its number in place, each bracket is coloured green/red where it stands with its value right under it, then the total. Only then the cell is coloured. (21.11.2026)
- **Highlight before moving**: before anything flies, light up where it comes from and where it goes, pause, then move. Never start motion the instant play is pressed. Once a move has been shown, its repeats (next x, next A, later slides) only highlight source and target — no flying. (21.11.2026)
- **Step-by-step only for the one heavy calculation** of a lesson (its first appearance); everything else plays at once. A step button names the next part and shows the clicks left as «×4» in a fixed badge at its right edge; the button never moves or pulses; a caption explains each part. (21.11.2026, tutor: «overshooting with step buttons»)
- **Speak the student's language of concepts, not of our picture**: say why (x is only integer, so each x is checked separately), and the picture follows as «how we draw it» — never title a slide after the drawing («почему клетки?»). (21.11.2026)
- **Concrete values over derived notions**: no «граница», no formula the student didn't learn; show the actual substitution at an actual x. (21.11.2026)
- **Keep the tool while asking about it**: a question about the slider keeps the slider. (21.11.2026)
- **Never skip a concept**: every change in the picture or a new assumption is explained when it first appears (the number line turns into cells *because x is an integer* — say so). Ask: has the student actually learned this? (21.11.2026)
- **Tell it in the first person, as the student's own discovery**: «как нам найти A?», «выпишем…», «заметим…» — never «компьютер делает». Each step answers the question the student would ask next. (21.11.2026)
- **A new tool comes from the need, named last**: show the data the student ends up with (a row of True/False), state what we want from it, show a black box «???» doing exactly that, and only then give its name. (21.11.2026)
- **No helper constructs that won't be used later** (a flag variable before `all()`): they cost attention and are forgotten; go straight to the idea the real solution uses. (21.11.2026)
- **Tie a new tool to what is known**: `all()` is `and` for many values — show `and` chained, show it getting messy with many or an unknown number of values, then `all()`. (21.11.2026)
- **Start a new tool on the simplest example**: plain constants and comparisons (`5 % 2 == 0`), no variables or task expressions until the tool itself is clear. (21.11.2026)
- **Build up from tedium**: hand-written version → too long for a bigger case → the familiar loop (`for` + `+`/append, animated filling the list) → the new syntax mapped part for part onto that loop. (21.11.2026, generators)
- **A lesson that uses a tool explained later ends with a teaser**: show the exact code we will use and say the next lesson explains it. (21.11.2026)
- **No dense blocks**: no big tables, grids or crowded regions on a slide; shrink the numbers in the example instead (fewer x, fewer A). No small hard-to-read pointers or labels — drop them. (21.11.2026)
- **Room for the content**: the title and description take one compact band; «Дано» is a small box, not a full-width strip; most of the slide is the picture. Nothing overlaps or leaves its box — buttons and tiles too; screenshot the review mid-question and finished. (21.11.2026)
- **Review questions test the idea, never recall of a number** from a slide (not «какое A было в уроке?» but «как найти наименьшее A ползунком?»). (20.11.2026)
- **Code is built block by block**, one slide per block: the first slide has 1–2 lines that already run and show something (`for A …: print(A)`), each next slide adds one block (new lines marked), runs again and shows what the new block changed. Never show a whole program at once. (20.11.2026)
- **A new Python tool = its own lesson** (here `all()` and generators get a lesson after the loops lesson), placed before the first problem that uses it.
- **Nothing changes size while it animates**: slots, brackets and lines keep the width of their widest state; a value replaces a placeholder in place. (22.11.2026)
- **Two substituted variables, two colours, everywhere**: A yellow, x blue — in the template, the slot, the source on the picture (row label, current cell and its number). (22.11.2026)
- **Calculation stacks are filled by visible calculations**: values fly in, the part is computed in place, only the result lands in the next line. Nothing re-renders or shifts. (22.11.2026)
- **Text appears softly**: fade in while sliding from the left, never pop or bounce. (22.11.2026)
- **Guess before seeing**: in code and function lessons, several slides ask the student to predict the output first (e.g. «what if we write 1 instead of x?»), then show it. (22.11.2026)
- **Fill the space**: panels fit their content (code never cut off), no big empty areas; an empty corner may hold the slide's result message. (22.11.2026)
- **Full sentences, nothing clipped**: write the whole thought («При A = 8 получается ложь, когда x = 5, 6, 7, 8, 9. Но нам нужно, чтобы подходил любой целый x. Значит, A = 8 не подходит»), never telegraphic fragments. There is room. (22.11.2026)
- **Quiz steps**: any step that needs the student's own action (a question, a guess, a slider goal) is a quiz: marked differently in the step list, green only when solved, and nothing after it opens until it is. Other steps turn green by themselves after a short look. (22.11.2026)
- **A guess answered wrong gets only the explanation**; the picture plays once, for the right answer. (22.11.2026)
- **Strict definition before the final quiz**, only for code elements **new in this lesson** (not ones taught in earlier tasks: range is in tasks 2 and 8 — check the course order first): what it takes, what it returns, what it does, in plain natural phrasing («Проверяет, истинны ли все элементы набора… Аналог and»). Just the title, no repeated lead like «соберём строго». (22.11.2026)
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

- **Page**: the lesson takes the whole width; step list and prev/next stand vertically at the side; no code panel and no topics table during the lesson — the learned conditions show on the last slide. (22.11.2026)
- **The last slide ends with a rating**: «Оцените, насколько понятен был урок 🤔», 1–5 plus «5+» with emojis and an effect on click matching the mark; an optional comment that stays shown and can be edited. (22.11.2026)

- Theory-board style (`tools/content/boardkit.py`): white slide, ink `#141a2a` 2-px outlines, solid offset shadows in the role colour, mono uppercase title tabs; titles in Unbounded (bigger on the first slide), text in Golos, maths and code in JetBrains Mono **with ligatures off** (they turn `>=` `==` `!=` into single glyphs).
- The slide is 960×540, scaled to fit the lesson area — shrink, never scroll. Text in a box shrinks to fit.
- The lesson's step bar sits right under the card header: wide, clickable steps; prev / next there. The right solution panel is folded by default and can be opened (code in the lesson can open in it).
- Code looks like VS Code Dark Modern (CLAUDE.md «Code looks the same everywhere»).

## Engine notes (frontend/src/lessons — see CLAUDE.md «Интерактивные уроки»)

- Give a box the same `key(el, 'name')` on neighbouring slides and it slides into its new place (`morph`); everything else fades in. Rebuild the previous slide's end state as the next slide's start, so nothing jumps.
- `overview(s, mark, tiles)` / `review(s, state, items)` make the first and last slides; `hd()` compact header; `subst()` the template → substituted → calculated → result box; `rowsView`/`aStrip` the cells for x and A.
- Build a new lesson as a module next to `task15a1.js` (import what you need from `engine.js`, end with `export var lessons`), register its prefix in `lessons/index.js`, place it with `PUT /api/interactive-lessons`. Each lesson's `state` object is saved and restored; keep it plain JSON. Restoring replaces the nested objects, so a step's `done()` must read the state at call time (`S[k].done`), never a reference captured at load — otherwise a solved quiz never unlocks the next steps (21.11.2026, tutor stuck on 15a2 «Двигаем A»).
- Student interactions in `kit15.js`: `dnd` (chips into slots or bins; `fits` explains a wrong drop; `free` keeps exploring), `fixCode` (⟦i⟧ toggles in code + run), `sliderQuiz` (answer = slider position), `boundPick` (track of values, each tried one stays as a row), `logNote` (append-only note). `play_all.js` solves these generically; give new kinds of interaction a solver there.
- `kit15.js` (task 15 levels 2–3) holds the reusable parts: `ovw` overview with any exam text, `calc` substitution into any template (brackets, computed parts, x/y/z/A slots, fixed column widths), `rowsG` cell rows over any xs, `grid2` pair grid (x right, y up), `stripG` A strip, `sliderQuiz` (slider + answer buttons, a wrong answer is shown on the picture), `rowsPic` (row + one-x substitution), `progRun` (program run with row or grid, `all`/`any`, first or count). Start a new task's lessons from these.

## Эталоны

- Task 15а, lesson 1 «Логические неравенства» (`tools/content/lessons/task15-a1.html`, first lesson box; artifact https://claude.ai/artifact/G7bR4YEoqBjw93RAJyU4cA). The tutor's own slide-by-slide script; judged «awesome»: one parabola carried through every slide, each slide adds one thing, a play button animates it.
- Lessons 2–4 (same file), example `(x ≥ 10) ∨ (A > 2x − 2)` → A = 17. 21.11.2026 verdict: slides 4–6 of lesson 3 (code block by block) «generally good»; the rest rushed — fixes in `docs/content/task-15.md`, rebuilt the same day (compact header, `subst()` two-line substitution, no grid, ??? → all(), lesson 4 from and/lists).
- **Counter-example**, the first versions of lessons 2 and 3: judged «too complicated, not smooth» — a new expression on almost every slide, a different control on every slide (cells, flag, slider, bars, steppers), 4–5 boxes and two-line descriptions.
