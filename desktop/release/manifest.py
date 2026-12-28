import argparse
import datetime
import hashlib
import json
import subprocess
from pathlib import Path

from sbom import ROOT
from sbom import write as write_sbom

TARGETS = {
    f"{system}-{arch}"
    for system in ("darwin", "windows", "linux")
    for arch in ("aarch64", "x86_64")
}


def generate(root, version, commit, verifier, public_key):
    config = json.loads(
        (Path(__file__).resolve().parents[1] / "src-tauri/tauri.conf.json").read_text()
    )
    assert public_key.read_text().strip() == config["plugins"]["updater"]["pubkey"]
    platforms = {}
    expected = set()
    for target in sorted(TARGETS):
        provenance = root / f"provenance-{target}.json"
        report = json.loads(provenance.read_text())
        assert report["commit"] == commit and report["version"] == version
        assert report["target"] == target
        formats = {
            "darwin": {"dmg", "app.tar.gz"},
            "windows": {"exe"},
            "linux": {"deb", "AppImage"},
        }[target.split("-")[0]]
        names = {f"Nedra_{version}_{target}.{suffix}" for suffix in formats}
        updater_suffix = {
            "darwin": "app.tar.gz",
            "windows": "exe",
            "linux": "AppImage",
        }[target.split("-")[0]]
        rows = report["artifacts"]
        assert len(rows) == len(names) and {row["file"] for row in rows} == names
        assert all(
            row["updater"] == row["file"].endswith(f".{updater_suffix}")
            for row in rows
        )
        for row in rows:
            path = root / row["file"]
            assert path.stat().st_size == row["bytes"]
            assert hashlib.sha256(path.read_bytes()).hexdigest() == row["sha256"]
            expected.add(path.name)
            if row["updater"]:
                assert target not in platforms
                sig = Path(str(path) + ".sig")
                subprocess.run(
                    [str(verifier), str(public_key), str(path), str(sig), version],
                    check=True,
                )
                platforms[target] = {
                    "url": f"https://github.com/WEBzaytsev/Nedra/releases/download/v{version}/{path.name}",
                    "signature": sig.read_text().strip(),
                }
                expected.add(sig.name)
        expected.add(provenance.name)
    assert set(platforms) == TARGETS
    manifest = {
        "version": version,
        "notes": "A new Nedra release. See the release notes for changes.",
        "pub_date": datetime.datetime.now(datetime.UTC)
        .isoformat()
        .replace("+00:00", "Z"),
        "platforms": platforms,
    }
    (root / "latest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    expected.add("latest.json")
    sbom_name = f"Nedra_{version}.cdx.json"
    write_sbom(root / sbom_name, ROOT, version, commit)
    sbom = json.loads((root / sbom_name).read_text())
    assert sbom["metadata"]["component"]["version"] == version
    assert {row["value"] for row in sbom["metadata"]["properties"]} >= {commit}
    expected.add(sbom_name)
    # The packager's own digests are the reference: a package changed after it was built aborts.
    packaged = dict(
        line.split("  ", 1)[::-1]
        for line in (root / "extension-SHA256SUMS").read_text().splitlines()
    )
    extension = {f"nedra-extension-{b}-{version}.zip" for b in ("chromium", "firefox")}
    assert set(packaged) == extension
    for name in sorted(extension):
        assert hashlib.sha256((root / name).read_bytes()).hexdigest() == packaged[name]
    expected |= extension
    sums = []
    for name in sorted(expected):
        sums.append(
            f"{hashlib.sha256((root / name).read_bytes()).hexdigest()}  {name}\n"
        )
    (root / "SHA256SUMS").write_text("".join(sums))
    return expected | {"SHA256SUMS"}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--artifacts", type=Path, required=True)
    parser.add_argument("--version", required=True)
    parser.add_argument("--commit", required=True)
    parser.add_argument("--verifier", type=Path, required=True)
    parser.add_argument("--public-key", type=Path, required=True)
    args = parser.parse_args()
    files = generate(
        args.artifacts, args.version, args.commit, args.verifier, args.public_key
    )
    print(f"Verified {len(files)} release files for all six native targets")
