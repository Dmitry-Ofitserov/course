from dataclasses import dataclass, field

import asyncpg


@dataclass
class Problem:
    id: int
    level: int
    number: int
    control: bool
    attempts: list[int]
    answers: list[list[str]]


@dataclass
class Variation:
    id: int
    task: int
    position: int
    problems: list[Problem] = field(default_factory=list)

    def level(self, level: int) -> list[Problem]:
        return [p for p in self.problems if p.level == level]

    def problem(self, level: int, number: int) -> Problem:
        return self.level(level)[number - 1]

    def controls(self, level: int) -> list[Problem]:
        return [p for p in self.level(level) if p.control]


def attempt_content(answer: list[str], text: str = "Условие") -> dict:
    return {
        "text": text,
        "answer": answer,
        "solutions": {"analytical": [], "spreadsheet": [], "code": ["print(42)"]},
    }


class Content:
    """Живой, видимый ученикам контент, записанный прямо в БД — как после публикации."""

    def __init__(self, db: asyncpg.Connection):
        self.db = db

    async def task_node(self, task: int) -> int:
        node = await self.db.fetchval(
            "SELECT id FROM task_tree WHERE parent_id IS NULL AND position = $1", task
        )
        if node is None:
            node = await self.db.fetchval(
                "INSERT INTO task_tree (parent_id, title, position) VALUES (NULL, $1, $2) RETURNING id",
                f"Задание {task}", task,
            )
        return node

    async def variation(
        self,
        task: int = 17,
        levels: tuple = ((2, 1), (1, 0), (1, 0)),
        attempts: int = 1,
        title: str = "Вариация",
        hidden: bool = False,
    ) -> Variation:
        """`levels` — (обычных задач, контрольных) на уровень; ответ задачи — её id и номер попытки."""
        task_id = await self.task_node(task)
        position = await self.db.fetchval(
            "SELECT COALESCE(MAX(position), 0) + 1 FROM task_tree WHERE parent_id = $1", task_id
        )
        variation_id = await self.db.fetchval(
            "INSERT INTO task_tree (parent_id, title, position, is_hidden) VALUES ($1, $2, $3, $4) RETURNING id",
            task_id, title, position, hidden,
        )
        variation = Variation(variation_id, task, position)
        node_position = 0
        for level, (plain, controls) in enumerate(levels, start=1):
            for index in range(plain + controls):
                control = index >= plain
                title = f"lvl{level}" if index == 0 else "control" if index == plain else ""
                node_position += 1
                problem_id = await self.db.fetchval(
                    "INSERT INTO task_tree (parent_id, title, position) VALUES ($1, $2, $3) RETURNING id",
                    variation_id, title, node_position,
                )
                answers = [[f"{problem_id}-{n}"] for n in range(1, attempts + 1)]
                attempt_ids = [
                    await self.db.fetchval(
                        "INSERT INTO problem_variations (task_tree_id, position, content) VALUES ($1, $2, $3) RETURNING id",
                        problem_id, n, attempt_content(answers[n - 1], f"Условие {problem_id}.{n}"),
                    )
                    for n in range(1, attempts + 1)
                ]
                variation.problems.append(Problem(problem_id, level, index + 1, control, attempt_ids, answers))
        return variation

    async def add_attempt(self, problem: Problem, hidden: bool = False) -> int:
        position = len(problem.attempts) + 1
        answer = [f"{problem.id}-{position}"]
        attempt_id = await self.db.fetchval(
            "INSERT INTO problem_variations (task_tree_id, position, content, is_hidden) VALUES ($1, $2, $3, $4) RETURNING id",
            problem.id, position, attempt_content(answer), hidden,
        )
        problem.attempts.append(attempt_id)
        problem.answers.append(answer)
        return attempt_id

    async def drafts(self) -> list[dict]:
        rows = await self.db.fetch(
            "SELECT id, entity_kind, entity_id, op, payload, group_key, state FROM content_revisions "
            "WHERE state = 'draft' ORDER BY id"
        )
        return [dict(row) for row in rows]
