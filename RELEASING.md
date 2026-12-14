# SDK releases

This repository is the source of truth for the EuroMail SDKs. Make client changes, update examples, run package tests and prepare releases here. JavaScript and Python have independent versions. Both SDKs use the [MIT license](LICENSE).

| Client | Version source | Registry |
| --- | --- | --- |
| JavaScript, TypeScript and CLI | [javascript/package.json](javascript/package.json) | [@euromail-net/sdk](https://www.npmjs.com/package/@euromail-net/sdk) |
| Python | [python/pyproject.toml](python/pyproject.toml) | [euromail-sdk](https://pypi.org/project/euromail-sdk/) |

## Prepare the release

1. Review the [public API contract](https://euromail.net/openapi.json) and update tests, examples and the affected SDK guide.
2. Bump the version for each package you intend to publish. Keep the JavaScript lockfile in sync with `npm --prefix javascript install --package-lock-only`. Use a new version for every upload.
3. Commit the reviewed changes. Run the following commands in PowerShell at the repository root. The archive checker uses Python 3.11 or later for TOML support. The Python SDK itself supports Python 3.10 and later.

```powershell
npm.cmd --prefix javascript ci
if ($LASTEXITCODE -ne 0) { throw 'JavaScript dependencies failed to install.' }
py -3.12 -m venv .venv
$env:SDK_PYTHON = (Resolve-Path '.\.venv\Scripts\python.exe').Path
& $env:SDK_PYTHON -m pip install build twine
if ($LASTEXITCODE -ne 0) { throw 'Python tools failed to install.' }
node .\scripts\package-clients.mjs
if ($LASTEXITCODE -ne 0) { throw 'SDK checks failed.' }
```

This builds the npm tarball, Python source archive and wheel. It runs both test suites, checks archive contents against explicit file lists, compares the packaged source and licenses, validates metadata with Twine and prints SHA-256 checksums. No upload occurs. To repeat the checks without rebuilding, run `& $env:SDK_PYTHON .\scripts\check-sdk-archives.py`.

## Verify the exact artifacts

Use the same PowerShell session. Inspect the files and checksums, install them into clean test projects and verify imports, the CLI and the changed features. Keep test credentials out of logs. Never send a live message during automated package tests.

```powershell
$jsVersion = (Get-Content -Raw .\javascript\package.json | ConvertFrom-Json).version
$pyVersion = & $env:SDK_PYTHON -c "import tomllib; print(tomllib.load(open('python/pyproject.toml','rb'))['project']['version'])"
$tarball = (Resolve-Path ".\javascript\euromail-net-sdk-$jsVersion.tgz").Path
$wheel = (Resolve-Path ".\python\dist\euromail_sdk-$pyVersion-py3-none-any.whl").Path
$source = (Resolve-Path ".\python\dist\euromail_sdk-$pyVersion.tar.gz").Path
Get-FileHash -LiteralPath $tarball, $wheel, $source -Algorithm SHA256
```

## Publish manually

Run only the block for the package you intend to release. Verify the target registry, account and version first. The commands upload the reviewed files without rebuilding them.

### npm

Sign in with publish access for the `@euromail-net` scope. Check the identity before publishing.

```powershell
npm.cmd login --registry=https://registry.npmjs.org/
npm.cmd whoami --registry=https://registry.npmjs.org/
```

```powershell
npm.cmd publish $tarball --access public --registry=https://registry.npmjs.org/
```

### PyPI

Enter a project-scoped API token at the Twine password prompt. Do not put the token in a command line or commit it to a file.

```powershell
& $env:SDK_PYTHON -m twine upload --repository-url https://upload.pypi.org/legacy/ --username __token__ $wheel $source
```

If a partial upload occurs, check the registry and upload only the missing file.

## Confirm the release

Check the published version and digests for each release, then install from its registry in a fresh consumer project.

```powershell
npm.cmd view "@euromail-net/sdk@$jsVersion" name version license dist.integrity --registry=https://registry.npmjs.org/
(Invoke-RestMethod -Uri "https://pypi.org/pypi/euromail-sdk/$pyVersion/json").urls |
  Select-Object filename, @{Name='SHA256'; Expression={$_.digests.sha256}}
```
