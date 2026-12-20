// Native commands must never dismiss a modal. Editors have their own undo
// stacks and may hold an unapplied copy, independent of the workshop draft.
(() => {
  const click = HTMLAnchorElement.prototype.click
  const send = data => window.webkit.messageHandlers.press.postMessage(data)
  const modal = () => Array.from(document.querySelectorAll('dialog[open]')).at(-1)
  let queue = Promise.resolve(), pending = 0
  window.TideDesktop = {
    command(name) {
      const dialog = modal()
      if (name === 'undo' || name === 'redo') {
        const active = document.activeElement
        if (active?.matches('textarea,input[type=text],input:not([type]),[contenteditable=true]'))
          return document.execCommand(name)
        if (dialog) {
          const button = dialog.querySelector('[data-ky="'+name+'"],[data-ar="'+name+'"]')
          if (!button || button.disabled) return false
          button.click()
          return true
        }
      }
      if (dialog) return false
      if (name === 'import') return true
      const target = document.querySelector('[data-act="'+name+'"]')
      if (!target || target.disabled) return false
      target.click()
      return true
    },
    needsConfirmation() {
      return pending > 0 || !!document.querySelector(
        '#record[aria-pressed=true],#keys-editor[open],.routeDialog[open],.humDialog[open],#arranger[open],dialog[open] #verse,dialog[open] #progress'
      )
    }
  }

  // Capture detached download anchors immediately, then serialize native
  // sheets. Retain the Blob until the user saves it or explicitly discards it.
  async function write(blob, name) {
    for (;;) {
      try {
        if (!await send({op:'begin', name, size:blob.size})) {
          if (/-现场\.wav$/i.test(name) && confirm('现场录音还没有保存。点「确定」重新选择位置，点「取消」放弃这次录音。')) continue
          await send({op:'cancel'})
          return false
        }
        for (let i=0; i<blob.size; i+=393216) {
          const data = await new Promise((resolve,reject) => {
            const reader = new FileReader()
            reader.onerror = () => reject(reader.error)
            reader.onload = () => resolve(reader.result.split(',')[1])
            reader.readAsDataURL(blob.slice(i,i+393216))
          })
          await send({op:'write',data})
        }
        await send({op:'finish'})
        return true
      } catch (e) {
        await send({op:'abort'})
        if (!confirm('保存失败。'+e.message+'\n点「确定」重新选择位置，点「取消」放弃本次导出。')) return false
      }
    }
  }
  HTMLAnchorElement.prototype.click = function () {
    if (!this.download || !this.href.startsWith('blob:')) return click.call(this)
    const name = this.download
    pending++
    // Settle a failed fetch immediately, even if an earlier sheet is still open.
    const source = fetch(this.href).then(r => r.blob()).then(blob => ({blob}), error => ({error}))
    queue = queue.then(async () => {
      const {blob,error} = await source
      if (error) throw error
      return write(blob,name)
    }).catch(e => {
      alert('无法导出。'+e.message)
      return false
    }).finally(() => { pending-- })
    return queue
  }
})()
