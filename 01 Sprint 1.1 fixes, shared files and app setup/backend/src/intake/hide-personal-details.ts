// FEATURE: Blind screening (story HR-06).
// Removes names and personal details from the CV before the AI reads it.

const MASK = '█████';

/** Words that show a "name" is really a job title or a document heading. */
const NOT_A_NAME =
  /\b(developer|engineer|manager|analyst|designer|consultant|architect|intern|student|officer|assistant|specialist|administrator|scientist|software|senior|junior|lead|full|stack|front|back|web|data|curriculum|vitae|resume|cv|profile|final|updated|copy|new)\b/i;

const PERSONAL_FIELD =
  /\b(date of birth|d\.?o\.?b\.?|gender|sex|age|nationality|marital status|civil status|religion|ethnicity|race|place of birth|nic( no\.?)?|passport( no\.?)?|national id|address|photo)\s*[:\-–]/i;

const PERSONAL_ONLY = /^(male|female|non[- ]binary|single|married|unmarried|sri lankan|british)$/i;

const STREET =
  /^(no\.?\s*)?\d{1,4}[a-z]?([/-]\d+[a-z]?)?,?\s+([a-z'’.]+\s+){0,4}(road|rd|street|st|lane|avenue|ave|drive|place|mawatha|close|court|way|gardens|crescent|terrace)\b/i;

const UK_POSTCODE = /\b[A-Z]{1,2}\d[A-Z\d]?\s+\d[A-Z]{2}\b/;

const INSTITUTION =
  /([A-Z][\w&.'’-]*(?:\s+(?:of|and|&|[A-Z][\w&.'’-]*))*\s+(?:University|College|Institute|School|Academy|Campus|Polytechnic))|((?:University|College|Institute|School) of [A-Z][\w]+(?:\s[A-Z][\w]+)*)/g;

const SCHOOL_WORD = /\b(university|college|institute|school|academy|campus|polytechnic)\b/i;

const DEGREE =
  /\b(ph\.?d|doctorate|m\.?sc|m\.?eng|mba|master'?s?|b\.?sc|b\.?eng|ba|bs|ma|ms|bachelor'?s?|b\.?tech|llb|hons|honou?rs|degree|diploma|hnd|certificate|a\/l|o\/l|a-levels?|gcses?|computer|computing|software|engineering|science|information|technology|business|mathematics|statistics|design|management|first class|second class|distinction|merit|gpa|modules?|thesis|dissertation|coursework)\b/i;

const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
const YEAR = `(?:${MONTH}\\s+)?(?:19|20)\\d{2}`;
const YEARS = new RegExp(`\\b${YEAR}(?:\\s*(?:-|–|—|to)\\s*(?:${YEAR}|present|now|current))?\\b`, 'gi');

// One line of a CV with personal details hidden
export interface BlindLine {
  text: string;
  section: string;
}

// Make text safe to use inside a search pattern
function escapeRx(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The full name and each of its parts. */
function nameParts(names: (string | null | undefined)[]): string[] {
  const parts = new Set<string>();

  for (const name of names) {
    const clean = (name ?? '').replace(/\s+/g, ' ').trim();

    if (!clean || NOT_A_NAME.test(clean)) continue;

    parts.add(clean);
    for (const part of clean.split(' ')) if (part.length > 2) parts.add(part);
  }

  // Longest first, so the full name goes before its parts.
  return [...parts].sort((a, b) => b.length - a.length);
}

/** Keeps the degree and subject of an education line, not where or when. */
function educationLine(text: string): string {
  return text
    .replace(INSTITUTION, '|')
    .replace(YEARS, ' ')
    .split(/\s*[,|()•·;–—]\s*|\s+-\s+|\s+(?:at|from|@)\s+/i)
    .map(part => part.replace(/\s+/g, ' ').trim())
    .filter(part => DEGREE.test(part) && !SCHOOL_WORD.test(part))
    .join(', ');
}

// Hide names and personal details before screening
export function blindCvText(
  lines: BlindLine[],
  names: (string | null | undefined)[],
  institutions: (string | null | undefined)[] = [],
): string {
  const hidden = [...nameParts(names), ...institutions.filter((i): i is string => Boolean(i && i.trim().length > 2))];
  const out: string[] = [];

  for (const line of lines) {
    let text = line.text.trim();

    // The top of a CV holds name and contact details, so keep only full sentences there
    if (line.section === 'header' && text.split(/\s+/).length < 8) continue;
    if (PERSONAL_FIELD.test(text) || PERSONAL_ONLY.test(text) || STREET.test(text) || UK_POSTCODE.test(text)) continue;
    if (line.section === 'education') text = educationLine(text);

    text = text
      // Stop years like "2019 - 2022" being removed as a phone number
      .replace(/\b((?:19|20)\d{2})\s*[-–—]\s*((?:19|20)\d{2})\b/g, '$1 to $2')
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, MASK)
      .replace(/(?:https?:\/\/|www\.)\S+|linkedin\.com\/\S+|github\.com\/\S+/gi, MASK)
      .replace(/\+?\d[\d\s().-]{7,}\d/g, MASK)
      .replace(INSTITUTION, MASK)
      .replace(/\b(graduat\w*|class of)\b[^,.;|]*?\b(?:19|20)\d{2}\b/gi, `$1 ${MASK}`)
      .replace(/\b(born\s+(?:in|on)?\s*)[^,.;|]+/gi, MASK)
      .replace(/\b(?:aged\s+\d{2}|\d{2}[- ]years?[- ]old)\b/gi, MASK)
      .replace(/\(?\b(?:she\/her|he\/him|they\/them)\b\)?/gi, '')
      .replace(/\b(?:male|female|married|unmarried)\b/gi, MASK);

    for (const value of hidden) {
      text = text.replace(new RegExp(`(?<![\\w])${escapeRx(value)}(?![\\w])`, 'gi'), MASK);
    }

    if (text.replace(/[█\s,.|-]/g, '')) out.push(text);
  }

  return out.join('\n');
}
