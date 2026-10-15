"""Verify the named-key boundary without real credentials or network calls."""
import subprocess
import unittest
from unittest.mock import patch
import run as launcher


class SecretsTests(unittest.TestCase):
    def test_fetch_is_pinned_and_allowlisted(self):
        def fake(command, **options):
            self.assertIn(launcher.PROJECT, command)
            self.assertIn(command[2], ('get', 'generate-example-env'))
            self.assertNotIn('export', command)
            self.assertNotIn('INFISICAL_TOKEN', options['env'])
            self.assertNotIn('OPENROUTER_API_KEY', options['env'])
            self.assertTrue(options['capture_output'])
            return subprocess.CompletedProcess(command, 0, 'AGENTBRIDGE_API_KEY=placeholder\n' if command[2] == 'generate-example-env' else 'fixture-key\n', '')
        with patch.dict(launcher.os.environ, {'INFISICAL_TOKEN': 'fixture-token', 'OPENROUTER_API_KEY': 'stale-key'}):
            self.assertEqual(launcher.load_key(fake)['AGENTBRIDGE_API_KEY'], 'fixture-key')

    def test_optional_gateway_token_never_reuses_provider_credentials(self):
        calls = []
        def fake(command, **options):
            calls.append(command)
            return subprocess.CompletedProcess(command, 0, "OPENROUTER_API_KEY=placeholder\n", "")
        with patch.dict(launcher.os.environ, {"OPENROUTER_API_KEY": "stale-key", "AGENTBRIDGE_API_KEY": "stale-gateway-key", "VERCEL_ENV": "production"}):
            env = launcher.load_key(fake)
        self.assertEqual(len(calls), 1)
        self.assertEqual(env["OPENROUTER_API_KEY"], "")
        self.assertEqual(env["AGENTBRIDGE_API_KEY"], "")
        self.assertEqual(env["NODE_ENV"], "development")
        self.assertNotIn("VERCEL_ENV", env)

    def test_failure_does_not_reuse_stale_key(self):
        with self.assertRaises(ValueError):
            launcher.load_key(lambda *a, **kw: subprocess.CompletedProcess(a, 1, '', 'sensitive upstream text'))

    def test_project_overrides_are_rejected(self):
        with self.assertRaises(ValueError):
            launcher.main(['dev', '--projectId', 'another-project'])


if __name__ == '__main__':
    unittest.main()
