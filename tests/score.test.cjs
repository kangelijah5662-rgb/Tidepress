const test = require('node:test')
const assert = require('node:assert/strict')
require('../score.js')
const {make,events,pitch,scales} = globalThis.Score
test('repeatable, Unicode-normalized composition with literal title preserved',()=>{
  const a=make('  e\u0301   潮  '), b=make('é 潮')
  assert.equal(a.title,'  e\u0301   潮  ')
  assert.deepEqual(events(a),events(b))
  assert.deepEqual(events(a),events(JSON.parse(JSON.stringify(a))))
  assert.notDeepEqual(events(a),events(make('退潮')))
})
test('three modes and varied texts stay within the loop, scale and MIDI bounds',()=>{
  assert.equal(scales.length,3)
  const allowed=[[2,4,6,9,11],[9,0,2,4,7],[5,7,10,0,2]]
  for(const m of [0,1,2])for(const text of ['小岞，潮生','','。','🌊',...Array.from({length:100},(_,i)=>'潮'+i)]) {
    const s=make(text,m), notes=events(s)
    assert.ok(s.bpm>=66&&s.bpm<=98)
    assert.ok(s.seed===(s.seed>>>0))
    assert.equal(new Set(notes.map(n=>n.track)).size,4)
    for(const t of s.tracks) {
      assert.equal(t.values.length,32)
      assert.ok(t.values.every(v=>v>=0&&v<=1))
    }
    let prev=-1
    for(const e of notes) {
      assert.ok(e.beat>=prev&&e.beat>=0&&e.beat+e.duration<=32.00001)
      assert.ok(e.duration>0&&e.velocity>0&&e.velocity<=1)
      assert.ok(Number.isInteger(e.midi)&&e.midi>=0&&e.midi<128)
      assert.ok((e.track===3?[36,37,42,45,49]:allowed[m]).includes(e.track===3?e.midi:e.midi%12))
      prev=e.beat
    }
  }
})
test('mute and mix leave notation intact',()=>{
  const s=make('小岞，潮生'), before=events(s)
  for(const t of s.tracks){ t.volume=0; t.mute=true }
  s.bpm=100; s.space=0
  assert.deepEqual(events(s),before)
})
test('erasing gives rests, even inside sustained phrases. Every isolated mark speaks',()=>{
  const s=make('海上生明月')
  for(const t of s.tracks)t.values.fill(0)
  assert.deepEqual(events(s),[])
  for(let t=0;t<4;t++)for(let i=0;i<32;i++) {
    s.tracks[t].values[i]=.13
    const notes=events(s)
    assert.ok(notes.some(e=>e.midi===pitch(s,t,i)))
    assert.ok(notes.every(e=>e.track===t&&e.beat>=i&&e.beat+e.duration<=i+1.00001))
    s.tracks[t].values[i]=0
  }
})
test('height increases melodic pitch or drum density monotonically',()=>{
  const s=make('岛')
  for(let t=0;t<4;t++) {
    let prev=-1
    for(let k=1;k<=100;k++){
      s.tracks[t].values.fill(k/100)
      const x=t===3?events(s).filter(e=>e.track===3).length:pitch(s,t,0)
      assert.ok(x>=prev); prev=x
    }
  }
})
