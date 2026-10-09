from datetime import date, datetime, timedelta, timezone

MOSCOW = timezone(timedelta(hours=3))


def _valid_dates(value) -> list[dict]:
    result = []
    for entry in value if isinstance(value, list) else []:
        if not isinstance(entry, dict):
            continue
        try:
            day = date.fromisoformat(str(entry.get("date")))
        except ValueError:
            continue
        result.append({"date": day.isoformat(), "title": str(entry.get("title") or "")})
    return sorted(result, key=lambda entry: entry["date"])


async def exam_dates(conn) -> list[dict]:
    value = await conn.fetchval("SELECT value FROM course_settings WHERE key = 'exam_dates'")
    if value is not None:
        return _valid_dates(value)
    legacy = await conn.fetchval("SELECT value FROM course_settings WHERE key = 'exam_date'")
    return _valid_dates([{"date": legacy}]) if legacy else []


async def exam_date(conn) -> date:
    dates = [date.fromisoformat(entry["date"]) for entry in await exam_dates(conn)]
    today = moscow_today()
    upcoming = [day for day in dates if day >= today]
    if upcoming:
        return upcoming[0]
    if dates:
        return dates[-1]
    candidate = date(today.year, 6, 15)
    return candidate if today <= candidate else date(today.year + 1, 6, 15)


def monday_of(day: date) -> date:
    return day - timedelta(days=day.weekday())


def moscow_today() -> date:
    return datetime.now(MOSCOW).date()


def lesson_week(lesson) -> date:
    base = lesson["lesson_date"]
    if base is None:
        created = lesson["created_at"]
        base = created.astimezone(MOSCOW).date() if created else moscow_today()
    return monday_of(base) + timedelta(weeks=lesson["week_offset"] or 0)


def next_lesson_week(last_dated_week: date | None) -> date:
    this_week = monday_of(moscow_today())
    if last_dated_week is None:
        return this_week
    return max(this_week, last_dated_week + timedelta(weeks=1))


def lesson_weeks(lessons) -> dict:
    weeks = {}
    last_dated = None
    for lesson in lessons:
        if lesson["lesson_date"] is None:
            weeks[lesson["id"]] = next_lesson_week(last_dated)
            continue
        week = lesson_week(lesson)
        weeks[lesson["id"]] = week
        last_dated = week if last_dated is None else max(last_dated, week)
    return weeks


def year_start(exam: date) -> date:
    return monday_of(date(exam.year - 1, 9, 1))


def week_number(week: date, exam: date) -> int:
    return (week - year_start(exam)).days // 7 + 1


def weeks_left(week: date, exam: date) -> int:
    return (monday_of(exam) - week).days // 7


def exam_for_weeks(dates: list[date], last_week: date) -> date:
    for day in sorted(dates):
        if monday_of(day) >= last_week:
            return day
    candidate = date(last_week.year, 6, 15)
    while monday_of(candidate) < last_week:
        candidate = date(candidate.year + 1, 6, 15)
    return candidate


def course_weeks(exam: date) -> int:
    return week_number(monday_of(exam), exam)


async def student_exam_date(conn, student_id: int) -> date:
    rows = await conn.fetch(
        "SELECT lesson_date, created_at, week_offset FROM lessons WHERE student_id = $1", student_id
    )
    if not rows:
        return await exam_date(conn)
    dated = [row for row in rows if row["lesson_date"] is not None] or rows
    dates = [date.fromisoformat(entry["date"]) for entry in await exam_dates(conn)]
    return exam_for_weeks(dates, max(lesson_week(row) for row in dated))
