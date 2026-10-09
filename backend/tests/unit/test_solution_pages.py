from app.routes.problems import _referenced_files


def test_solution_pages_keep_their_images_referenced():
    content = {
        "text": '<img src="http://x/uploads/correct-solutions/analytical/cond.png">',
        "solutions": {
            "analytical": [
                "legacy.png",
                {"html": '<p>Шаг</p><img src="http://x/uploads/correct-solutions/analytical/a.png">'
                         '<img src="http://x/uploads/correct-solutions/analytical/b.png" style="width:300px">'},
                {"html": "<p>только текст</p>"},
                {"broken": True},
            ],
            "spreadsheet": ["t.xlsx"],
        },
    }
    analytical, spreadsheet = _referenced_files(content)
    assert analytical == {"cond.png", "legacy.png", "a.png", "b.png"}
    assert spreadsheet == {"t.xlsx"}


def test_image_names_with_spaces_brackets_and_escapes_are_read_whole():
    base = "http://x/uploads/correct-solutions/analytical/"
    content = {
        "text": f'<p>Схема</p><img src="{base}Нир (2) Image[16].jpg" style="width: 300px;">',
        "solutions": {
            "analytical": [
                {"html": f'<img src="{base}01_алгоритм решения.png" />'},
                {"html": f'<img src="{base}photo_2026-08-25_21-27-24 (2).jpg">'},
                {"html": f'<img src="{base}%D0%B4%D0%B2%D0%B0%20%D1%81%D0%BB%D0%BE%D0%B2%D0%B0.png">'},
                {"html": f"<img src='{base}a&amp;b.png'>"},
            ],
        },
    }
    analytical, _spreadsheet = _referenced_files(content)
    assert analytical == {
        "Нир (2) Image[16].jpg",
        "01_алгоритм решения.png",
        "photo_2026-08-25_21-27-24 (2).jpg",
        "два слова.png",
        "a&b.png",
    }


def test_spreadsheet_entries_may_carry_a_hidden_flag():
    content = {"solutions": {"spreadsheet": ["a.xlsx", {"name": "b.xlsx", "hidden": True}, {"name": "../c.xlsx"}, {"x": 1}]}}
    _analytical, spreadsheet = _referenced_files(content)
    assert spreadsheet == {"a.xlsx", "b.xlsx", "c.xlsx"}


def test_students_see_written_code_and_unhidden_files_only():
    from app.solutions import public_solutions

    solutions = {
        "code": ["print(1)", " \n", "", None],
        "analytical": ["old.png", {"html": "<p>да</p>"}, {"html": "<p>нет</p>", "hidden": True}],
        "spreadsheet": [{"name": "a.xlsx", "hidden": True}, "b.xlsx"],
    }
    assert public_solutions(solutions) == {
        "code": ["print(1)"],
        "analytical": ["old.png", {"html": "<p>да</p>"}],
        "spreadsheet": ["b.xlsx"],
    }
    assert public_solutions(None) == {"code": [], "analytical": [], "spreadsheet": []}
