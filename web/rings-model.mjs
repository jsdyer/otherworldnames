// The keys stay stable in shared links. All names, diameters and comparisons
// come from the same Gazetteer edition as the full atlas.
const groups = [
  ['canada',      595, 2089, 15032], // Banff, Gander, Yellowknife
  ['east',       1006, 4115,  5998],
  ['west',       2550,14200,  2908],
  ['quebec',     1251, 1141, 14285],
  ['ontario',    1540, 3469,  4305],
  ['alberta',    1186, 6557,  4428],
  ['plains',     5654, 6124,  4900],
  ['inlet',      3042, 4365,  1578],
  ['namesakes',  3200,16276, 14332],
  ['finale',     2703,14501,  2089],
];

export function makeRounds(rows) {
  const lookup = new Map(rows.map(row => [row.id, row]));
  const rounds = [];
  for (const [key, ...ids] of groups) {
    const entries = ids.map(id => lookup.get(id));
    if (!entries.every(f => f?.name && Number.isFinite(f.km) && f.km > 0)) continue;
    const ranked = [...entries].sort((a,b) => b.km - a.km);
    const [winner, runner, smallest] = ranked;
    if (winner.km === runner.km) continue;
    const ratio = winner.km / smallest.km;
    const zoom = [200, 100, 50, 20, 10, 5, 2].find(m => m < ratio);
    rounds.push({key, entries, winner, smallest, ratio, zoom});
  }
  return rounds;
}

export function ringSelection(hash, rounds) {
  const params = new URLSearchParams(hash.slice(1));
  const key = params.get('rings');
  if (!key && hash) return null;
  const round = rounds.find(r => r.key === (key || 'canada'));
  return round ? {round, answer:params.get('view') === 'answer'} : null;
}

export function ringHash(round, answer) {
  return `#rings=${round.key}&view=${answer ? 'answer' : 'play'}`;
}

// Scale the diameter, keeping the smallest crater subpixel if necessary.
export function diameter(round, entry, magnified) {
  const scale = magnified && entry === round.smallest ? round.zoom || 1 : 1;
  return 100 * (entry.km / round.winner.km) * scale;
}

export const widthText = row => row.km.toLocaleString('en-CA', {maximumFractionDigits:2}) + ' km';
export const ratioText = round => round.ratio.toLocaleString('en-CA', {maximumFractionDigits:round.ratio > 100 ? 0 : 2}) + '×';
