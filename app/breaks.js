;(() => {
  'use strict'
  const $ = id => document.getElementById(id)
  const place = Selah.place
  const P = SelahPlan, shared = Selah.progress, plan = shared.plan, timerKey = 'selah.timer.v1'
  const native = !!window.chrome?.webview
  const active = () => document.body.classList.contains('on-break')
  const onPaper = () => document.body.classList.contains('showPaper')
  const onShelf = () => document.body.classList.contains('showShelf')
  const button = (action, title, className = '') => '<button class="'+className+'" data-break="'+action+'">'+title+'</button>'
  const get = key => { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
  function put(key, data) {
    try { localStorage.setItem(key, JSON.stringify(data)) }
    catch { $('learnNotice').textContent = 'Storage unavailable. Changes are temporary.' }
  }
  // Old study pages now lead back to the paper, including after a direct verse link.
  let lastPage = get('selah.lastPage') === 'shelf' ? 'shelf' : 'paper'
  const collection = Selah.collection
  const rangeId = ([b,c,v]) => [b,c,v].join(':')
  const rangeLabel = range => Selah.label(rangeId(range)) + (range[2]===range[3] ? '' : '–'+range[3])
  const keptIndex = collection.index
  const keepRange = collection.toggle
  document.addEventListener('selah-saved', () => {
    for (const el of document.querySelectorAll('[data-saved-range]')) {
      el.textContent = collection.has(el.dataset.savedRange.split(',').map(Number)) ? '✓ Saved' : '+ Save'
    }
    if (collection.temporary) $('learnNotice').textContent = 'Storage unavailable. Saved items are temporary.'
  })
  function passageText(bible, range, parent) {
    const edition = Selah.reader.version
    const [b,c,start,end] = range
    for (let n=start; n<=end; n++) {
      const value = bible[b-1][c-1][n-1]
      const sup = document.createElement('sup')
      sup.textContent = n
      sup.dataset.number = n
      if (edition !== 'BSB') {
        sup.dataset.modern = [b,c,n].join(':')
        sup.tabIndex = 0
        sup.setAttribute('role','button')
        sup.setAttribute('aria-label','Verse '+n+'. Hold Space for modern English.')
      }
      const span = document.createElement('span')
      if (value) {
        span.innerHTML = place.verse(value,edition,[b,c,n].join(':'))
      } else {
        span.textContent = '[No separate verse in '+edition+']'
        span.className = 'omission'
      }
      parent.append(sup,span,' ')
    }
  }
  function openPanel(name) {
    $('learnNotice').textContent = ''
    $('reminders').hidden = true
    $('learnBody').hidden = false
    $('learnHeading').textContent = name
    $('learnBody').replaceChildren()
    if (!$('learn').open) $('learn').showModal()
    $('learnBody').scrollTop = 0
  }
  $('learnClose').onclick = () => $('learn').close()
  function addText(tag,content,parent = $('learnBody')) {
    const el = document.createElement(tag)
    el.textContent = content
    parent.append(el)
    return el
  }
  function addReference(bible, range, parent) {
    const item = document.createElement('details')
    const heading = addText('summary',rangeLabel(range)+' · '+Selah.reader.version,item)
    heading.className = 'verseHeading'
    passageText(bible,range,addText('div','',item))
    item.lastChild.className = 'passageBody'
    parent.append(item)
  }
  $('promises').onclick = async () => {
    openPanel('God’s promises')
    const root = $('learnBody')
    const edition = Selah.reader.version
    const chooseTopic = addText('select','',root)
    chooseTopic.setAttribute('aria-label','Choose a topic')
    const groups = [...new Set(SelahPromises.map(row => row.group))]
    for (const group of groups) addText('option',group,chooseTopic)
    const list = addText('div','',root)
    try {
      const bible = await Selah.module(edition)
      const showTopic = () => {
        list.replaceChildren()
        if (chooseTopic.selectedIndex === 0) addText('p','Jesus says He will never turn away anyone who comes to Him (John 6:37).',list)
        let first = true
        for (const {title, note, ref, group} of SelahPromises) {
          if (group !== chooseTopic.value) continue
          const item = addText('details','',list)
          item.open = first
          first = false
          const summary = addText('summary', title, item)
          addText('span',rangeLabel(ref)+' · '+edition,summary).className = 'reference'
          addText('p',note,item)
          const words = addText('div','',item)
          words.className = 'passageBody'
          passageText(bible,ref,words)
          const save = addText('button','',item)
          const label = () => { save.textContent = keptIndex(ref) < 0 ? '+ Save' : '✓ Saved' }
          label()
          save.dataset.savedRange = ref.join()
          save.onclick = () => keepRange(ref)
        }
        root.scrollTop = 0
      }
      chooseTopic.onchange = showTopic
      showTopic()
    } catch (err) { addText('p',err.message,list) }
  }
  $('pray').onclick = async () => {
    openPanel('Learn to pray')
    const root = $('learnBody')
    const edition = Selah.reader.version
    const intro = addText('p','Find a quiet moment to speak to your Heavenly Father from your heart. He already knows what you need. You can begin with the prayer Jesus taught his disciples.')
    try {
      const bible = await Selah.module(edition)
      if (!intro.isConnected) return
      addText('h3','The Lord’s Prayer · Matthew 6:9–13 · '+edition)
      const words = addText('div','')
      words.className = 'passageBody'
      passageText(bible,[40,6,9,13],words)
      addText('h3','Pray in your own words')
      addText('p','Begin with “Our Father.” Tell him what you love about him. Ask for his will to be done in one situation you face today.')
      addText('p','Name what you need. Ask for forgiveness, and bring to God the name of someone you struggle to forgive. Ask him to lead you away from temptation.')
      addText('p','If words are hard to find, pause. Ask the Holy Spirit to help you pray. You can speak simply and leave room for silence.')
      addText('h3','A prayer before reading')
      addText('blockquote','Father, thank you for drawing me to your Word. Please give me wisdom. By your Holy Spirit, help me understand what Jesus taught, remember it, and live it today. Draw me closer to you. In Jesus’ name, amen.')
      addText('h3','Read and return to these passages')
      addText('p','If you feel a hunger for God’s Word, thank the Holy Spirit for drawing you to it. Read Philippians 2:12–16 and John 14:15–27. Ask God to shape what you desire and help you remember what Jesus taught. You can return to the other passages whenever you’re ready.')
      for (const r of [[40,6,5,15],[42,11,1,13],[45,8,22,27],[59,1,2,8],[43,14,15,27],[50,2,12,16]]) addReference(bible,r,root)
    } catch (err) { if (intro.isConnected) addText('p',err.message) }
  }
  $('revisit').onclick = () => collection.open('all')
  collection.bind((ref,range) => {
    // A saved passage may cover only part of the current chapter or section.
    const exact = range && range.join() !== P.range(plan,...Selah.parse(ref)).join()
    const passage = exact ? {range,saved:true} : undefined
    if (active()) openReader(ref,undefined,passage)
    else Selah.reader.open(ref,undefined,passage)
  })
  function syncModes() {
    const mode = active() ? 'paper' : 'reader'
    if (plan.mode !== mode) {
      plan.mode = mode
      shared.save()
    }
    $('homeBtn').setAttribute('aria-pressed',String(onPaper()))
    $('shelf').setAttribute('aria-pressed',String(onShelf()))
    $('studyMode').setAttribute('aria-pressed',String(!active()))
  }
  function title() {
    const due = seconds === 0
    if (active()) document.title = (due ? 'Break ready' : onShelf() ? 'Bookshelf' : 'What Jesus promises')+' · Selah'
    else Selah.reader.updateTitle()
    $('readerReminders').textContent = due ? '● Reading ready' : 'Reminders'
  }
  Selah.openCitation = citation => {
    const id = citation.range.slice(0,3).join(':')
    if (active()) openReader(id,undefined,citation)
    else Selah.reader.open(id,undefined,citation)
  }
  function openReader(id, version, citation) {
    if (!active()) return
    if (onPaper()) {
      Selah.promises.leave()
      document.body.classList.remove('showPaper')
    }
    document.body.classList.remove('showShelf')
    Selah.reader.open(id,version,citation)
    syncModes()
  }
  Selah.openBook = id => openReader(id)
  function openPage(page) {
    if (onPaper()) Selah.promises.leave()
    Selah.reader.hide()
    try { history.replaceState({},'',location.pathname+location.search) } catch { /* Restricted local file URL. */ }
    lastPage = page
    put('selah.lastPage',page)
    document.body.classList.toggle('showShelf',page === 'shelf')
    document.body.classList.toggle('showPaper',page === 'paper')
    syncModes()
    if (page === 'shelf') Selah.reader.paintShelf()
    else Selah.promises.open()
    title()
  }
  $('homeBtn').onclick = () => { if (!onPaper()) openPage('paper') }
  $('shelf').onclick = () => { if (!onShelf()) openPage('shelf') }
  Selah.returnToPage = () => openPage(lastPage)
  $('studyMode').onclick = () => openReader()
  $('resumeWord').onclick = () => {
    if (!place.saved) return
    const {ref,version} = place.saved
    if (active()) openReader(ref,version)
    else if (!place.reveal($('page'),$('page'),true) || !$('page').clientHeight) {
      Selah.reader.open(ref,version)
    }
  }
  $('readerReminders').onclick = () => {
    openPanel('Reading reminders')
    $('learnBody').hidden = true
    $('reminders').hidden = false
  }
  $('aboutBreaks').onclick = () => $('breakInfo').showModal()
  $('infoClose').onclick = () => $('breakInfo').close()
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || $('dialog').open || !active() || $('breakInfo').open || $('learn').open || e.ctrlKey || e.metaKey || e.altKey) return
    if (Selah.reader.singleKeys && !e.isComposing && !e.shiftKey && e.key.toLowerCase() === 'b' &&
        !e.target.isContentEditable && !e.target.matches('input,select,textarea')) {
      e.preventDefault()
      if (!e.repeat) $('studyMode').click()
    }
  })

  document.addEventListener('selah-read', () => timerAction('done'))

  // No game detection. Only an explicit opt-in can produce an OS notification.
  let clock = get(timerKey)||{}, seconds = -1, timerMode = ''
  const notifyKey = 'selah.breaks.notify'
  let notify = get(notifyKey) === true
  if (!Number.isFinite(clock.due) && !Number.isFinite(clock.paused)) clock = {}
  $('alert').parentElement.hidden = !(native || window.Notification)
  $('alert').checked = notify

  // Leave existing silent timers quiet. New timers show the choice before starting.
  const chimeKey = 'selah.breaks.chime', chime = $('chime')
  chime.checked = get(chimeKey) ?? !(clock.due || clock.paused)
  $('chimeRow').hidden = !window.AudioContext
  let audio
  function closeAudio() {
    audio?.close().catch(()=>{})
    audio = null
  }
  async function sound(play) {
    if (!window.AudioContext) return
    try {
      const requested = Date.now()
      const context = audio ??= new AudioContext()
      if (context.state !== 'running') await context.resume()
      // A blocked browser can resume much later on an unrelated click.
      if (!play || audio !== context || Date.now()-requested > 1500) return
      const now = audio.currentTime
      // A soft fifth, with rounded attacks and overlapping tails.
      for (const [hz,delay,volume] of [[392,0,.055],[587.33,.2,.043]]) {
        const tone = audio.createOscillator(), envelope = audio.createGain()
        const start = now+delay
        tone.frequency.value = hz
        envelope.gain.setValueAtTime(0,start)
        envelope.gain.linearRampToValueAtTime(volume,start+.025)
        envelope.gain.exponentialRampToValueAtTime(.0001,start+1)
        envelope.gain.linearRampToValueAtTime(0,start+1.02)
        tone.connect(envelope).connect(audio.destination)
        if (delay) tone.onended = () => {
          if (seconds <= 0 && audio === context) closeAudio()
        }
        tone.start(start)
        tone.stop(start+1.02)
      }
    } catch { /* The timer and visual reminder still work without audio. */ }
  }
  $('previewChime').onclick = () => sound(true)
  chime.onchange = () => {
    put(chimeKey,chime.checked)
    if (!chime.checked) closeAudio()
    else if (seconds > 0) sound(false)
  }
  function displayTimer(value) {
    seconds = value
    const mode = value === -2 ? 'paused' : value === -1 ? 'off' : value ? 'running' : 'due'
    const stamp = n => String(n).padStart(2,'0')
    const when = value > 0 ? stamp(Math.floor(value/60))+':'+stamp(value%60) : ''
    $('ticker').textContent = when || ({paused:'Paused',due:'Break ready'})[mode] || ''
    if (timerMode === mode) return
    timerMode = mode
    $('reminders').dataset.mode = mode
    $('timerSetup').hidden = mode !== 'off'
    if (mode === 'off') $('minutes').value = plan.interval
    const action = (cmd, name, css='timerBtn') => button(cmd,name,css)
    $('timerControls').innerHTML = mode === 'off'
      ? action('start','Turn on reminders','startBtn')
      : '<div class="timerActions">'+(mode === 'due' ? action('snooze','Snooze 5 min') : mode === 'paused' ? action('resume','Resume') : action('pause','Pause'))+action('stop','Turn off')+'</div>'
    $('timerHelp').hidden = mode === 'off'
    $('timerHelp').textContent = mode === 'due' ? 'Read when you’re ready. Mark as read to restart the timer.' :
      mode === 'paused' ? 'Resume when you’re ready.' :
      mode === 'running' ? 'Every '+plan.interval+' min. '+(notify && (native || window.Notification?.permission === 'granted') ? 'Desktop alerts on.' : 'Desktop alerts off.') :
      ''
    title()
  }
  function tick() {
    const value = P.clock(clock,'status',Date.now())
    const wasRunning = seconds > 0
    displayTimer(value)
    if (value === 0 && wasRunning && get('selah.breaks.alerted') !== clock.due) {
      put('selah.breaks.alerted',clock.due)
      if (chime.checked) sound(true)
      if (!notify || document.hasFocus()) return
      if (native) window.chrome.webview.postMessage('remind')
      else if (window.Notification?.permission === 'granted') {
        try {
          const note = new Notification('Selah · Scripture break',{body:'Your next reading is ready.',silent:true,tag:'selah-reading'})
          note.onclick = () => { window.focus(); note.close() }
        } catch { /* The due indicator remains in the reader. */ }
      }
    }
  }
  function timerAction(action) {
    if (action === 'start') {
      const field = $('minutes')
      if (!field || !field.reportValidity()) return
      plan.interval = P.minutes(Number(field.value))
      notify = !!$('alert')?.checked
      put(notifyKey,notify)
      put(chimeKey,chime.checked)
      shared.save()
      if (notify && !native && window.Notification?.permission === 'default') {
        try { Notification.requestPermission().then(()=>{ timerMode = ''; tick() }).catch(()=>{}) } catch {}
      }
    }
    if (native && seconds === 0) window.chrome.webview.postMessage('cancel')
    clock = P.clock(clock,action,Date.now(),plan.interval)
    // Start Web Audio during the user's gesture, before the window loses focus.
    if (chime.checked && clock.due > Date.now()) sound(false)
    else if (!clock.due) closeAudio()
    put(timerKey,clock)
    tick()
  }
  $('timerControls').onclick = event => {
    const action = event.target.closest('[data-break]')?.dataset.break
    if (action) timerAction(action)
  }
  $('minutes').onkeydown = e => {
    if (e.key === 'Enter') timerAction('start')
  }
  document.addEventListener('selah-progress', () => {
    if (seconds === -1) timerMode = ''
    if (onShelf()) Selah.reader.paintShelf()
  })
  window.addEventListener('storage', e => {
    // Whichever tab reaches the shared deadline first sends the alert.
    if (e.key === notifyKey) {
      notify = get(notifyKey) === true
      $('alert').checked = notify
      timerMode = ''
    }
    if (e.key === chimeKey) chime.checked = get(chimeKey) === true
    if (e.key === timerKey) { clock = get(timerKey)||{}; tick() }
  })
  window.addEventListener('focus', tick)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick() })
  // Direct verse links have already opened the reader. Otherwise the gold
  // word takes priority over the last tab or any passage visited later.
  if (active() && place.saved) Selah.reader.open(place.saved.ref,place.saved.version)
  else if (active() && plan.mode === 'reader') Selah.reader.open(shared.start)
  if (active()) openPage(lastPage)
  else {
    syncModes()
    Selah.reader.refresh()
  }
  tick()
  setInterval(tick,1000)
})()
