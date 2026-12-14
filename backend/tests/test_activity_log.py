import unittest

from access_policy import ToolAccess, role_has_tool
from models.models import UserRole
from services.activity_service import normalize_path, should_record, tool_for_path


class ActivityLogTests(unittest.TestCase):
    def test_ids_are_removed_from_paths(self):
        self.assertEqual(normalize_path("/api/students/42/goals/7", "/api"), "/students/:id/goals/:id")
        self.assertEqual(normalize_path("/students/42"), "/students/:id")

    def test_tool_mapping(self):
        self.assertEqual(tool_for_path("/behavior-records"), "registros")
        self.assertEqual(tool_for_path("/students/:id/goals"), "metas")
        self.assertEqual(tool_for_path("/desconhecido"), "outros")

    def test_noise_is_not_recorded(self):
        self.assertFalse(should_record("GET", "/ready", 200, None))
        self.assertFalse(should_record("GET", "/notifications", 200, 3))
        self.assertFalse(should_record("GET", "/auth/me", 200, 3))
        self.assertFalse(should_record("GET", "/users/me", 200, 3))
        self.assertFalse(should_record("GET", "/admin/activity", 200, 1))
        self.assertFalse(should_record("GET", "/students", 401, None))
        self.assertFalse(should_record("POST", "/auth/login", 422, None))

    def test_use_and_security_events_are_recorded(self):
        self.assertTrue(should_record("GET", "/students", 200, 3))
        self.assertTrue(should_record("POST", "/auth/login", 401, None))
        self.assertTrue(should_record("GET", "/users", 403, 5))
        self.assertTrue(should_record("GET", "/admin/activity", 403, 5))

    def test_only_admin_sees_activity_panel(self):
        for role in UserRole:
            self.assertEqual(
                role_has_tool(role, ToolAccess.ADMIN_ACTIVITY),
                role == UserRole.ADMIN,
            )


class HealthCheckLogFilterTests(unittest.TestCase):
    def _record(self, path, status_code):
        import logging
        return logging.LogRecord("uvicorn.access", logging.INFO, __file__, 0,
                                 '%s - "%s %s HTTP/%s" %d', ("1.2.3.4:0", "GET", path, "1.1", status_code), None)

    def test_successful_health_checks_are_hidden(self):
        from observability import HealthCheckAccessFilter
        log_filter = HealthCheckAccessFilter()
        self.assertFalse(log_filter.filter(self._record("/api/ready", 200)))
        self.assertTrue(log_filter.filter(self._record("/api/ready", 503)))
        self.assertTrue(log_filter.filter(self._record("/api/students/24", 200)))
