"""Load only Shelfer's named application secret through the human CLI login."""
import json
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
PROJECT = '77d395b6-7a0d-454e-906d-da4b53dc3817'
KEY = 'OPENROUTER_API_KEY'
AUTH_KEYS = {'INFISICAL_TOKEN', 'INFISICAL_CLIENT_SECRET', 'INFISICAL_UNIVERSAL_AUTH_CLIENT_SECRET', 'INFISICAL_UNIVERSAL_AUTH_ACCESS_TOKEN', 'INFISICAL_PROJECT_ID'}


def load_key(run=subprocess.run):
    config = json.loads((ROOT / '.infisical.json').read_text())
    if config.get('workspaceId') != PROJECT or config.get('domain') != 'https://app.infisical.com':
        raise ValueError('Infisical project or domain mismatch.')
    environment = {k: v for k, v in os.environ.items() if k not in AUTH_KEYS and k != KEY}
    result = run(['infisical', 'secrets', 'get', KEY, '--projectId', PROJECT,
                  '--domain', 'https://app.infisical.com', '--env', 'dev', '--path', '/',
                  '--plain', '--silent', '--include-imports=false', '--expand=false', '--telemetry=false'],
                 cwd=ROOT, env=environment, capture_output=True, text=True, timeout=60)
    if result.returncode or not result.stdout.strip() or '\0' in result.stdout:
        raise ValueError('Infisical key unavailable. Check the human CLI login.')
    environment[KEY] = result.stdout.strip()
    return environment


def main(arguments):
    if not arguments or arguments[0] not in ('dev', 'start', 'check') or arguments[1:] not in ([], ['--port', 'auto'], ['--port=auto']):
        raise ValueError('Use dev, start or check; only --port auto is supported.')
    environment = load_key()
    if arguments[0] == 'check':
        print('OPENROUTER_API_KEY: present (Infisical dev /).')
        return
    os.chdir(ROOT)
    os.execvpe('node', ['node', 'server.mjs', '--port', 'auto'], environment)


if __name__ == '__main__':
    try:
        main(sys.argv[1:])
    except KeyboardInterrupt:
        sys.exit(130)
    except Exception:
        print('Shelfer secret setup failed. Check Infisical login and project configuration; credential details suppressed.', file=sys.stderr)
        sys.exit(1)
