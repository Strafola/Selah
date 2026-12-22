// Windows sends 24 kHz mono PCM. A browser can only use an installed, offline voice.
;(() => {
  'use strict'
  let cancelActive, requestId = Math.floor(Math.random()*0x40000000)
  const unavailable = 'No offline English voice is available on this device.'
  const failed = 'Couldn’t read this passage aloud. Try Listen again.'

  // Start long verses before the full verse is ready. Prefer clause boundaries
  // and leave enough words for the voice to finish the sentence naturally.
  function clips({n,text}) {
    const parts = []
    while (text.length > 150) {
      const prefix = text.slice(0,Math.min(145,text.length-36))
      const pauses = [...prefix.matchAll(/[.!?:;,]\s+/g)]
      const pause = pauses.at(-1)?.index ?? -1
      const cut = pause >= 48 ? pause+1 : prefix.lastIndexOf(' ')
      if (cut <= 0) break
      parts.push({n,text:text.slice(0,cut)})
      text = text.slice(cut).trimStart()
    }
    parts.push({n,text})
    return parts
  }

  // Only prepare the selected opening clip. Scrolling through verses should
  // never queue a chapter of work or open an audio device.
  let warmTimer, warmText = '', sent = false
  function prepare(verse) {
    const host = window.chrome?.webview
    if (!host) return
    const text = verse ? clips(verse)[0].text : ''
    if (warmText === text) return
    clearTimeout(warmTimer)
    if (sent) host.postMessage('voice-prepare-stop')
    warmText = text
    sent = false
    if (!text) return
    warmTimer = setTimeout(() => {
      host.postMessage('voice-prepare:'+text)
      sent = true
    },350)
  }
  let volume = 1, adjust
  function setVolume(level) {
    if (!Number.isFinite(level)) return
    volume = Math.min(1,Math.max(0,level))
    adjust?.(volume)
  }

  function start(verses,onVerse,onEnd,onError) {
    cancelActive?.()
    // The native request for the same text takes over the pending render.
    clearTimeout(warmTimer)
    warmText = ''
    sent = false
    const queue = verses.filter(row=>row.text?.trim())
    let stopped = false, cleanup
    function finish(error,cancelled=false) {
      if (stopped) return
      stopped = true
      cancelActive = null
      adjust = null
      cleanup?.()
      if (!cancelled) error ? onError(error) : onEnd()
    }
    const cancel = () => finish(null,true)
    cancelActive = cancel
    const webview = window.chrome?.webview
    try {
      if (!queue.length) queueMicrotask(()=>finish())
      else if (webview) nativeVoice(webview)
      else queueMicrotask(() => {
        if (stopped) return
        try { browserVoice() } catch { finish(failed) }
      })
    } catch {
      queueMicrotask(()=>finish(failed))
    }
    return cancel

    function nativeVoice(host) {
      const pieces = queue.flatMap(clips)
      let selected
      const context = new AudioContext()
      const gain = context.createGain()
      gain.gain.value = volume
      gain.connect(context.destination)
      adjust = value => gain.gain.setTargetAtTime(value,context.currentTime,0.008)
      let source, pending, buffered, timeout, index = 0
      cleanup = () => {
        clearTimeout(timeout)
        host.removeEventListener('message',receive)
        if (source) {
          source.onended = null
          source.stop()
        }
        gain.disconnect()
        context.close().catch(()=>{})
        if (pending || source) host.postMessage('voice-stop')
      }
      host.addEventListener('message',receive)
      // Resume inside the click gesture, before any asynchronous synthesis.
      context.resume().then(pump,()=>finish(failed))
      function pump() {
        if (stopped) return
        try {
          if (!source && buffered) {
            const {row, audio} = buffered
            buffered = null
            source = context.createBufferSource()
            source.buffer = audio
            source.connect(gain)
            source.onended = () => {
              source.disconnect()
              source = null
              pump()
            }
            source.start()
            if (selected !== row.n) onVerse(row.n)
            selected = row.n
          }
          // Keep at most one clip ready ahead of the current playback.
          if (stopped || pending || buffered) return
          if (index === pieces.length) {
            if (!source) finish()
            return
          }
          pending = {id:++requestId,row:pieces[index++]}
          timeout = setTimeout(()=>finish(failed),90000)
          host.postMessage('voice:'+pending.id+':'+pending.row.text)
        } catch { finish(failed) }
      }
      function receive({data}) {
        if (stopped || !pending || typeof data !== 'string') return
        const prefix = 'voice:'+pending.id+':'
        if (!data.startsWith(prefix)) return
        clearTimeout(timeout)
        const {row} = pending
        pending = null
        try {
          if (data === prefix+'unavailable' && index === 1) {
            cleanup()
            cleanup = null
            browserVoice()
            return
          }
          const raw = atob(data.slice(prefix.length))
          if (!raw.length || raw.length%2) return finish(failed)
          const audio = context.createBuffer(1,raw.length/2,24000)
          const channel = audio.getChannelData(0)
          for (let i=0; i<channel.length; i++) {
            const sample = raw.charCodeAt(2*i) | raw.charCodeAt(2*i+1)<<8
            channel[i] = (sample>=32768 ? sample-65536 : sample)/32768
          }
          buffered = {row,audio}
          pump()
        } catch { finish(failed) }
      }
    }

    function browserVoice() {
      const speech = window.speechSynthesis
      if (!speech || !window.SpeechSynthesisUtterance) {
        queueMicrotask(()=>finish(unavailable))
        return
      }
      let voice, utterance, timer, index = 0
      // Installed voices may apply a change only at the next utterance.
      adjust = value => { if (utterance) utterance.volume = value }
      function stopWaiting() {
        clearTimeout(timer)
        speech.removeEventListener('voiceschanged',select)
      }
      cleanup = () => {
        stopWaiting()
        if (utterance) speech.cancel()
      }
      function select() {
        if (stopped || voice) return
        const local = speech.getVoices().filter(v=>v.localService && /^en(?:[-_]|$)/i.test(v.lang))
        if (!local.length) return
        const preferred = /\b(?:Samantha|Ava|Allison|Serena|Karen|Hazel|Jenny|Sonia|Aria|Zira|Susan|Victoria|Moira|Fiona|Kate|Female)\b/i
        voice = local.find(v=>preferred.test(v.name)) || local.find(v=>v.default) || local[0]
        stopWaiting()
        next()
      }
      function next() {
        if (stopped) return
        const row = queue[index++]
        if (!row) return finish()
        try {
          const line = utterance = new SpeechSynthesisUtterance(row.text)
          line.volume = volume
          line.voice = voice
          line.lang = voice.lang
          line.onstart = () => { if (!stopped && utterance===line) onVerse(row.n) }
          line.onend = () => {
            if (stopped || utterance!==line) return
            utterance = null
            next()
          }
          line.onerror = () => { if (utterance===line) finish(failed) }
          speech.speak(line)
        } catch { finish(failed) }
      }
      speech.addEventListener('voiceschanged',select)
      timer = setTimeout(()=>finish(unavailable),1500)
      select()
    }
  }
  Selah.listen = {start,prepare,setVolume}
})()
