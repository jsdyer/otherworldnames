import {diameter, makeRounds, ratioText, ringHash, ringSelection, widthText} from './rings-model.mjs';

const part = id => document.getElementById('ring-' + id);
const data = JSON.parse(part('data').textContent);
const rounds = makeRounds(data.rows);
const question = part('title').textContent;
let round, answer, magnified;

function tag(type, text) {
  const node = document.createElement(type);
  if (text) node.textContent = text;
  return node;
}

function resizeRings() {
  part('scale').textContent = magnified ? 'Zoom on ' + round.smallest.name : 'Crater widths to scale';
  const zoom = part('zoom');
  zoom.hidden = !round.zoom;
  zoom.setAttribute('aria-pressed', String(magnified));
  if (round.zoom) {
    zoom.textContent = magnified ? 'Show true scale' : `Zoom ${round.smallest.name} ${round.zoom}×`;
  }
  const items = part('circles').children;
  round.entries.forEach((f, i) => {
    const percent = diameter(round, f, magnified);
    const item = items[i];
    const enlarged = magnified && f === round.smallest;
    item.querySelector('.ring-disc').style.width = percent + '%';
    item.classList.toggle('ring-faint', percent < 4);
    item.querySelector('.ring-badge').textContent = enlarged ? round.zoom + '× zoom' : '';
  });
}

function showRings() {
  const chart = part('circles');
  chart.replaceChildren();
  for (const f of round.entries) {
    const row = tag('a');
    row.href = '#feature=' + f.id;
    row.classList.toggle('ring-winner', f === round.winner);
    const track = tag('span');
    track.className = 'ring-track';
    track.setAttribute('aria-hidden','true');
    const disc = tag('span');
    disc.className = 'ring-disc';
    track.append(disc);
    const badge = tag('span');
    badge.className = 'ring-badge';
    row.append(track, badge, tag('b',f.name), tag('span',widthText(f)));
    chart.append(row);
  }
  resizeRings();
}

function render(guess) {
  magnified = false;
  const n = rounds.indexOf(round);
  part('count').textContent = `${n+1} / ${rounds.length}`;
  part('landscape').hidden = part('picks').hidden = part('hint').hidden = answer;
  part('chart').hidden = part('controls').hidden = !answer;
  part('fallback').hidden = true;
  part('copy').textContent = answer ? 'Copy result' : 'Copy challenge';
  const winner = round.winner;
  part('title').textContent = answer ? winner.name + ' is widest' : question;
  if (answer) {
    const feedback = !guess ? '' : guess === winner ? 'Correct! ' : 'You picked ' + guess.name + '. ';
    part('result').textContent = feedback + `${winner.name} is ${widthText(winner)} across, about ${ratioText(round)} as wide as ${round.smallest.name}.`;
    part('open').href = '#feature=' + winner.id;
    part('open').textContent = 'Locate ' + winner.name + ' on Mars →';
    part('next').hidden = rounds.length < 2;
    part('next').textContent = n === rounds.length - 1 ? 'First trio →' : 'Next trio →';
    showRings();
  } else {
    part('result').textContent = '';
    part('picks').replaceChildren(...round.entries.map(f => {
      const button = tag('button',f.name);
      button.addEventListener('click', () => play(round, f));
      return button;
    }));
  }
}

function topOfGame() {
  window.scrollTo(0, 0);
  part('title').focus({preventScroll:true});
}

function play(next, guess) {
  round = next;
  answer = Boolean(guess);
  history.replaceState(null, '', ringHash(round, answer));
  render(guess);
  topOfGame();
}

function openLink() {
  const state = ringSelection(location.hash, rounds);
  part('panel').hidden = !state;
  part('entry').href = state ? '#explore' : '#rings=canada&view=play';
  part('entry').textContent = state ? 'Open atlas ↓' : 'Play crater quiz';
  if (state) {
    ({round, answer} = state);
    render();
  }
  return state;
}

part('date').textContent = data.date;
part('next').addEventListener('click', () => play(rounds[(rounds.indexOf(round)+1)%rounds.length]));
part('reset').addEventListener('click', () => play(round));
part('zoom').addEventListener('click', () => {
  magnified = !magnified;
  resizeRings();
});
part('copy').addEventListener('click', async () => {
  const url = new URL(ringHash(round, answer), location.href).href;
  try {
    await navigator.clipboard.writeText(url);
    part('copy').textContent = 'Link copied';
  } catch {
    part('fallback').hidden = false;
    const field = part('fallback').querySelector('input');
    field.value = url;
    field.select();
  }
});
window.addEventListener('hashchange', () => {
  if (openLink()) topOfGame();
  else if (!location.hash.includes('=')) document.getElementById(location.hash.slice(1))?.scrollIntoView();
});
openLink();
