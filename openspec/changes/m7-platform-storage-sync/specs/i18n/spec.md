# Spec Delta: i18n

## Purpose

Shows every screen in one of six languages, switched live, while keeping brand names, user text and number formats stable.

## ADDED Requirements

### Requirement: Six languages with English fallback
The app SHALL offer ml, en, hi, kn, ta, de in that order. A text with no translation SHALL show the English text, never a blank or a key name. `{vars}` values SHALL be inserted untranslated. An explicit language argument SHALL override the current language. (LNG-01, LNG-02, ADR-019, D-14; TC-M7-030, TC-M7-031; QA TC-M7-N10)

#### Scenario: German with a missing key (TC-M7-030 / TC-M7-N10)
- **WHEN** German is selected
- **THEN** "Dashboard" shows "Übersicht" and an untranslated text shows its English form

#### Scenario: Variables kept (TC-M7-031)
- **WHEN** a Malayalam text with `{name}` = "Akhil" is shown
- **THEN** "Akhil" appears unchanged

#### Scenario: Explicit language
- **WHEN** the current language is English and German is passed explicitly
- **THEN** "Dashboard" returns "Übersicht" and the current language stays English

### Requirement: Content never translated
The brand "PaisaFlow", email addresses, phone codes and user text SHALL never be translated; marked elements (`data-nt`) are skipped by the DOM pass. (FRD §9.6; TC-M7-032; QA TC-M7-P07)

#### Scenario: Malayalam preferences (TC-M7-032 / TC-M7-P07)
- **WHEN** the DOM is translated to Malayalam
- **THEN** "PaisaFlow", the email, "+91" and the note "Food" are unchanged

### Requirement: Dates and money
Month and weekday names SHALL come from `Intl` for the language's locale. Money SHALL use en-IN grouping in every language with the prefs currency and the "−" sign. Relative time SHALL read "just now" under 60 s, "{n} min ago" under 60 min, "{n} h ago" under 24 h, else the day label (e.g. "13 Dec"). (FRD §9.6, OP-M7-7, OP-M7-10; TC-M7-018, TC-M7-033)

#### Scenario: Month label (TC-M7-033)
- **WHEN** `2026-12` is labelled in German, and Tamil names are read
- **THEN** it reads "Dezember 2026", and Tamil month and weekday names match `Intl` `ta-IN`

#### Scenario: Relative time (TC-M7-018)
- **WHEN** 30 s, 59 min, 3 h and 2 days have passed
- **THEN** the texts are "just now", "59 min ago", "3 h ago" and the day label

#### Scenario: Negative money (OP-M7-10)
- **WHEN** −1234567 is formatted with currency INR
- **THEN** it reads "−₹12,34,567"

### Requirement: Live language switch
Switching language SHALL re-render without a reload and show the toast "Language changed"; an unknown code SHALL be ignored. The boot language SHALL be applied before any screen, including signed out. (LNG-01, AUTH-03; TC-M7-204; QA TC-M7-P08)

#### Scenario: Switch to Tamil (TC-M7-119 view / TC-M7-P08)
- **WHEN** prefs language becomes `ta`
- **THEN** `html lang` is `ta` and the nav shows "டாஷ்போர்டு" without a reload

#### Scenario: Unknown code
- **WHEN** language `xx` is requested
- **THEN** the language is unchanged
