;(() => {
  'use strict'
  const $ = id => document.getElementById(id)
  const place = Selah.place
  const P = SelahPlan, shared = Selah.progress, plan = shared.plan, timerKey = 'selah.timer.v1'
  const native = !!window.chrome?.webview
  const active = () => document.body.classList.contains('on-break')
  const onPaper = () => document.body.classList.contains('showPaper')
  const onShelf = () => document.body.classList.contains('showShelf')
  const inStudy = () => active() && !onPaper() && !onShelf()
  const button = (action, title, className = '') => '<button class="'+className+'" data-break="'+action+'">'+title+'</button>'
  const get = key => { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
  let temporary = false
  function put(key, data) {
    try { localStorage.setItem(key, JSON.stringify(data)) }
    catch { temporary = true }
    if (temporary) $('progress').textContent = 'Storage unavailable · progress is temporary'
  }
  let edition = VERSIONS.some(v => v.id === get('selah-terminal.version')) ? get('selah-terminal.version') : 'AKJV'
  let lastPage = get('selah.lastPage') || (get('selah.studyLast') === true ? 'study' : 'paper')
  let font = Math.max(17, Math.min(32, Number(get('selah.breaks.font')) || 22))
  let current, undo, requestNumber = 0, busy, readingDone = false
  const storePlan = shared.save
  const textSize = () => $('breaks').style.setProperty('--script-size', font+'px')
  const show = text => { $('notice').textContent = text }
  function drawer(which = '') {
    $('breaks').dataset.drawer = which
    $('mobileTimer').textContent = which ? 'Close' : 'Options'
    $('mobileTimer').setAttribute('aria-expanded',String(!!which))
  }
  $('mobileTimer').onclick = () => drawer($('breaks').dataset.drawer ? '' : 'mobileTimer')
  const narrow = matchMedia('(max-width: 950px)')
  narrow.addEventListener('change', () => drawer())
  const collection = Selah.collection
  const rangeId = ([b,c,v]) => [b,c,v].join(':')
  const rangeLabel = range => Selah.label(rangeId(range)) + (range[2]===range[3] ? '' : '–'+range[3])
  const keptIndex = collection.index
  const keepRange = collection.toggle
  document.addEventListener('selah-saved', () => {
    for (const el of document.querySelectorAll('[data-saved-range]')) {
      el.textContent = collection.has(el.dataset.savedRange.split(',').map(Number)) ? '✓ Saved' : '+ Save'
    }
    if (collection.temporary) show('Storage unavailable. Saved items are temporary.')
  })
  function passageText(bible, range, parent) {
    const [b,c,start,end] = range
    let words = 0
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
        words += value.trim().split(/\s+/).length
      } else {
        span.textContent = '[No separate verse in '+edition+']'
        span.className = 'omission'
      }
      parent.append(sup,span,' ')
    }
    return words
  }
  function openPanel(name) {
    restoreReminders()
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
  function addReference(bible, range, parent, startOpen = false) {
    const item = document.createElement('details')
    item.open = startOpen
    const heading = addText('summary',rangeLabel(range)+' · '+edition,item)
    heading.className = 'verseHeading'
    passageText(bible,range,addText('div','',item))
    item.lastChild.className = 'passageBody'
    parent.append(item)
  }
  // Keep the guide's progress independent of these optional readings.
  $('promises').onclick = async () => {
    openPanel('God’s promises')
    const root = $('learnBody')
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
    addText('p','Find a quiet moment to speak to your Heavenly Father from your heart. He already knows what you need. You can begin with the prayer Jesus taught his disciples.')
    try {
      const bible = await Selah.module(edition)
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
    } catch (err) { addText('p',err.message) }
  }
  $('revisit').onclick = () => collection.open('all',active()?edition:Selah.reader.version)
  collection.bind(ref => {
    if (active()) openReader(ref)
    else Selah.reader.open(ref)
  })
  function visit(scene,step=P.firstPassage(plan,scene)) {
    rememberScroll()
    plan.scene = scene
    plan.step = step
    drawer()
    storePlan()
    paintPassage()
  }
  $('wholeStudy').onchange = e => {
    rememberScroll()
    plan.wholeStudy = e.target.checked
    if (plan.wholeStudy) plan.step = 0
    else plan.step = P.firstPassage(plan,plan.scene)
    drawer()
    storePlan()
    paintPassage()
  }
  for (const [i,study] of SelahJourney.entries()) {
    const stone = addText('button','',$('studyPath'))
    addText('span',i+1,stone).className = 'stepNum'
    addText('span',study.short,stone).className = 'stepName'
    stone.className = 'stone'
    stone.dataset.scene = i
    stone.onclick = () => visit(i)
  }
  function drawPath() {
    for (const [i,stone] of [...$('studyPath').children].entries()) {
      const {read,total,complete} = P.studyProgress(plan,i)
      stone.style.setProperty('--filled',100*read/total+'%')
      stone.setAttribute('aria-label','Study '+(i+1)+'. '+SelahJourney[i].title+', '+read+' of '+total+' verses read')
      const check = stone.querySelector('.check')
      if (complete && !check) addText('span','✓',stone.querySelector('.stepNum')).className = 'check'
      if (!complete) check?.remove()
      if (i === (readingDone ? current.scene : plan.scene)) stone.setAttribute('aria-current','step')
      else stone.removeAttribute('aria-current')
    }
  }
  const scrollKey = part => 'selah.breaks.place.'+plan.guide+'.'+part.scene+(part.whole?'':'.'+part.step)
  function rememberScroll() {
    if (!current || readingDone || busy || !inStudy()) return
    const reader = $('reading')
    const extent = reader.scrollHeight-reader.clientHeight
    if (extent > 0) put(scrollKey(current), {id:current.id, end:current.end, ratio:reader.scrollTop/extent})
  }
  let scrollTimer
  $('reading').onscroll = () => { clearTimeout(scrollTimer); scrollTimer = setTimeout(rememberScroll,180) }
  window.addEventListener('pagehide',rememberScroll)
  function progress() {
    $('progress').textContent = temporary || shared.temporary ? 'Storage unavailable · progress is temporary' :
      SelahJourney.filter((_,i)=>P.studyProgress(plan,i).complete).length+' of '+SelahJourney.length+' parts read'
  }
  function syncModes() {
    const before = active() ? $('timerInfo') : $('position')
    before.before($('placeBar'))
    const mode = active() ? 'guide' : 'reader'
    if (plan.mode !== mode) {
      plan.mode = mode
      storePlan()
    }
    $('homeBtn').setAttribute('aria-pressed',String(onPaper()))
    $('journeyBtn').setAttribute('aria-pressed',String(inStudy()))
    $('shelf').setAttribute('aria-pressed',String(onShelf()))
    $('studyMode').setAttribute('aria-pressed',String(!active()))
    progress()
  }
  function paintGuide() {
    syncModes()
    drawPath()
    $('wholeStudy').checked = plan.wholeStudy
    $('wholeStudy').disabled = !SelahJourney[plan.scene]
    $('outline').replaceChildren()
    $('breakVersion').value = edition
    $('guidePanel').hidden = !SelahJourney[plan.scene]
    $('crumb').textContent = 'The Gospel of Luke'+(SelahJourney[plan.scene] ? ' · Part '+(plan.scene+1)+' of '+SelahJourney.length : '')
  }
  function title() {
    const due = seconds === 0
    if (active()) document.title = (due ? 'Break ready' : onShelf() ? 'Bookshelf' : onPaper() ? 'What Jesus promises' : current?.label || $('passageTitle').textContent)+' · Selah'
    else Selah.reader.updateTitle()
    $('readerReminders').textContent = due ? '● Reading ready' : 'Reminders'
  }
  function nextTitle(scene) {
    const next = SelahJourney[scene]
    if (!next) return 'Finish guide →'
    return (scene > current.scene ? 'Next · ' : 'Return to ')+next.short+' →'
  }
  function finishControls() {
    const stop = button('stop','Stop here for now','secondary')
    if (readingDone) {
      const next = plan.scene === current.scene && !current.whole && plan.step > current.step
        ? 'Continue to '+rangeLabel(current.allRanges[plan.step])+' →' : nextTitle(plan.scene)
      $('finishLine').innerHTML = '<div class="doneLine"><span>✓ Read</span>'+button('undo','Undo')+'</div>'+
        stop+button('continue',next,'positive')
    } else {
      $('finishLine').innerHTML = stop+button('read','Mark as read <span aria-hidden="true">✓</span>','positive')
    }
    Selah.help?.decorateGuide()
  }
  function guideStep() {
    const study = P.reading(plan)
    if (!study) return null
    const step = plan.step, whole = plan.wholeStudy
    const ranges = whole ? study.ranges : [study.ranges[step]]
    return {...study,allRanges:study.ranges,ranges,step,whole,id:rangeId(ranges[0]),label:rangeLabel(ranges[0])}
  }
  function outline() {
    $('outline').replaceChildren()
    for (const [i,range] of current.allRanges.entries()) {
      const [b,c,start,end] = range
      const read = plan.chapters[b+':'+c] || []
      const done = read.filter(v=>v>=start && v<=end).length===end-start+1
      const target = addText('button',rangeLabel(range)+(done?' ✓':''),$('outline'))
      if (!current.whole && i===current.step) target.setAttribute('aria-current','step')
      target.onclick = () => {
        drawer()
        if (!current.whole) return visit(current.scene,i)
        if (i===0) $('reading').scrollTop = 0
        else $('scripture').children[i]?.scrollIntoView({block:'start'})
      }
    }
    if (!current.whole) $('crumb').textContent += ' · Passage '+(current.step+1)+' of '+current.allRanges.length
  }
  function studyNote(parent,note) {
    const box = addText('div','',parent)
    box.className = 'studyNote'
    addText('strong','Commentary summary',box)
    addText('p',note.text,box)
    const footer = addText('div','',box)
    const source = addText('a',note.author+' · '+note.publication,footer)
    source.className = 'source'
    source.href = note.url
    source.target = '_blank'
    source.rel = 'noopener noreferrer'
    source.title = 'Read the source online'
    const related = addText('button','See also '+rangeLabel(note.related)+' →',footer)
    related.onclick = () => openReader(rangeId(note.related))
  }
  async function paintPassage() {
    clearTimeout(scrollTimer)
    const serial = ++requestNumber
    readingDone = false
    undo = null
    show('')
    paintGuide()
    current = guideStep()
    $('reading').scrollTop = 0
    $('estimate').textContent = ''
    $('finishLine').replaceChildren()
    $('scripture').replaceChildren()
    const concluding = !current
    $('breakVersion').hidden = false
    if (concluding) {
      $('passageTitle').textContent = 'You’ve finished the four readings'
      $('readingCue').textContent = 'Paul sums up the gospel in his first letter to the Corinthians. You can continue with Mark or return to any part above.'
    } else {
      outline()
      $('passageTitle').textContent = current.title
      $('readingCue').textContent = current.whole ? current.prompts.join(' ') : current.prompts[current.step]
    }
    busy = true
    title()
    try {
      const bible = await Selah.module(edition)
      if (serial !== requestNumber) return
      const ranges = concluding ? [[46,15,3,4]] : current.ranges
      let count = 0
      for (const [i,range] of ranges.entries()) {
        const textBlock = document.createElement('section')
        textBlock.className = 'part'
        const head = document.createElement('div')
        head.className = 'rangeHead'
        const chapter = addText('button', rangeLabel(range)+' →',head)
        chapter.title = 'Open the chapter in Bible reader'
        chapter.onclick = () => openReader(place.marked(textBlock) ? place.saved.ref : rangeId(range))
        const keep = addText('button',keptIndex(range) < 0 ? '+ Save' : '✓ Saved',head)
        keep.dataset.savedRange = range.join()
        keep.onclick = () => keepRange(range)
        textBlock.append(head)
        const text = addText('div','',textBlock)
        text.className = 'passageBody'
        count += passageText(bible,range,text)
        if (!concluding) studyNote(textBlock,current.notes[current.whole ? i : current.step])
        $('scripture').append(textBlock)
      }
      if (concluding) {
        $('finishLine').innerHTML = button('again','Read again','secondary')+button('mark','Read Mark →','positive')
        Selah.help?.decorateGuide()
        return
      }
      const noteWords = [...$('scripture').querySelectorAll('.studyNote p')].reduce((sum,p) => sum+p.textContent.split(/\s+/).length,0)
      const time = (count+noteWords)/plan.speed
      $('estimate').textContent = count ? time < 0.72 ? '≈ '+Math.max(5,Math.round(time*12)*5)+' sec' : '≈ '+Math.round(time)+' min' : ''
      const position = get(scrollKey(current))
      // Restore later reading first. A marker below it still takes priority.
      document.fonts.ready.then(() => {
        if (serial !== requestNumber || !inStudy()) return
        const reader = $('reading')
        if (position?.id === current.id && position.end === current.end && position.ratio > 0 && position.ratio <= 1) {
          reader.scrollTop = position.ratio*(reader.scrollHeight-reader.clientHeight)
        }
        const gold = $('scripture').querySelector('[aria-current=location]')
        if (gold && gold.getBoundingClientRect().bottom > reader.getBoundingClientRect().bottom) place.reveal(reader,gold.parentElement)
      })
      if (count) finishControls()
      else show('Select AKJV to read these verse numbers.')
    } catch (error) {
      if (serial === requestNumber) {
        show(error.message)
        $('finishLine').innerHTML = button('continue','Try again','secondary')
      }
    } finally { if (serial === requestNumber) busy = false }
  }

  $('breakVersion').innerHTML = VERSIONS.map(m => '<option value="'+m.id+'">'+m.id+'</option>').join('')
  $('breakVersion').onchange = e => {
    rememberScroll()
    edition = e.target.value
    put('selah-terminal.version',edition)
    paintPassage()
  }
  Selah.openCitation = citation => {
    const id = citation.range.slice(0,3).join(':')
    if (active()) openReader(id,edition,citation)
    else Selah.reader.open(id,undefined,citation)
  }
  function openReader(id, version = edition, citation) {
    if (!active()) return
    rememberScroll()
    drawer()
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
    if (inStudy()) rememberScroll()
    if (!active()) edition = Selah.reader.version
    drawer()
    Selah.reader.hide()
    try { history.replaceState({},'',location.pathname+location.search) } catch { /* Restricted local file URL. */ }
    lastPage = page
    put('selah.lastPage',page)
    document.body.classList.toggle('showShelf',page === 'shelf')
    document.body.classList.toggle('showPaper',page === 'paper')
    if (page === 'study') return paintPassage()
    syncModes()
    if (page === 'shelf') Selah.reader.paintShelf()
    else Selah.promises.open()
    title()
  }
  $('homeBtn').onclick = () => { if (!onPaper()) openPage('paper') }
  $('journeyBtn').onclick = () => { if (!inStudy()) openPage('study') }
  $('shelf').onclick = () => { if (!onShelf()) openPage('shelf') }
  Selah.returnToPage = () => openPage(lastPage)
  $('studyMode').onclick = () => openReader(inStudy() && place.marked($('scripture')) ? place.saved.ref : undefined)
  $('resumeWord').onclick = () => {
    if (!place.saved) return
    const {ref,version} = place.saved
    drawer()
    if (active()) {
      if (onShelf() || onPaper() || !place.reveal($('reading'),$('scripture'),true)) openReader(ref,version)
    } else if (!place.reveal($('page'),$('page'),true) || !$('page').clientHeight) {
      Selah.reader.open(ref,version)
    }
  }
  $('readerReminders').onclick = () => {
    openPanel('Reading reminders')
    $('learnBody').append($('reminders'))
  }
  function restoreReminders() {
    if ($('learnBody').contains($('reminders'))) $('aboutBreaks').before($('reminders'))
  }
  $('learn').onclose = () => { if (!$('learn').open) restoreReminders() }
  $('finishLine').onclick = e => {
    const cmd = e.target.closest('[data-break]')?.dataset.break
    if (busy || e.detail > 1) return
    if (cmd === 'stop') {
      rememberScroll()
      storePlan()
      show(shared.temporary ? 'Storage unavailable. Keep Selah open.' : 'Your place is saved. You can close Selah now.')
      return
    }
    if (cmd === 'continue') paintPassage()
    if (cmd === 'mark') openReader('41:1:1')
    if (cmd === 'again' && !current) {
      plan.scene = 0
      plan.step = 0
      storePlan()
      paintPassage()
    }
    if (cmd === 'read' && !readingDone) {
      if (!current || current.scene !== plan.scene) return
      undo = P.mark(plan,current.ranges)
      if (!undo) return
      undo.scene = plan.scene
      undo.step = plan.step
      if (current.whole || plan.step + 1 === current.allRanges.length) {
        plan.scene = P.nextStudy(plan,plan.scene)
        plan.step = P.firstPassage(plan,plan.scene)
      } else plan.step++
      shared.complete(undo,$('scripture'))
      put(scrollKey(current),0)
      readingDone = true
      drawPath()
      finishControls()
      progress()
      show(temporary || shared.temporary ? 'Progress is temporary on this device.' : 'Saved in the guide and Bible reader.')
    } else if (cmd === 'undo' && undo) {
      shared.undo(undo)
      paintPassage()
    }
  }
  $('fontDown').onclick = () => { font = Math.max(17,font-1); put('selah.breaks.font',font); textSize() }
  $('fontUp').onclick = () => { font = Math.min(32,font+1); put('selah.breaks.font',font); textSize() }
  $('aboutBreaks').onclick = () => $('breakInfo').showModal()
  $('infoClose').onclick = () => $('breakInfo').close()
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || $('dialog').open || !active() || $('breakInfo').open || $('learn').open || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'Escape') drawer()
    if (e.key === 'b' && !e.target.matches('input,select,textarea')) {
      e.preventDefault()
      $('studyMode').click()
    }
  })

  document.addEventListener('selah-read', () => timerAction('done'))

  // No game detection. Only an explicit opt-in can produce an OS notification.
  let clock = get(timerKey)||{}, seconds = -1, timerMode = '', away = false
  let notify = get('selah.breaks.notify') === true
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
    $('timerInfo').textContent = value > 0 ? 'Next break in '+when : value === 0 ? 'Reading ready' : value === -2 ? 'Paused' : ''
    $('mobileTimer').classList.toggle('ready',value === 0)
    if (timerMode === mode) return
    timerMode = mode
    $('reminders').dataset.mode = mode
    $('timerLight').textContent = ({off:'Off',running:'On',paused:'Paused',due:'Due'})[mode]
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
      if (inStudy() && readingDone && !document.hasFocus()) paintPassage()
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
      put('selah.breaks.notify',notify)
      put(chimeKey,chime.checked)
      storePlan()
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
    if (inStudy()) paintPassage()
    if (onShelf()) Selah.reader.paintShelf()
  })
  window.addEventListener('storage', e => {
    if (e.key === chimeKey) chime.checked = get(chimeKey) === true
    if (e.key === timerKey) { clock = get(timerKey)||{}; tick() }
  })
  function returnToReader() {
    if (away && readingDone && inStudy() && !$('breakInfo').open && !$('learn').open) paintPassage()
    away = false
    tick()
  }
  window.addEventListener('blur', () => { away = true; rememberScroll() })
  window.addEventListener('focus', returnToReader)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) away = true
    else returnToReader()
  })
  drawer()
  textSize()
  if (active() && plan.mode === 'reader') {
    if (shared.start) Selah.reader.open(shared.start)
    else Selah.reader.open()
  }
  if (active()) openPage(lastPage)
  else {
    syncModes()
    Selah.reader.refresh()
  }
  tick()
  setInterval(tick,1000)
})()
