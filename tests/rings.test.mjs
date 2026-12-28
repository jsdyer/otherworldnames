import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {diameter, makeRounds, ratioText, ringHash, ringSelection, widthText} from '../web/rings-model.mjs';

const file = new URL('../web/data/gazetteer.json.gz', import.meta.url);
const rows = JSON.parse(gunzipSync(readFileSync(file))).bodies.Mars.features;
const rounds = makeRounds(rows);
const [first] = rounds;
const [banff, gander, yellowknife] = first.entries;

test('opening compares three named craters by full Gazetteer diameter', () => {
  assert.deepEqual(first.entries.map(f => f.name), ['Banff','Gander','Yellowknife']);
  assert.equal(first.winner.id, 2089);
  assert.equal(first.smallest.id, 15032);
  assert.equal(widthText(gander),'36.08 km');
  assert.equal(widthText(yellowknife),'0.12 km');
  assert.equal(first.ratio,gander.km/yellowknife.km);
  assert.equal(ratioText(first),'301×');
});

test('only the selected small crater is enlarged, by the labelled factor', () => {
  assert.equal(diameter(first, gander), 100);
  assert.ok(diameter(first, yellowknife) < .34);
  assert.ok(Math.abs(diameter(first, yellowknife, true) / diameter(first, yellowknife) - 200) < 1e-9);
  assert.equal(diameter(first, banff, true), diameter(first, banff));
  for (const round of rounds) {
    assert.equal(Math.max(...round.entries.map(f => diameter(round, f, true))),100);
  }
});

test('ten trios include 29 Canadian town names and exactly one winner each', () => {
  assert.equal(rounds.length,10);
  assert.equal(new Set(rounds.flatMap(r => r.entries.map(f => f.id))).size,29);
  for (const r of rounds) {
    assert.equal(new Set(r.entries).size,3);
    assert.equal(r.entries.filter(f => f.km === r.winner.km).length,1);
    assert.ok(r.entries.every(f => f.group === 'Canada' && f.code === 'AA' && /^Town in /.test(f.origin)));
  }
});

test('saved answers and plays are distinct from feature links and older atlas anchors', () => {
  for (const round of rounds) {
    for (const answer of [true, false]) {
      assert.deepEqual(ringSelection(ringHash(round, answer), rounds), {round, answer});
    }
  }
  assert.deepEqual(ringSelection('', rounds), {round:first, answer:false});
  for (const hash of ['#feature=2089','#namesakes','#explore','#rings=unknown']) {
    assert.equal(ringSelection(hash, rounds),null);
  }
});

test('missing, nonpositive or tied records cannot create a challenge or stand in for a saved one', () => {
  assert.deepEqual(makeRounds([banff, gander]),[]);
  assert.deepEqual(makeRounds([banff, gander,{...yellowknife,km:0}]),[]);
  assert.deepEqual(makeRounds([banff, gander,{...yellowknife,km:gander.km}]),[]);
  assert.equal(ringSelection('#rings=canada&view=answer',rounds.slice(1)),null);
});
