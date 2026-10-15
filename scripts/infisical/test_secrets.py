"""Verify the named-key boundary without real credentials or network calls."""
import subprocess
import unittest
from unittest.mock import patch
import run as launcher


class SecretsTests(unittest.TestCase):
    def test_fetch_is_pinned_and_allowlisted(self):
        def fake(command, **options):
            self.assertIn(launcher.PROJECT, command)
            self.assertEqual(command[1:4], ['secrets', 'get', 'OPENROUTER_API_KEY'])
            self.assertNotIn('export', command)
            self.assertNotIn('INFISICAL_TOKEN', options['env'])
            self.assertNotIn('OPENROUTER_API_KEY', options['env'])
            self.assertTrue(options['capture_output'])
            return subprocess.CompletedProcess(command, 0, 'fixture-key\n', '')
        with patch.dict(launcher.os.environ, {'INFISICAL_TOKEN': 'fixture-token', 'OPENROUTER_API_KEY': 'stale-key'}):
            self.assertEqual(launcher.load_key(fake)['OPENROUTER_API_KEY'], 'fixture-key')

    def test_failure_does_not_reuse_stale_key(self):
        with self.assertRaises(ValueError):
            launcher.load_key(lambda *a, **kw: subprocess.CompletedProcess(a, 1, '', 'sensitive upstream text'))

    def test_project_overrides_are_rejected(self):
        with self.assertRaises(ValueError):
            launcher.main(['dev', '--projectId', 'another-project'])


if __name__ == '__main__':
    unittest.main()
