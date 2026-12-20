// Run with node --test mac/bridge.test.cjs. Native file panels are simulated.
const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')
const js = fs.readFileSync(__dirname+'/bridge.js','utf8')
function scenario(responses, confirm, failWrite=false) {
  const calls=[]
  class Anchor {
    href='blob:test'
    download='曲-现场.wav'
  }
  class Reader {
    async readAsDataURL(blob) {
      this.result='data:, '+Buffer.from(await blob.arrayBuffer()).toString('base64')
      this.onload()
    }
  }
  const postMessage = async ({op}) => {
    calls.push(op)
    if(op==='begin')return responses.shift()
    if(op==='write'&&failWrite){failWrite=false;throw Error('disk full')}
    return true
  }
  const context = {
    HTMLAnchorElement:Anchor,FileReader:Reader,confirm,
    document:{querySelector:()=>null},
    window:{webkit:{messageHandlers:{press:{postMessage}}}},
    fetch:async()=>({blob:async()=>new Blob([new Uint8Array(400000)])})
  }
  vm.runInNewContext(js,context)
  return {calls,anchor:new Anchor(),guard:context.window.TideDesktop.needsConfirmation}
}
test('cancel a reusable export without writing',async()=>{
  const {anchor,calls}=scenario([false],()=>{throw Error('unexpected prompt')})
  anchor.download='曲.json'
  assert.equal(await anchor.click(),false)
  assert.deepEqual(calls,['begin','cancel'])
})
test('retry a cancelled recording without losing its data',async()=>{
  const {anchor,calls,guard}=scenario([false,true],()=>true)
  const saving=anchor.click()
  assert.equal(guard(),true)
  assert.equal(await saving,true)
  assert.equal(guard(),false)
  assert.deepEqual(calls,['begin','begin','write','write','finish'])
})
test('discard a recording after explicit confirmation',async()=>{
  let asked=false
  const {anchor,calls}=scenario([false],()=>{asked=true;return false})
  assert.equal(await anchor.click(),false)
  assert.equal(asked,true)
  assert.deepEqual(calls,['begin','cancel'])
})
test('abort partial write and restart all chunks at a new destination',async()=>{
  const {anchor,calls}=scenario([true,true],()=>true,true)
  assert.equal(await anchor.click(),true)
  assert.deepEqual(calls,['begin','write','abort','begin','write','write','finish'])
})
