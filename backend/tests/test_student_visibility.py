import inspect
import os
import unittest
from types import SimpleNamespace

os.environ.setdefault("DATABASE_URL", "postgresql+asyncpg://test:test@localhost:5432/test")
os.environ.setdefault("SECRET_KEY", "test-secret-key-that-is-not-used-in-production")
os.environ.setdefault("OPENAI_API_KEY", "test-key")

from models.models import UserRole  # noqa: E402
from routes import dashboard, student_folders, students  # noqa: E402


class StudentVisibilityTests(unittest.TestCase):
    """A link with can_view=false must not reveal the student anywhere."""

    def test_dashboard_visibility_requires_can_view(self):
        user = SimpleNamespace(id=7, role=UserRole.AEE)
        sql = str(dashboard.get_visible_student_ids_query(user))
        self.assertIn("student_professionals.can_view IS true", sql)

    def test_listing_queries_require_can_view(self):
        for module in (students, student_folders):
            source = inspect.getsource(module)
            self.assertIn("StudentProfessional.can_view.is_(True)", source, module.__name__)


if __name__ == "__main__":
    unittest.main()
