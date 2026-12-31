# T1-6: PDF reader tested on 5 real PDFs

Tested 30-31 Dec 2026 with `extract_chapters` (services/ai_service/app/course_builder/extract.py).
Expected chapters were written before running (test-before-fix); T5-2 samples compared against T5-2_PDF_Reference.txt.

| # | PDF | Pages | Expected | Got (source) | Result |
|---|-----|-------|----------|--------------|--------|
| 1 | AI Mentor Phase 1 SRS v1.0.pdf (own) | 76 | Bookmarks if present, else 10-page parts | bookmarks, 14 sections (1-2 ... 71-76) | PASS |
| 2 | notes.pdf (own) | 5 | No headings, fallback part | page_chunks, Part 1 pages 1-5 | PASS |
| 3 | SQL_Basics_With_Bookmarks.pdf (T5-2) | 8 | 6 chapters, 1-2/3/4/5-6/7/8 | bookmarks, exact match | PASS |
| 4 | Python_Basics_Without_Bookmarks.pdf (T5-2) | 8 | 6 chapters, 1-2/3/4/5/6-7/8 | headings, exact match | PASS |
| 5 | Scanned_Page_Image_Only.pdf (T5-2) | 1 | Scanned message, no fake chapters | scanned_pdf with clear message | PASS |

- Score: 5/5 correct chapters (done criteria: at least 4/5).
- Speed: generated 300-page PDF processed in 0.08s (limit: under 30s).
- Tests: `python -m pytest tests/test_extract.py tests/test_topic_match.py -q` -> 19 passed.
- Sample PDFs are kept in the team Drive, not committed to the repo.
