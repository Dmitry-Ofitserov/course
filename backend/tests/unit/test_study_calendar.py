from datetime import date, datetime, timezone

import pytest

from app import study_calendar
from app.study_calendar import (
    _valid_dates, course_weeks, exam_for_weeks, lesson_week, monday_of, week_number, weeks_left, year_start,
)


class FakeConn:
    def __init__(self, settings: dict):
        self.settings = settings

    async def fetchval(self, query: str):
        for key, value in self.settings.items():
            if f"'{key}'" in query:
                return value
        return None


@pytest.fixture
def today(monkeypatch):
    def set_today(day: date):
        monkeypatch.setattr(study_calendar, "moscow_today", lambda: day)
    return set_today


def test_monday_of():
    assert monday_of(date(2026, 9, 21)) == date(2026, 9, 21)
    assert monday_of(date(2026, 9, 27)) == date(2026, 9, 21)
    assert monday_of(date(2026, 9, 1)) == date(2026, 8, 31)


def test_year_start_is_monday_of_first_september_before_exam():
    assert year_start(date(2027, 6, 1)) == date(2026, 8, 31)


def test_week_number_starts_at_one():
    exam = date(2027, 6, 1)
    assert week_number(date(2026, 8, 31), exam) == 1
    assert week_number(date(2026, 9, 7), exam) == 2
    assert week_number(date(2026, 11, 2), exam) == 10


def test_weeks_left_counts_whole_weeks_to_exam_week():
    exam = date(2027, 6, 3)
    assert weeks_left(date(2027, 5, 31), exam) == 0
    assert weeks_left(date(2027, 5, 24), exam) == 1


def test_lesson_week_from_lesson_date_and_offset():
    lesson = {"lesson_date": date(2026, 9, 24), "created_at": None, "week_offset": 0}
    assert lesson_week(lesson) == date(2026, 9, 21)
    assert lesson_week({**lesson, "week_offset": -1}) == date(2026, 9, 14)
    assert lesson_week({**lesson, "week_offset": None}) == date(2026, 9, 21)


def test_lesson_week_falls_back_to_created_at_in_moscow():
    late_sunday_utc = datetime(2026, 9, 27, 22, 30, tzinfo=timezone.utc)
    lesson = {"lesson_date": None, "created_at": late_sunday_utc, "week_offset": 0}
    assert lesson_week(lesson) == date(2026, 9, 28)


def test_valid_dates_sorts_and_drops_garbage():
    value = [
        {"date": "2027-06-10", "title": "резерв"},
        {"date": "not a date"},
        "junk",
        {"date": "2027-06-01"},
    ]
    assert _valid_dates(value) == [
        {"date": "2027-06-01", "title": ""},
        {"date": "2027-06-10", "title": "резерв"},
    ]
    assert _valid_dates(None) == []


async def test_exam_date_picks_nearest_upcoming_wave(today):
    today(date(2027, 6, 5))
    conn = FakeConn({"exam_dates": [{"date": "2027-06-01"}, {"date": "2027-06-10"}, {"date": "2027-07-01"}]})
    assert await study_calendar.exam_date(conn) == date(2027, 6, 10)


async def test_exam_date_today_still_counts_as_upcoming(today):
    today(date(2027, 6, 10))
    conn = FakeConn({"exam_dates": [{"date": "2027-06-10"}]})
    assert await study_calendar.exam_date(conn) == date(2027, 6, 10)


async def test_exam_date_all_passed_returns_latest(today):
    today(date(2027, 8, 1))
    conn = FakeConn({"exam_dates": [{"date": "2027-06-01"}, {"date": "2027-07-01"}]})
    assert await study_calendar.exam_date(conn) == date(2027, 7, 1)


async def test_exam_date_uses_legacy_row_when_list_is_absent(today):
    today(date(2026, 9, 25))
    conn = FakeConn({"exam_date": "2027-05-30"})
    assert await study_calendar.exam_date(conn) == date(2027, 5, 30)


async def test_exam_date_empty_list_does_not_fall_back_to_legacy(today):
    today(date(2026, 9, 25))
    conn = FakeConn({"exam_dates": [], "exam_date": "2027-05-30"})
    assert await study_calendar.exam_date(conn) == date(2027, 6, 15)


@pytest.mark.parametrize("now, expected", [
    (date(2026, 9, 25), date(2027, 6, 15)),
    (date(2027, 3, 1), date(2027, 6, 15)),
    (date(2027, 6, 15), date(2027, 6, 15)),
    (date(2027, 6, 16), date(2028, 6, 15)),
])
async def test_exam_date_default_is_next_15_june(today, now, expected):
    today(now)
    assert await study_calendar.exam_date(FakeConn({})) == expected


def test_the_course_runs_to_the_first_exam_not_before_the_last_lesson():
    waves = [date(2027, 7, 1), date(2027, 6, 1)]
    assert exam_for_weeks(waves, date(2026, 9, 28)) == date(2027, 6, 1)
    assert exam_for_weeks(waves, date(2027, 5, 31)) == date(2027, 6, 1)
    assert exam_for_weeks(waves, date(2027, 6, 7)) == date(2027, 7, 1)


def test_past_every_wave_the_course_runs_to_next_june():
    assert exam_for_weeks([date(2027, 6, 1)], date(2027, 9, 6)) == date(2028, 6, 15)
    assert exam_for_weeks([], date(2026, 9, 7)) == date(2027, 6, 15)


def test_course_weeks_counts_the_exam_week():
    assert course_weeks(date(2027, 6, 1)) == 40
    assert course_weeks(date(2027, 7, 1)) == 44


def test_an_undated_lesson_is_planned_for_the_week_after_the_last_dated_one(monkeypatch):
    monkeypatch.setattr(study_calendar, "moscow_today", lambda: date(2026, 10, 7))
    lessons = [
        {"id": 1, "lesson_date": date(2026, 10, 6), "created_at": None, "week_offset": 0},
        {"id": 2, "lesson_date": None, "created_at": None, "week_offset": 0},
    ]
    assert study_calendar.lesson_weeks(lessons) == {1: date(2026, 10, 5), 2: date(2026, 10, 12)}


def test_an_undated_lesson_is_never_planned_in_the_past(monkeypatch):
    monkeypatch.setattr(study_calendar, "moscow_today", lambda: date(2026, 10, 21))
    assert study_calendar.next_lesson_week(date(2026, 10, 5)) == date(2026, 10, 19)
    assert study_calendar.next_lesson_week(None) == date(2026, 10, 19)
