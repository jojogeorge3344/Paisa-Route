// M6 dictionary rows (C5, D-01): every M6 key has a row; keys taken from the mockup keep all 6 languages.
import { describe, it, expect } from 'vitest';
import { ROWS } from './dict.ts';

const rowFor = (k: string) => ROWS.find((r) => r[0] === k);

// Mockup rows: English + ml, hi, kn, ta, de.
const M6_MOCKUP = ['Language preference', 'The whole app switches to the language you pick.', 'Language changed', 'Active',
  "PDF reports use English (German when German is picked), because PDF fonts can't show Indian scripts. Excel files follow the language you pick.",
  // S8
  'Fixed monthly expenses', 'Rent, loan EMIs, subscriptions — added to the tracker on their day every month, and taken out first in the Budget Planner.',
  'Paused', 'no end', 'Total every month', 'No fixed expenses yet.', 'Add fixed expense', 'Edit fixed expense', 'e.g. Car loan EMI', 'Amount / month',
  'Day of month', 'Starts', 'Ends (optional)', 'Active (untick to pause)',
  'Past months from the start date are filled in automatically. Deleting one auto entry in the tracker skips just that month.',
  'Fixed expense added', 'Fixed expense saved — future months use the new amount', 'Fixed expense deleted',
  'Fill in name, amount and start month', 'End month is before the start month',
  // S9
  'Categories', 'Split % = default share of flexible money (salary minus fixed costs).', 'Split total', 'All types', 'Group', 'Split %', 'Actions',
  'Add category', 'Edit category', 'e.g. Gym membership', 'Colour', 'Save category', 'Need', 'Want', 'None', 'Delete category',
  'Category added', 'Category saved', 'Category deleted', 'That category already exists',
  // S10
  'Types', 'Every category and entry has a type. These appear in the Type dropdowns. "Works as" tells the app how to count the money.', 'types',
  'Works as', 'Entries', 'Add type', 'Edit type', 'Type name', 'e.g. Refund, Gift received, Investment', 'Save type', 'Delete type',
  "A type that still has categories can't be deleted. Move those categories to another type first.", 'Expense — money out', 'Income — money in',
  'To receive — money you lent', 'To pay — money you borrowed', 'Saving — money set aside', 'That type already exists', 'Type saved',
  'Type added — pick it when you add a category', 'Type deleted', 'Keep at least one type',
  // S11
  'Preferences', 'Edit details', 'Theme', 'Light', 'Dark', 'Currency symbol', 'Your account data', 'Load sample data', 'Sample data loaded into your account',
  'Delete my data', 'Your data was deleted', 'Confirm'];
// New keys, English only until translated (Translation backlog, Decisions.md).
const M6_NEW: string[] = [
  'Delete fixed expense', 'Saved · added to the tracker: {n}', 'Delete “{name}”? Entries already added stay in your history; no new ones will be added.',
  'Delete category “{name}”?', 'Entries using it will show as “Uncategorised”.',
  'Delete type “{name}”?', '“{name}” · categories: {n} · change their type first', 'Compact sidebar',
  'Backup', 'Google Drive', 'Last backup', 'Not backed up yet', 'Back up now', 'Download a copy (JSON)', 'Restore from file', 'Backup file saved.',
  'Backup file saved. Older years not on this device are missing.', 'This file is not a PaisaFlow backup',
  'This backup belongs to a different Google account', 'Add back anything missing from this backup of {date}? Newer changes are kept.',
  '{k} damaged records will be skipped.', 'Backup restored: {n} entries',
  'Delete all your PaisaFlow data from this phone and from your Google Drive? This cannot be undone. Sign out on your other devices first.',
  'Could not delete your Google Drive copy. Check your connection and try again.', 'Try again', 'Type {word} to confirm', "Couldn't save. Try again."];

describe('M6 dictionary', () => {
  it.each(M6_MOCKUP)('TC-M6-117 mockup key keeps 6 languages: %s', (k) => {
    expect(rowFor(k)).toHaveLength(6);
    expect(rowFor(k)!.every((s) => s.trim() !== '')).toBe(true);
  });
  it.each(M6_NEW.length ? M6_NEW : ['Uncategorised'])('TC-M6-117 key has a row: %s', (k) => expect(rowFor(k)?.[0]).toBe(k));
});
