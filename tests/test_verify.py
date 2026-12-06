"""Scheduling contracts for the verification driver."""
from pathlib import Path
import sys
import tempfile
import threading
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from verify import discover_test_files, order_test_files, run_phases, run_unittest_files


class VerifyPhases(unittest.TestCase):
    def test_serial_does_not_start_later_phase_after_failure(self):
        events = []

        def fail():
            events.append("first")
            raise RuntimeError("first failed")

        with self.assertRaisesRegex(RuntimeError, "first failed"):
            run_phases((fail, lambda: events.append("second")), jobs=1)
        self.assertEqual(events, ["first"])

    def test_parallel_runs_together_and_reports_both_failures(self):
        together = threading.Barrier(2)

        def fail(label):
            together.wait(timeout=10)
            raise RuntimeError(f"{label} failed")

        with self.assertRaisesRegex(RuntimeError, "source failed.*package failed"):
            run_phases((lambda: fail("source"), lambda: fail("package")), jobs=2)


class ParallelUnittestDiscovery(unittest.TestCase):
    def test_discovers_and_runs_every_test_file_in_parallel(self):
        with tempfile.TemporaryDirectory() as folder:
            tests_dir = Path(folder)
            expected = ["test_alpha.py", "test_beta.py", "test_gamma.py"]
            for name in expected + ["fixture_helper.py", "test_notes.cjs"]:
                (tests_dir / name).write_text("")

            self.assertEqual(discover_test_files(tests_dir), expected)
            together = threading.Barrier(len(expected))
            seen = []
            lock = threading.Lock()

            def runner(filename):
                together.wait(timeout=10)
                with lock:
                    seen.append(filename)
                return 0, f"ok {filename}\n", 0.01

            completed = []
            ordered = run_unittest_files(tests_dir, runner, workers=3, on_complete=completed.append)
            self.assertEqual(sorted(seen), expected)
            self.assertEqual([item[0] for item in ordered], expected)
            self.assertEqual(len(completed), 1)
            self.assertEqual([item[0] for item in completed[0]], expected)

    def test_parallel_surfaces_all_failures_without_hiding_any(self):
        with tempfile.TemporaryDirectory() as folder:
            tests_dir = Path(folder)
            files = ["test_a.py", "test_b.py", "test_c.py"]
            for name in files:
                (tests_dir / name).write_text("")

            ran = []
            lock = threading.Lock()
            completed = []

            def runner(filename):
                with lock:
                    ran.append(filename)
                code = 1 if filename in ("test_a.py", "test_c.py") else 0
                return code, f"out {filename}\n", 0.01

            with self.assertRaisesRegex(RuntimeError, r"test_a\.py, test_c\.py"):
                run_unittest_files(tests_dir, runner, workers=3, on_complete=completed.append)
            self.assertEqual(sorted(ran), files)
            self.assertEqual(len(completed), 1)
            self.assertEqual([item[0] for item in completed[0]], files)

    def test_orders_known_slow_files_first(self):
        ordered = order_test_files(["test_verify.py", "test_cli.py", "test_canvas_read.py", "test_alpha.py"])
        self.assertEqual(ordered[:2], ["test_canvas_read.py", "test_cli.py"])
        self.assertEqual(ordered[2:], ["test_alpha.py", "test_verify.py"])


if __name__ == "__main__":
    unittest.main()
