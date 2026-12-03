"""Compile trusted synthetic or authorized local LaTeX; verify two pages and text."""
import argparse
import pathlib
import re
import shutil
import subprocess
import tempfile

def run(args, cwd):
    return subprocess.run(args, cwd=cwd, text=True, stdout=subprocess.PIPE,
                          stderr=subprocess.STDOUT, timeout=90, check=True).stdout

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("source", type=pathlib.Path)
    p.add_argument("--expected-text", action="append", required=True)
    a = p.parse_args()
    source = a.source.read_text(encoding="utf-8")
    if re.search(r"@@[A-Z_]+@@|\b(?:TODO|TBD|PLACEHOLDER)\b", source):
        raise SystemExit("FAIL: unresolved placeholder")
    missing = [t for t in ("pdflatex", "pdfinfo", "pdftotext") if not shutil.which(t)]
    if missing:
        raise SystemExit("NOT RUN: missing " + ", ".join(missing))
    with tempfile.TemporaryDirectory(prefix="resume-check-") as d:
        root = pathlib.Path(d)
        (root / "resume.tex").write_text(source, encoding="utf-8")
        for _ in range(2):
            run(["pdflatex", "-no-shell-escape", "-interaction=nonstopmode",
                 "-halt-on-error", "resume.tex"], root)
        info = run(["pdfinfo", "resume.pdf"], root)
        if not re.search(r"(?m)^Pages:\s+2\s*$", info):
            raise SystemExit("FAIL: expected exactly two pages")
        extracted = run(["pdftotext", "-layout", "resume.pdf", "-"], root)
        normalized = " ".join(extracted.split())
        if not normalized or any(" ".join(t.split()) not in normalized for t in a.expected_text):
            raise SystemExit("FAIL: missing expected extractable text")
        if re.search(r"@@[A-Z_]+@@|\b(?:TODO|TBD|PLACEHOLDER)\b", extracted):
            raise SystemExit("FAIL: placeholder in extracted text")
        print("PASS: compiled, exactly two pages, expected text extracted. Visual and ATS review not performed.")

if __name__ == "__main__":
    main()
