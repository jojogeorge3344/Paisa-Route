# M5 Reports — Test Cases

Version 1.0 · 14 December 2026 · Baseline: Google Drive design (ADR-001). Spec Ref points to [Test-Spec](../../Test-Spec/M5-Test-Spec.md), FRD and BRD IDs.

Positive: 11 · Negative: 11 · Total: 22

| TC ID | Feature / Screen | Scenario | Type | Preconditions | Steps | Test Data | Expected Result | Priority | Spec Ref | Actual Result | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| TC-M5-P01 | Monthly | Monthly report preview | Positive | Data in Dec 2026 | 1. Reports › Monthly › Dec 2026 | - | Header, 6 KPI tiles, charts, highlights, Category breakdown with Budget / Used | High | REP-03, TC-M5-104 |  |  |
| TC-M5-P02 | Monthly | Leap-year February period | Positive | - | 1. Monthly › Feb 2028 | - | Period 1 Feb – 29 Feb 2028 | Low | TC-M5-001 |  |  |
| TC-M5-P03 | Week-wise | Week runs Monday to Sunday | Positive | - | 1. Week-wise › pick Sun 13 Dec 2026 | - | Period 7 Dec (Mon) – 13 Dec 2026 (Sun) | Medium | TC-M5-002 |  |  |
| TC-M5-P04 | Custom days | Range inclusive both ends | Positive | Entries 30 Nov, 1 Dec, 10 Dec, 11 Dec | 1. Custom 1 Dec – 10 Dec | - | Only 1 Dec and 10 Dec entries | Medium | TC-M5-003 |  |  |
| TC-M5-N01 | Custom days | From after To | Negative | - | 1. Custom From 10 Dec, To 1 Dec | - | Swapped to 1 Dec – 10 Dec; no error | Medium | TC-M5-003 |  |  |
| TC-M5-N02 | Multi-month | Reversed months swapped | Negative | - | 1. Multi-month From Dec 2026, To Oct 2026 | - | Report covers Oct – Dec 2026 | Medium | TC-M5-004 |  |  |
| TC-M5-P05 | Multi-month | Ranking and top category | Positive | Spent Oct 30,000, Nov 42,000, Dec 35,000 | 1. Multi-month Oct – Dec | - | Rank Nov #1, Dec #2, Oct #3; statement table with Total row | High | TC-M5-012 |  |  |
| TC-M5-N03 | Yearly | Year out of range clamped | Negative | - | 1. Yearly › enter 1999, then 2101 | 1999; 2101 | Clamped to 2000 and 2100 | Low | TC-M5-005 |  |  |
| TC-M5-P06 | Loans & dues | All-time loans report | Positive | Receivable 5,000 open, 3,000 settled; payable 4,000 open, 1,000 settled | 1. Loans & dues | - | To receive ₹5,000; To pay ₹4,000; Net ₹1,000; lent ₹8,000; borrowed ₹5,000; period "All time" | High | TC-M5-015 |  |  |
| TC-M5-N04 | Loans & dues | No loans | Negative | No loan entries | 1. Loans & dues | - | KPI tiles ₹0 and "No loans yet." | Low | TC-M5-109 |  |  |
| TC-M5-P07 | Filters | Category filter keeps income for context | Positive | Food 800, Shopping 500, Salary 50,000 | 1. Monthly with category Food | - | Spent ₹800; income ₹50,000 | Medium | TC-M5-010 |  |  |
| TC-M5-N05 | Filters | Category hidden where not allowed | Negative | - | 1. Choose Multi-month, then Loans & dues | - | Category select hidden for both; no user/everyone control | Medium | TC-M5-103 |  |  |
| TC-M5-N06 | Empty | Period with no entries | Negative | No entries or loans in month | 1. Monthly for that month<br>2. Download PDF | - | "No entries in this period."; no charts; PDF still has header and page numbers | Medium | TC-M5-109 |  |  |
| TC-M5-P08 | Export PDF | Download PDF | Positive | Monthly Dec 2026 with data | 1. Tap PDF<br>2. Save | - | File "PaisaFlow Monthly report Dec 2026.pdf"; A4; page numbers; note "PDF saved." | High | REP-04, TC-M5-019, TC-M5-105 |  |  |
| TC-M5-P09 | Export PDF | Charts complete in PDF | Positive | Charts animating | 1. Change report, tap PDF immediately | - | All chart images complete, not half-drawn | Medium | TC-M5-202 |  |  |
| TC-M5-P10 | Export PDF | Indic language PDF | Positive | Language Malayalam | 1. Download PDF | - | Screen in Malayalam; PDF text in English with no broken glyphs (German if German selected) | Medium | REP-07, TC-M5-024 |  |  |
| TC-M5-P11 | Export Excel | Download Excel | Positive | Multi-month report | 1. Tap Excel<br>2. Save<br>3. Open in Excel | - | Sheets Summary, Statement, Categories, Entries, Loans; header bold and frozen; ₹ and % formats; correct dates; note "Excel file saved." | High | REP-05, TC-M5-027, TC-M5-203 |  |  |
| TC-M5-N07 | Export | User cancels save dialog | Negative | - | 1. Tap Excel<br>2. Cancel the save picker | - | Note "Download cancelled." | Medium | TC-M5-106 |  |  |
| TC-M5-N08 | Export | Save not allowed | Negative | Browser blocks saving | 1. Tap PDF | - | "Could not save the file here (NotAllowedError)."; buttons enabled again | Medium | TC-M5-107 |  |  |
| TC-M5-N09 | Export | Library failed to load | Negative | PDF / Excel library blocked | 1. Tap PDF, then Excel | - | "PDF library did not load. Check your connection and reload." / "Excel library did not load. Check your connection and reload." | Low | TC-M5-107 |  |  |
| TC-M5-N10 | File name | Special characters removed | Negative | Category report for "Food & drinks" | 1. Download | "Food & drinks" | File name "PaisaFlow Category report Food drinks …" (no &, ·, double spaces); ≤ 90 characters | Low | TC-M5-020, TC-M5-021 |  |  |
| TC-M5-N11 | Older data | Older year offline | Negative | Offline; only 2026 on device | 1. Multi-month Nov 2025 – Jan 2026 | - | Preview of local data with a note about older entries; no crash | Medium | TC-M5-102 |  |  |
