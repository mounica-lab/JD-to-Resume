"""Synthetic tests of configurable editorial punctuation; not writing-quality scores."""
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest
from validate_document import check_editorial_punctuation


class EditorialPunctuationTests(unittest.TestCase):
    def test_unicode_source(self):
        with self.assertRaisesRegex(ValueError, "LaTeX source"):
            check_editorial_punctuation("Alpha\u2014beta", source=True, forbid_em_dash=True)

    def test_latex_triple_hyphen(self):
        with self.assertRaises(ValueError):
            check_editorial_punctuation("Alpha---beta", source=True, forbid_em_dash=True)

    def test_latex_textemdash(self):
        with self.assertRaises(ValueError):
            check_editorial_punctuation(r"Alpha\textemdash{}beta", source=True, forbid_em_dash=True)

    def test_latex_emdash(self):
        with self.assertRaises(ValueError):
            check_editorial_punctuation(r"Alpha\emdash{}beta", source=True, forbid_em_dash=True)

    def test_rendered_em_dash(self):
        with self.assertRaisesRegex(ValueError, "extracted PDF text"):
            check_editorial_punctuation("Alpha\u2014beta", source=False, forbid_em_dash=True)

    def test_en_dash_and_compounds(self):
        check_editorial_punctuation("2024--2025, cross-team", source=True, forbid_em_dash=True)
        check_editorial_punctuation("2024\u20132025, cross-team", source=False, forbid_em_dash=True)

    def test_default_is_not_personal_preference(self):
        check_editorial_punctuation("Alpha---beta", source=True)
        check_editorial_punctuation("Alpha\u2014beta", source=False)

    @unittest.skipUnless(all(shutil.which(t) for t in ("pdflatex", "pdfinfo", "pdftotext")), "document tools unavailable")
    def test_pdf_detects_indirect_macro_and_default_allows_it(self):
        # The source has no literal em-dash command, but the compiled text does.
        latex = r"""\documentclass[letterpaper]{article}
\usepackage[T1]{fontenc}
\usepackage{lmodern}
\input{glyphtounicode}
\pdfgentounicode=1
\begin{document}
Synthetic Candidate\csname textemdash\endcsname{}Example
\newpage
Second page
\end{document}
"""
        check_editorial_punctuation(latex, source=True, forbid_em_dash=True)
        script = pathlib.Path(__file__).with_name("validate_document.py")
        with tempfile.TemporaryDirectory() as d:
            path = pathlib.Path(d) / "synthetic.tex"
            path.write_text(latex, encoding="utf-8")
            cmd = [sys.executable, str(script), str(path), "--expected-text", "Synthetic Candidate"]
            flagged = subprocess.run(cmd + ["--forbid-em-dash"], capture_output=True, text=True, timeout=90)
            self.assertNotEqual(flagged.returncode, 0)
            self.assertIn("prohibited em dash in extracted PDF text", flagged.stderr)
            default = subprocess.run(cmd, capture_output=True, text=True, timeout=90)
            self.assertEqual(default.returncode, 0, default.stdout + default.stderr)


if __name__ == "__main__":
    unittest.main(verbosity=2)
