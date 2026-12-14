"""Validate the exact files used for manual publication. No uploads or extraction."""
from email.parser import BytesParser
from hashlib import sha256
import json
from pathlib import Path
import re
import stat
import subprocess
import sys
import tarfile
import tomllib
import zipfile

root = Path(__file__).resolve().parents[1]
js, py = root / "javascript", root / "python"
npm = json.loads((js / "package.json").read_bytes())
pypi = tomllib.loads((py / "pyproject.toml").read_text("utf-8"))["project"]
version = pypi["version"]
stem = f"euromail_sdk-{version}"
info = f"{stem}.dist-info"
egg = "euromail_sdk.egg-info"
tarball = js / f"{npm['name'].lstrip('@').replace('/', '-')}-{npm['version']}.tgz"
source = py / "dist" / f"{stem}.tar.gz"
wheel = py / "dist" / f"{stem}-py3-none-any.whl"
repository = "https://github.com/chronis-arcadia/euromail-sdks"
owner = "Arcaniz LLC"
home = "https://euromail.net"
docs = home + "/docs/sdk"
license_text = (js / "LICENSE").read_bytes()

# Exact file lists guard against accidental additions, including stale build output.
js_files = {"LICENSE", "README.md", "CHANGELOG.md", "package.json", "cli.mjs",
            "dist/index.js", "dist/index.d.ts", "examples/send.mjs", "examples/receiver.mjs"}
module = {"euromail_sdk/__init__.py", "euromail_sdk/py.typed"}
sdist_files = module | {"LICENSE", "README.md", "pyproject.toml", "PKG-INFO", "MANIFEST.in",
                         "setup.cfg", f"{egg}/PKG-INFO", f"{egg}/SOURCES.txt",
                         f"{egg}/dependency_links.txt", f"{egg}/top_level.txt"}
wheel_files = module | {f"{info}/{path}" for path in
                        ("METADATA", "WHEEL", "RECORD", "top_level.txt", "licenses/LICENSE")}

sensitive = re.compile(
    rb"-----BEGIN [\w ]*PRIVATE KEY-----|(?:AKIA|ASIA)[A-Z0-9]{16}|"
    rb"(?:em_|sk_live_|sk_test_|npm_|pypi-|ghp_|github_pat_)[\w-]{24,}|"
    rb"(?i:postgres(?:ql)?://|DATABASE_URL|AWS_SECRET_ACCESS_KEY|NPM_TOKEN|TWINE_PASSWORD|"
    rb"/run/secrets|[a-z]:\\(?:users|projects)\\|"
    rb"https?://[^/\s]+:[^/\s]+@)"
)


def require(ok, message):
    if not ok:
        raise SystemExit(message)


def inspect(path, prefix, expected):
    files = {}

    def include(name, content):
        require(name.startswith(prefix), f"Unexpected path in {path.name}: {name}")
        name = name.removeprefix(prefix)
        require(name in expected and name not in files, f"Unexpected or duplicate file: {name}")
        require(not sensitive.search(content), f"Review possible private material in {name}")
        files[name] = content

    if path == wheel:
        with zipfile.ZipFile(path) as archive:
            for member in archive.infolist():
                require(not stat.S_ISLNK(member.external_attr >> 16), "Unexpected wheel link")
                include(member.filename, archive.read(member))
    else:
        with tarfile.open(path, "r:gz") as archive:
            for member in archive:
                if member.isdir():
                    require(any((prefix + n).startswith(member.name + "/") for n in expected),
                            "Unexpected archive directory")
                    continue
                require(member.isfile(), "Unexpected archive link or special file")
                include(member.name, archive.extractfile(member).read())
    require(set(files) == expected, f"Missing files in {path.name}: {expected - set(files)}")
    return files


def main():
    require(npm["name"] == "@euromail-net/sdk" and pypi["name"] == "euromail-sdk", "Check package names")
    require(npm["repository"] == {"type": "git", "url": "git+" + repository + ".git",
                                   "directory": "javascript"}
            and npm["bugs"]["url"] == repository + "/issues", "Check npm source and issue links")
    require(npm["author"] == owner and npm["license"] == "MIT" and npm["homepage"] == home
            and npm["documentation"] == docs and npm["keywords"], "Check npm metadata")
    require(npm.get("publishConfig", {}).get("access") == "public" and not npm.get("private"),
            "Check npm visibility")
    require(b"Copyright (c) 2026 Arcaniz LLC" in license_text and
            license_text == (py / "LICENSE").read_bytes() == (root / "LICENSE").read_bytes(), "Check SDK licenses")

    packed = inspect(tarball, "package/", js_files)
    sdist = inspect(source, stem + "/", sdist_files)
    whl = inspect(wheel, "", wheel_files)
    require(json.loads(packed["package.json"]) == npm, "Stale npm metadata")
    for path in js_files - {"package.json"}:
        require(packed[path] == (js / path).read_bytes(), f"Stale npm file: {path}")
    for path in ("pyproject.toml", "README.md", "MANIFEST.in"):
        require(sdist[path] == (py / path).read_bytes(), f"Stale Python file: {path}")
    for path in module:
        require(sdist[path] == whl[path] == (py / path).read_bytes(), f"Stale Python file: {path}")
    require(sdist["LICENSE"] == whl[f"{info}/licenses/LICENSE"] == license_text, "Missing MIT text")
    for data in (sdist["PKG-INFO"], whl[f"{info}/METADATA"]):
        meta = BytesParser().parsebytes(data)
        require(meta["Name"] == pypi["name"] and meta["Version"] == version
                and meta["Author"] == owner and meta["Keywords"]
                and meta["License-Expression"] == "MIT" and meta["License-File"] == "LICENSE"
                and {f"Documentation, {docs}", f"Homepage, {home}", f"Repository, {repository}",
                     f"Issues, {repository}/issues"} <= set(meta.get_all("Project-URL", [])),
                "Check Python metadata")
    subprocess.run([sys.executable, "-m", "twine", "check", "--strict", str(wheel), str(source)],
                   check=True)
    for path in (tarball, wheel, source):
        print(sha256(path.read_bytes()).hexdigest(), path.relative_to(root))


if __name__ == "__main__":
    main()
