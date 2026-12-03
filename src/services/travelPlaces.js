export function travelPlaces(text) {
  if (/도보|걸어서|자전거|대중교통|버스로|지하철로/.test(text)) return null;
  const clean = text.replace(/^(?:(?:오늘|내일|모레|오전|오후|저녁|아침|밤)\s*|\d{1,2}(?:시(?:\s*(?:반|\d{1,2}분))?|:\d{2})에?\s*)+/,'');
  const match = clean.match(/^(.+?)에서\s*(.+?)(?:까지|으로|로)\s*(?:차로\s*|자동차로\s*)?(?:이동|가야|갈래|가기|얼마나)/);
  return match && {origin:match[1].trim(),destination:match[2].trim()};
}
