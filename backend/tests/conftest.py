import os
from pathlib import Path

import pytest

FIXTURES_DIR = Path(os.environ.get("TEST_FIXTURES_DIR") or Path(__file__).resolve().parents[2] / "tests" / "fixtures")


@pytest.fixture(scope="session")
def fixtures_dir() -> Path:
    return FIXTURES_DIR
