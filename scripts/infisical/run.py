"""Load only Shelfer's named application secret through the human CLI login."""
import json
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
PROJECT = '77d395b6-7a0d-454e-906d-da4b53dc3817'
KEY = 'AGENTBRIDGE_API_KEY'
AUTH_KEYS = {'INFISICAL_TOKEN', 'INFISICAL_CLIENT_SECRET', 'INFISICAL_UNIVERSAL_AUTH_CLIENT_SECRET', 'INFISICAL_UNIVERSAL_AUTH_ACCESS_TOKEN', 'INFISICAL_PROJECT_ID'}


def load_key(run=subprocess.run):
    config = json.loads((ROOT / '.infisical.json').read_text())
    if config.get('workspaceId') != PROJECT or config.get('domain') != 'https://app.infisical.com':
        raise ValueError('Infisical project or domain mismatch.')
    environment = {k: v for k, v in os.environ.items() if k not in AUTH_KEYS and k not in (KEY, 'OPENROUTER_API_KEY')}
    flags = ['--projectId', PROJECT, '--domain', 'https://app.infisical.com', '--env', 'dev', '--path', '/', '--silent', '--telemetry=false']
    inventory = run(['infisical', 'secrets', 'generate-example-env', *flags],
                    cwd=ROOT, env=environment, capture_output=True, text=True, timeout=60)
    if inventory.returncode:
        raise ValueError('Infisical development access unavailable.')
    names = {line.split('=', 1)[0].strip() for line in inventory.stdout.splitlines() if '=' in line}
    value = ''
    if KEY in names:
        result = run(['infisical', 'secrets', 'get', KEY, '--plain', '--include-imports=false', '--expand=false', *flags],
                     cwd=ROOT, env=environment, capture_output=True, text=True, timeout=60)
        if result.returncode or not result.stdout.strip() or '\0' in result.stdout:
            raise ValueError('Infisical gateway token unavailable.')
        value = result.stdout.strip()
    environment[KEY] = value
    environment['OPENROUTER_API_KEY'] = ''
    environment['AGENTBRIDGE_BASE_URL'] = environment.get('AGENTBRIDGE_BASE_URL') or 'http://127.0.0.1:8082/api/v1'
    environment['NODE_ENV'] = 'development'
    environment.pop('VERCEL_ENV', None)
    return environment


def main(arguments):
    if not arguments or arguments[0] not in ('dev', 'start', 'check') or arguments[1:] not in ([], ['--port', 'auto'], ['--port=auto']):
        raise ValueError('Use dev, start or check; only --port auto is supported.')
    environment = load_key()
    if arguments[0] == 'check':
        print('Infisical dev /: accessible; AgentBridge token ' + ('present.' if environment[KEY] else 'optional and absent.'))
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
