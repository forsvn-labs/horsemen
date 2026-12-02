"""Future-date checks must accept today's date in every time zone.

Regression: a PROGRESS update dated 2026-12-02 in UTC+7 failed CI at
2026-12-01T17:16Z, because the runner compared it with its own UTC date.
v2 applies the same rule to Shipped dates.
"""
import os
import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from horsemen_core import records

CI_CLOCK = datetime(2026, 12, 1, 17, 16, tzinfo=timezone.utc)


def shipped(day):
    return f"# Progress\n\nNext action: x\n\n## Shipped\n\n- {day}: a thing.\n"


def codes(text):
    found = []
    records.check_progress(text, lambda level, code, *rest: found.append(code))
    return found


class FutureDates(unittest.TestCase):
    def setUp(self):
        env = mock.patch.dict(os.environ)
        env.start()
        self.addCleanup(env.stop)
        os.environ.pop("HORSEMEN_TODAY", None)
        clock = mock.patch.object(records, "utc_now", return_value=CI_CLOCK)
        clock.start()
        self.addCleanup(clock.stop)

    def test_date_already_reached_east_of_utc_is_not_future(self):
        self.assertNotIn("shipped-future", codes(shipped("2026-12-02")))

    def test_date_no_time_zone_has_reached_is_future(self):
        self.assertIn("shipped-future", codes(shipped("2026-12-03")))

    def test_fixed_today_still_controls_the_check(self):
        os.environ["HORSEMEN_TODAY"] = "2026-12-01"
        self.assertIn("shipped-future", codes(shipped("2026-12-02")))

    def test_staleness_keeps_the_local_date(self):
        os.environ["HORSEMEN_TODAY"] = "2026-12-01"
        self.assertEqual(records.today(), "2026-12-01")
        self.assertEqual(records.latest_date(), "2026-12-01")


if __name__ == "__main__":
    unittest.main()
