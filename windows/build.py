#!/usr/bin/env python3
"""Build a per-user installer from pinned, verified upstream files."""
from pathlib import Path
import hashlib, os, shutil, subprocess, tempfile, urllib.request, zipfile

HERE = Path(__file__).resolve().parent
URL = "https://github.com/Sheinices/CrabServer/releases/download/v0.4.0/CrabServer-windows-amd64.zip"
ARCHIVE_HASH = "b3f82c8057c6e310493f90d762eb127baeabc6789b154c9de1f003ddb065730c"
TRAY_HASH = "a0648006bb504c902c7f7e37cbc526373fc72f0d9c52ce2f99ad02aee416af74"

def check(path, expected):
    got = hashlib.sha256(path.read_bytes()).hexdigest()
    if got != expected:
        raise ValueError(f"{path.name}: SHA-256 mismatch: {got}")

def main():
    check(HERE / "CrabServerTray.exe", TRAY_HASH)
    with tempfile.TemporaryDirectory() as d:
        work = Path(d)
        archive = work / "CrabServer.zip"
        local = os.environ.get("CRABSERVER_ARCHIVE")
        if local:
            shutil.copyfile(local, archive)
        else:
            req = urllib.request.Request(URL, headers={"User-Agent": "CrabServer-Windows-Setup"})
            with urllib.request.urlopen(req, timeout=60) as response, archive.open("wb") as target:
                shutil.copyfileobj(response, target)
        check(archive, ARCHIVE_HASH)
        payload = work / "payload"
        payload.mkdir()
        with zipfile.ZipFile(archive) as z:
            for info in z.infolist():
                name = info.filename
                output = (payload / name).resolve()
                if not output.is_relative_to(payload.resolve()):
                    raise ValueError("Unsafe ZIP path")
                if info.is_dir():
                    output.mkdir(parents=True, exist_ok=True)
                else:
                    output.parent.mkdir(parents=True, exist_ok=True)
                    with z.open(info) as src, output.open("wb") as dst:
                        shutil.copyfileobj(src, dst)
        for file in ("CrabServer.exe", "LICENSE", "THIRD_PARTY.txt"):
            if not (payload / file).is_file():
                raise ValueError("Incomplete upstream package: " + file)
        for name in ("installer.nsi", "CrabServerTray.exe"):
            shutil.copyfile(HERE / name, work / name)
        subprocess.run([os.environ.get("MAKENSIS", "makensis"), str(work / "installer.nsi")], cwd=work, check=True)
        shutil.copyfile(work / "CrabServer-Setup.exe", HERE / "CrabServer-Setup.exe")
    print("SHA-256:", hashlib.sha256((HERE / "CrabServer-Setup.exe").read_bytes()).hexdigest())

if __name__ == "__main__":
    main()
