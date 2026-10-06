import pytest

from app.kompege import (
    KompegeError, check_public_url,
    absolute_url, answer_values, as_list, current_tasks, file_items, image_placeholder,
    parse_kim, plain_text, sanitize, slot_plan, suggest_numbers, task_number,
)


@pytest.mark.parametrize("source, kim", [
    ("https://kompege.ru/variant?kim=25071234", 25071234),
    ("kompege.ru/variant/kim/2507", 2507),
    ("  25071234 ", 25071234),
    ("1234", None),
    ("hello", None),
])
def test_parse_kim(source, kim):
    assert parse_kim(source) == kim


def test_absolute_url():
    assert absolute_url("//cdn.x/a.png") == "https://cdn.x/a.png"
    assert absolute_url("/files/a.txt") == "https://kompege.ru/files/a.txt"
    assert absolute_url(" https://x.y/z ") == "https://x.y/z"


def test_plain_text():
    assert plain_text("<b>Вариант</b>&nbsp;<i>1</i>\n") == "Вариант 1"


def test_as_list():
    assert as_list('[{"a": 1}]') == [{"a": 1}]
    assert as_list("not json") == []
    assert as_list({"a": 1}) == []
    assert as_list(None) == []


@pytest.mark.parametrize("number, expected", [(5, 5), (" 7 ", 7), ("110", 110), (None, None), ("x", None)])
def test_task_number(number, expected):
    assert task_number({"number": number}) == expected


def test_current_tasks_drops_retired_1xx_tasks():
    tasks = [{"number": 9}, {"number": 110}, {"number": 10}, {"number": "abc"}]
    assert current_tasks(tasks) == [{"number": 9}, {"number": 10}, {"number": "abc"}]


def test_suggest_numbers_keeps_repeats_and_drops_out_of_range():
    tasks = [{"number": n} for n in (1, 7, 7, 14, 0, 28, None, 14, 27)]
    assert suggest_numbers(tasks) == [1, 7, 7, 14, None, None, None, 14, 27]


def test_slot_plan_puts_copies_side_by_side_and_fills_every_exam_number():
    plan = slot_plan([27, 7, None, 7, 1])
    assert len(plan) == 28
    assert plan[:8] == [(1, 4), (2, None), (3, None), (4, None), (5, None), (6, None), (7, 1), (7, 3)]
    assert plan[-1] == (27, 0)
    assert [number for number, _ in plan] == sorted(number for number, _ in plan)


def test_answer_values_are_strings_that_keep_leading_zeros():
    assert answer_values("0012 5") == ["0012", "5"]
    assert answer_values("1 2\\n3 4") == ["1", "2", "3", "4"]
    assert answer_values(15) == ["15"]
    assert answer_values(None) == []


def test_file_items():
    task = {"files": [
        {"url": "/files/abc.txt", "name": "../../evil/24.txt"},
        {"url": "//cdn/x/data.xlsx?v=2"},
        {"name": "no url"},
        "junk",
    ]}
    assert file_items(task) == [
        {"url": "https://kompege.ru/files/abc.txt", "name": "24.txt"},
        {"url": "https://cdn/x/data.xlsx?v=2", "name": "data.xlsx"},
    ]


def test_sanitize_keeps_allowed_tags_and_strips_attributes():
    html, images = sanitize('<p class="x" onclick="alert(1)">Текст <b style="c">жирный</b></p>')
    assert html == "<p>Текст <b>жирный</b></p>"
    assert images == []


@pytest.mark.parametrize("dangerous", [
    "<script>alert(1)</script>",
    "<style>p{}</style>",
    '<iframe src="https://evil"></iframe>',
    "<svg><script>alert(1)</script></svg>",
    "<form><input name=x><button>go</button></form>",
])
def test_sanitize_drops_dangerous_blocks_with_content(dangerous):
    html, _ = sanitize(f"<p>до</p>{dangerous}<p>после</p>")
    assert html == "<p>до</p><p>после</p>"


def test_sanitize_unwraps_unknown_tags():
    assert sanitize("<article><p>x</p></article>")[0] == "<p>x</p>"


def test_sanitize_links():
    html, _ = sanitize('<a href="/doc">a</a><a href="javascript:alert(1)">b</a>')
    assert html == '<a href="https://kompege.ru/doc" target="_blank" rel="noreferrer">a</a><a>b</a>'


def test_sanitize_escapes_text():
    assert sanitize("<p>1 &lt; 2 &amp;&amp; <b>x</b></p>")[0] == "<p>1 &lt; 2 &amp;&amp; <b>x</b></p>"


def test_sanitize_converts_math_delimiters_outside_code():
    html, _ = sanitize(r"<p>\(x^2\) и \[y\]</p><pre>\(raw\)</pre><code>\[raw\]</code>")
    assert html == r"<p>$x^2$ и $$y$$</p><pre>\(raw\)</pre><code>\[raw\]</code>"


def test_sanitize_table_keeps_only_numeric_spans():
    html, _ = sanitize('<table><tr><td colspan="2" rowspan="x" style="a">1</td></tr></table>')
    assert html == '<table><tr><td colspan="2">1</td></tr></table>'


def test_sanitize_images_become_placeholders_in_order():
    html, images = sanitize(
        '<img src="/img/a.png" style="width: 300px">'
        '<img src="data:image/png;base64,AAAA" width="5000">'
        '<img src="javascript:x">'
        '<img src="ftp://x/y.png">'
    )
    assert images == ["https://kompege.ru/img/a.png", "data:image/png;base64,AAAA"]
    assert html == (
        f'<img src="{image_placeholder(0)}" style="width:300px; max-width:100%;">'
        f'<img src="{image_placeholder(1)}" style="width:2000px; max-width:100%;">'
    )


def test_sanitize_closes_unclosed_tags():
    assert sanitize("<p><b>x")[0] == "<p><b>x</b></p>"


def test_sanitize_ignores_stray_closing_tags():
    assert sanitize("x</b></p>")[0] == "x"


@pytest.mark.parametrize("url", [
    "http://127.0.0.1/x", "http://localhost:8000/", "http://10.0.0.5/a.png", "http://192.168.1.1/",
    "http://169.254.169.254/latest/meta-data", "http://[::1]/", "http://0.0.0.0/", "ftp://kompege.ru/x",
    "file:///etc/passwd", "javascript:alert(1)",
])
def test_downloads_never_reach_internal_addresses(url):
    with pytest.raises(KompegeError):
        check_public_url(url)


def test_public_addresses_are_allowed():
    check_public_url("https://93.184.216.34/a.png")
