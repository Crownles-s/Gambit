"""Build and verify the Windows release from the embedded application."""
from hashlib import sha256
from pathlib import Path
import json
import zipfile


def package(destination):
    dist = Path("dist")
    page = (dist / "Gambit.html").read_bytes()
    version = json.loads(Path("package.json").read_text())["version"]
    if f"Gambit · {version}<".encode() not in page or b"window.gambitFiles=" not in page:
        raise ValueError("Stale app payload or missing offline assets")
    builds = [dist / name for name in ("Gambit-Windows-x64.exe", "Gambit-Setup-x64.exe")]
    sums = []
    with zipfile.ZipFile(destination, "w", zipfile.ZIP_DEFLATED, compresslevel=3) as out:
        for file in builds:
            data = file.read_bytes()
            if not data.startswith(b"MZ") or page not in data:
                raise ValueError(f"Invalid executable or stale UI in {file.name}")
            offset = int.from_bytes(data[60:64], "little")
            if data[offset:offset+6] != b"PE\0\0\x64\x86":
                raise ValueError("Windows x64 executable expected")
            sums.append(sha256(data).hexdigest() + "  " + file.name + "\n")
            out.write(file, file.name)
        out.writestr("SHA256SUMS", "".join(sums))
        out.write("docs/DESKTOP.md", "START-HERE.txt")
        out.write("docs/PLAY.md", "PLAY.md")
        out.write("docs/CREDITS.md", "licenses/Gambit-Credits.txt")
        out.write(f"docs/RELEASE-{version}.md", "RELEASE.md")
        out.write("public/notices.txt", "NOTICES.txt")
        for folder in ("desktop/licenses", "public/licenses"):
            for file in sorted(Path(folder).glob("*.txt")):
                if file.name != "Gambit-Credits.txt":
                    out.write(file, "licenses/" + file.name)
    with zipfile.ZipFile(destination) as archive:
        if archive.testzip() or len(archive.namelist()) != len(set(archive.namelist())):
            raise ValueError("Release archive failed integrity checks")
        for line in archive.read("SHA256SUMS").decode().splitlines():
            digest, name = line.split("  ", 1)
            if sha256(archive.read(name)).hexdigest() != digest:
                raise ValueError(f"Packaged checksum mismatch for {name}")


if __name__ == "__main__":
    package("dist/Gambit_Desktop.zip")
