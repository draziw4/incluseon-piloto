import os
import unittest
from datetime import datetime
from unittest.mock import Mock

os.environ.setdefault("DATABASE_URL", "postgresql+asyncpg://test:test@localhost/test")
os.environ.setdefault("SECRET_KEY", "test-secret-key-that-is-not-used-in-production")

import date_utils


class DateUtilsTests(unittest.TestCase):
    def test_utc_after_21h_stays_on_the_same_local_day(self):
        self.assertEqual(date_utils.utc_to_local(datetime(2026, 12, 23, 1, 30)), datetime(2026, 12, 22, 22, 30))

    def test_local_now_has_no_timezone_like_appointments(self):
        self.assertIsNone(date_utils.current_local_datetime().tzinfo)

    def test_behavior_chart_uses_the_local_day(self):
        from services.analytics_service import _build_behavior_metrics

        record = Mock(
            created_at=datetime(2026, 12, 23, 1, 30), intensity=3, environment=None, strategy_used=None
        )
        evolution = _build_behavior_metrics([record])["intensity_evolution"]
        self.assertEqual(evolution, [{"date": "22/12", "intensity": 3}])
