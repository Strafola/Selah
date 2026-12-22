;(() => {
  'use strict'
  const $ = id => document.getElementById(id)
  const place = Selah.place
  const P = SelahPlan, planKey = 'selah.breaks.v1', timerKey = 'selah.timer.v1'
  const native = !!window.chrome?.webview
  const active = () => document.body.classList.contains('on-break')
  const button = (action, title, className = '') => '<button class="'+className+'" data-break="'+action+'">'+title+'</button>'
  const get = key => { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
  let temporary = false
  function put(key, data) {
    try { localStorage.setItem(key, JSON.stringify(data)) }
    catch { temporary = true }
    if (temporary) $('progress').textContent = 'Storage unavailable · progress is temporary'
  }
  let plan = P.restore(get(planKey))
  let edition = VERSIONS.some(v => v.id === get('selah-terminal.version')) ? get('selah-terminal.version') : 'KJV'
  let font = Math.max(17, Math.min(32, Number(get('selah.breaks.font')) || 22))
  let current, undo, data, requestNumber = 0, busy, readingDone = false
  const storePlan = () => put(planKey, plan)
  const textSize = () => $('breaks').style.setProperty('--script-size', font+'px')
  const show = text => { $('notice').textContent = text }
  function drawer(which = '') {
    $('breaks').dataset.drawer = which
    $('mobileSections').textContent = which === 'mobileSections' ? 'Close' : 'Books'
    $('mobileTimer').textContent = which === 'mobileTimer' ? 'Close' : 'Options'
    for (const id of ['mobileTimer','mobileSections']) {
      $(id).setAttribute('aria-expanded', String(which === id))
    }
  }
  for (const id of ['mobileTimer','mobileSections']) {
    $(id).onclick = () => drawer($('breaks').dataset.drawer === id ? '' : id)
  }
  const narrow = matchMedia('(max-width: 950px)')
  narrow.addEventListener('change', () => drawer())
  const keptKey = 'selah.breaks.kept'
  const isRange = row => Array.isArray(row) && row.length === 4 && row.every(Number.isInteger) &&
    row[2] > 0 && row[3] >= row[2] && row[3] <= Selah.length(row[0],row[1])
  const saved = get(keptKey)
  let kept = Array.isArray(saved) ? saved.filter(isRange) : []
  const rangeId = ([b,c,v]) => [b,c,v].join(':')
  const rangeLabel = range => Selah.label(rangeId(range)) + (range[2]===range[3] ? '' : '–'+range[3])
  const keptIndex = range => kept.findIndex(r => r.join() === range.join())
  function keepRange(range) {
    const index = keptIndex(range)
    if (index < 0) kept.unshift(range)
    else kept.splice(index,1)
    put(keptKey,kept)
    for (const el of $('scripture').querySelectorAll('[data-saved-range]')) {
      if (el.dataset.savedRange === range.join()) el.textContent = keptIndex(range) < 0 ? '+ Save' : '✓ Saved'
    }
    $('keptCount').textContent = kept.length || ''
  }
  function passageText(bible, range, parent) {
    const [b,c,start,end] = range
    let words = 0
    for (let n=start; n<=end; n++) {
      const value = bible[b-1][c-1][n-1]
      const sup = document.createElement('sup')
      sup.textContent = n
      sup.dataset.number = n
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
  $('promises').onclick = $('seePromises').onclick = async () => {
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
        if (chooseTopic.selectedIndex === 0) addText('p',SelahJourney[0].question,list)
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
          save.onclick = () => { keepRange(ref); label() }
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
  $('revisit').onclick = async () => {
    openPanel('Saved passages')
    if (!kept.length) return addText('p','Select “Save” beside a passage to save it here. You can return to it for prayer or read it again in a different translation.')
    try {
      const bible = await Selah.module(edition)
      for (const range of kept) {
        addReference(bible,range,$('learnBody'),kept.length === 1)
        const item = $('learnBody').lastChild
        const remove = addText('button','Remove from this list',item)
        remove.onclick = () => { keepRange(range); item.remove(); if (!kept.length) $('revisit').click() }
      }
    } catch (err) { addText('p',err.message) }
  }
  $('lesson').innerHTML = SelahJourney.map((item,i) => '<option value="'+i+'">'+(i+1)+'. '+item.title+'</option>').join('')
  $('lesson').onchange = () => {
    rememberScroll()
    plan.scene = Number($('lesson').value)
    drawer()
    storePlan()
    paintPassage()
  }
  const scrollKey = part => 'selah.breaks.place.'+(part.scene ?? 'book'+part.b)
  function rememberScroll() {
    if (!current || readingDone || busy || !active()) return
    const reader = $('reading')
    const extent = reader.scrollHeight-reader.clientHeight
    if (extent > 0) put(scrollKey(current), {id:current.id, end:current.end, ratio:reader.scrollTop/extent})
  }
  let scrollTimer
  $('reading').onscroll = () => { clearTimeout(scrollTimer); scrollTimer = setTimeout(rememberScroll,180) }
  window.addEventListener('pagehide',rememberScroll)
  function setPortion(portion, speed = 180) {
    rememberScroll()
    plan.portion = portion
    plan.speed = speed
    storePlan()
    paintPassage()
  }
  $('speedDetails').onsubmit = e => {
    e.preventDefault()
    setPortion('custom',Number($('speed').value))
    drawer()
    show('Reading speed saved.')
  }
  $('portion').onchange = e => {
    if (e.target.value === 'custom') {
      $('speedDetails').hidden = false
      $('speed').focus()
      $('speed').select()
    } else setPortion(e.target.value)
  }
  function progress() {
    const b = plan.book
    $('progress').textContent = temporary ? 'Storage unavailable · progress is temporary' :
      plan.guided ? 'Meet Jesus · '+(SelahJourney[plan.scene]?.title || 'Complete') :
      BOOKS[b-1] + ' · ' + (plan.positions[b]||0).toLocaleString('en')+' of '+P.total(b).toLocaleString('en')+' verses read'
    $('keptCount').textContent = kept.length || ''
  }
  function syncModes() {
    const before = active() ? $('timerInfo') : $('position')
    before.before($('placeBar'))
    put('selah.fullReader',!active())
    const pressed = !active() ? 'studyMode' : plan.guided ? 'journeyBtn' : 'shortMode'
    for (const id of ['journeyBtn','shortMode','studyMode']) {
      $(id).setAttribute('aria-pressed',String(id === pressed))
    }
  }
  // Every heading controls only its own list. Navigating the menu never advances a reading.
  let expanded = plan.guided ? -1 : P.groupOf(plan.book).id
  function paintGroups() {
    const group = P.groupOf(plan.book)
    syncModes()
    $('speed').value = plan.speed
    $('portion').value = plan.portion
    $('speedDetails').hidden = $('portion').value !== 'custom'
    $('amount').hidden = plan.pace === 'chapter'
    $('guidePanel').hidden = !plan.guided
    $('lesson').value = plan.scene
    $('studyName').textContent = $('lesson').selectedOptions[0]?.textContent || 'Choose a study'
    $('outline').replaceChildren()
    $('pace').closest('section').hidden = plan.guided
    $('groups').innerHTML = P.groups.map(g => {
      const selected = !plan.guided && group === g
      const open = expanded === g.id
      const books = g.books.map(b => {
        const next = P.passage(plan,b)
        const status = !next ? 'Read' : next.offset ? next.c+':'+next.resumeVerse : ''
        const here = selected && b === plan.book
        return '<button data-book="'+b+'" aria-pressed="'+here+'">'+BOOKS[b-1]+'<small>'+status+'</small></button>'
      }).join('')
      return (g.id === 0 || g.id === 5 ? '<h3>'+(g.id ? 'New' : 'Old')+' Testament</h3>' : '')+
        '<button data-group="'+g.id+'" aria-controls="list'+g.id+'" aria-expanded="'+open+'" class="'+(selected?'selected':'')+'">'+
        '<span>'+g.name+'</span><small>'+g.books.length+'</small></button>'+
        '<div class="bookList" id="list'+g.id+'"'+(open ? '' : ' hidden')+'>'+books+'</div>'
    }).join('')
    $('pace').value = plan.pace
    $('breakVersion').value = edition
    $('breakVersion').title = VERSIONS.find(v => v.id === edition).name
    $('crumb').textContent = plan.guided ? 'Study '+Math.min(SelahJourney.length,plan.scene+1)+' of '+SelahJourney.length : group.name
    $('drawerTitle').textContent = plan.guided ? 'Meet Jesus' : BOOKS[plan.book-1]
    progress()
  }
  function title() {
    const due = seconds === 0
    if (active()) document.title = (due ? 'Break ready' : current?.label || $('passageTitle').textContent)+' · Selah'
    $('backToBreaks').textContent = due ? '● Break ready' : '← Back to reading'
  }
  function finishControls() {
    const next = P.reading(plan,data)
    const reference = next ? next.label : 'Section complete'
    $('finishLine').innerHTML = readingDone
      ? '<div class="doneLine"><span>✓ Read</span>'+button('undo','Undo')+'</div>'+
        (next ? button('continue', 'Next · '+reference+' →', 'positive') : button('continue',reference))
      : button('full','Open in Bible reader ↗','secondary')+button('read','Mark as read <span aria-hidden="true">✓</span>','positive')
  }
  async function paintPassage() {
    clearTimeout(scrollTimer)
    const serial = ++requestNumber
    readingDone = false
    undo = null
    show('')
    if (!plan.guided && current && current.b !== plan.book) expanded = P.groupOf(plan.book).id
    paintGroups()
    $('interpretations').hidden = true
    $('reflect').hidden = true
    $('seePromises').hidden = !plan.guided || plan.scene !== 0
    current = P.reading(plan)
    $('reading').scrollTop = 0
    $('estimate').textContent = ''
    $('finishLine').replaceChildren()
    $('scripture').replaceChildren()
    if (!current) {
      busy = false
      $('passageTitle').textContent = plan.guided ? 'Meet Jesus complete' : BOOKS[plan.book-1]+' complete'
      $('readingCue').textContent = plan.guided ? 'The guide ends here. Continue in Mark, revisit a study, or choose another section of Scripture.' : 'You’ve finished this book. Choose another or read it again.'
      $('finishLine').innerHTML = button('again','Read again','secondary')+(plan.guided ? button('mark','Read Mark →','positive') : '')
      $('breakVersion').hidden = true
      title()
      return
    }
    busy = true
    $('breakVersion').hidden = false
    $('passageTitle').textContent = current.title || current.label
    $('readingCue').textContent = current.context || SelahIntroductions[current.b-1]
    title()
    try {
      const bible = await Selah.module(edition)
      if (serial !== requestNumber) return
      data = bible
      current = P.reading(plan,data)
      const {b,c,start,end,label} = current
      $('passageTitle').textContent = current.title || label
      title()
      if (current.question) {
        $('reflect').querySelector('h2').textContent = current.scene === 0 ? 'Jesus welcomes you' : 'For reflection'
        $('reflect').hidden = false
        $('reflect').querySelector('p').textContent = current.question
      }
      if (current.note) {
        const box = $('interpretations')
        box.hidden = false
        box.replaceChildren()
        addText('h3',current.noteTitle || 'Study note · Christian interpretations',box)
        for (const paragraph of current.note.split('\n')) addText('p',paragraph,box)
        addText('p','Ask God for wisdom as you read. Father, help me understand these words, and show me how you want me to live in light of them.',box)
        const refs = document.createElement('div')
        box.append(refs)
        addReference(bible,[59,1,2,8],refs)
      }
      const ranges = current.ranges || [[b,c,start,end]]
      let count = 0
      for (const [i,range] of ranges.entries()) {
        const textBlock = document.createElement('section')
        textBlock.className = 'part'
        const head = document.createElement('div')
        head.className = 'rangeHead'
        const chapter = addText('button', (plan.guided ? rangeLabel(range) : 'Open in Bible reader')+' ↗',head)
        chapter.title = 'Open the chapter in Bible reader'
        chapter.onclick = () => openReader(place.marked(textBlock) ? place.saved.ref : rangeId(range))
        const keep = addText('button',keptIndex(range) < 0 ? '+ Save' : '✓ Saved',head)
        keep.dataset.savedRange = range.join()
        keep.onclick = () => keepRange(range)
        textBlock.append(head)
        const text = addText('div','',textBlock)
        text.className = 'passageBody'
        count += passageText(bible,range,text)
        $('scripture').append(textBlock)
        if (plan.guided) {
          const target = addText('button',rangeLabel(range),$('outline'))
          target.onclick = () => {
            drawer()
            if (i === 0) $('reading').scrollTop = 0
            else textBlock.scrollIntoView({block:'start'})
          }
        }
      }
      const time = count/plan.speed
      $('estimate').textContent = count ? time < 0.72 ? '≈ '+Math.max(5,Math.round(time*12)*5)+' sec' : '≈ '+Math.round(time)+' min' : ''
      const position = get(scrollKey(current))
      // An explicit word takes priority over an approximate scroll percentage.
      document.fonts.ready.then(() => {
        if (serial !== requestNumber || !active()) return
        const reader = $('reading')
        if (place.reveal(reader,$('scripture'))) return
        if (position?.id === current.id && position.end === current.end && position.ratio > 0 && position.ratio <= 1) {
          reader.scrollTop = position.ratio*(reader.scrollHeight-reader.clientHeight)
        } else if (current.resumeVerse > start) {
          const target = $('scripture').querySelector('sup[data-number="'+current.resumeVerse+'"]')
          if (target) reader.scrollTop += target.getBoundingClientRect().top-reader.getBoundingClientRect().top-40
        }
      })
      if (count) finishControls()
      else show('Select KJV to read these verse numbers.')
    } catch (error) {
      if (serial === requestNumber) {
        show(error.message)
        $('finishLine').innerHTML = button('continue','Try again','secondary')
      }
    } finally { if (serial === requestNumber) busy = false }
  }

  function choose(b) {
    rememberScroll()
    drawer()
    P.select(plan,b)
    expanded = P.groupOf(b).id
    storePlan()
    paintPassage()
  }
  $('groups').onclick = event => {
    const book = event.target.closest('[data-book]')
    if (book) {
      choose(+book.dataset.book)
      $('passageTitle').focus({preventScroll:true})
      return
    }
    const choice = event.target.closest('[data-group]')
    if (!choice) return
    const id = Number(choice.dataset.group)
    expanded = expanded === id ? -1 : id
    for (const heading of $('groups').querySelectorAll('[data-group]')) {
      const open = Number(heading.dataset.group) === expanded
      heading.setAttribute('aria-expanded',String(open))
      $(heading.getAttribute('aria-controls')).hidden = !open
    }
    const list = $('list'+id)
    if (expanded !== -1 && list.getBoundingClientRect().bottom > $('library').getBoundingClientRect().bottom) {
      choice.scrollIntoView({block:'start'})
    } else choice.scrollIntoView({block:'nearest'})
  }
  $('breakVersion').innerHTML = VERSIONS.map(m => '<option value="'+m.id+'" title="'+m.name+'">'+m.id+'</option>').join('')
  $('breakVersion').onchange = e => {
    rememberScroll()
    edition = e.target.value
    put('selah-terminal.version',edition)
    paintPassage()
  }
  $('pace').onchange = e => {
    rememberScroll()
    plan.pace = e.target.value
    storePlan()
    paintPassage()
  }
  function openReader(id, version = edition) {
    if (!active()) return
    rememberScroll()
    drawer()
    Selah.reader.open(id,version)
    syncModes()
  }
  function openBreak(guided) {
    drawer()
    if (!active()) {
      Selah.reader.hide()
      try { history.replaceState({},'',location.pathname+location.search) } catch { /* Restricted local file URL. */ }
      const stored = get('selah-terminal.version')
      if (VERSIONS.some(m => m.id === stored)) edition = stored
    } else if (plan.guided === guided) return
    else rememberScroll()
    plan.guided = guided
    expanded = guided ? -1 : P.groupOf(plan.book).id
    storePlan()
    paintPassage()
    if (!guided) $('groups').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
  }
  $('journeyBtn').onclick = () => openBreak(true)
  $('shortMode').onclick = () => openBreak(false)
  $('studyMode').onclick = () => openReader(place.marked($('scripture')) ? place.saved.ref : undefined)
  $('resumeWord').onclick = () => {
    if (!place.saved) return
    const {ref,version} = place.saved
    drawer()
    if (active()) {
      if (!place.reveal($('reading'),$('scripture'),true)) openReader(ref,version)
    } else if (!place.reveal($('page'),$('page'),true) || !$('page').clientHeight) {
      Selah.reader.open(ref,version)
    }
  }
  $('backToBreaks').onclick = () => openBreak(plan.guided)
  $('finishLine').onclick = e => {
    const cmd = e.target.closest('[data-break]')?.dataset.break
    if (busy) return
    if (cmd === 'full' && current) openReader(place.marked($('scripture')) ? place.saved.ref : current.id)
    if (cmd === 'continue') paintPassage()
    if (cmd === 'mark') choose(41)
    if (cmd === 'again' && !current) {
      if (plan.guided) plan.scene = 0
      else plan.positions[plan.book] = 0
      storePlan()
      paintPassage()
    }
    if (cmd === 'read' && !readingDone) {
      undo = structuredClone(plan)
      if (!P.finish(plan,current,data)) return
      if (place.marked($('scripture'))) {
        undo.word = place.saved
        place.save(null)
      }
      put(scrollKey(current),0)
      readingDone = true
      storePlan()
      finishControls()
      progress()
      timerAction('done')
      show(temporary ? 'Progress is temporary on this device.' : 'Place saved. Keep reading or come back after your next game.')
    } else if (cmd === 'undo' && undo) {
      const {book,positions,selected,guided,scene} = undo
      Object.assign(plan, {book,positions,selected,guided,scene})
      if (undo.word && !place.saved) place.save(undo.word)
      storePlan()
      paintPassage()
    }
  }
  $('fontDown').onclick = () => { font = Math.max(17,font-1); put('selah.breaks.font',font); textSize() }
  $('fontUp').onclick = () => { font = Math.min(32,font+1); put('selah.breaks.font',font); textSize() }
  $('aboutBreaks').onclick = () => $('breakInfo').showModal()
  $('infoClose').onclick = () => $('breakInfo').close()
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || !active() || $('breakInfo').open || $('learn').open || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'Escape') drawer()
    if (e.key === 'b' && !e.target.matches('input,select,textarea')) {
      e.preventDefault()
      $('studyMode').click()
    }
  })

  // No game detection. Only an explicit opt-in can produce an OS notification.
  let clock = get(timerKey)||{}, seconds = -1, timerMode = '', alerted = 0, away = false
  let notify = get('selah.breaks.notify') === true
  if (!Number.isFinite(clock.due) && !Number.isFinite(clock.paused)) clock = {}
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
    const action = (cmd, name, css='timerBtn') => button(cmd,name,css)
    $('timerControls').innerHTML = mode === 'off'
      ? '<label for="minutes">Every <input id="minutes" type="number" inputmode="numeric" min="1" max="240" step="1" value="'+plan.interval+'" required> min</label>'+
        (native || window.Notification ? '<label class="check"><input id="alert" type="checkbox" '+(notify?'checked':'')+'> Show a desktop alert</label>' : '')+
        action('start','Turn on reminders','startBtn')
      : '<div class="timerActions">'+(mode === 'due' ? action('snooze','Snooze 5 min') : mode === 'paused' ? action('resume','Resume') : action('pause','Pause'))+action('stop','Turn off')+'</div>'
    $('timerHelp').hidden = mode === 'off'
    $('timerHelp').textContent = mode === 'due' ? 'Read when you’re ready. Mark as read to restart the timer.' :
      mode === 'paused' ? 'Resume when you’re ready.' :
      mode === 'running' ? 'Every '+plan.interval+' min. '+(notify && (native || window.Notification?.permission === 'granted') ? 'Desktop notifications on.' : 'Quiet mode. Reminders stay here.') :
      ''
    title()
  }
  function tick() {
    const value = P.clock(clock,'status',Date.now())
    displayTimer(value)
    if (value === 0 && alerted !== clock.due) {
      alerted = clock.due
      if (readingDone && !document.hasFocus()) paintPassage()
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
      storePlan()
      if (notify && !native && window.Notification?.permission === 'default') {
        try { Notification.requestPermission().then(()=>{ timerMode = ''; tick() }).catch(()=>{}) } catch {}
      }
    }
    if (native && seconds === 0) window.chrome.webview.postMessage('cancel')
    clock = P.clock(clock,action,Date.now(),plan.interval)
    put(timerKey,clock)
    tick()
  }
  $('timerControls').onclick = event => {
    const action = event.target.closest('[data-break]')?.dataset.break
    if (action) timerAction(action)
  }
  $('timerControls').onkeydown = e => {
    if (e.target.id === 'minutes' && e.key === 'Enter') timerAction('start')
  }
  window.addEventListener('storage', e => {
    if (e.key === planKey) {
      plan = P.restore(get(planKey))
      expanded = plan.guided ? -1 : P.groupOf(plan.book).id
      if (seconds === -1) timerMode = ''
      paintPassage()
    }
    if (e.key === timerKey) { clock = get(timerKey)||{}; tick() }
  })
  function returnToReader() {
    if (away && readingDone && active() && !$('breakInfo').open && !$('learn').open) paintPassage()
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
  if (active() && get('selah.fullReader') === true && place.saved) {
    Selah.reader.open(place.saved.ref,place.saved.version)
  }
  syncModes()
  if (active()) paintPassage()
  tick()
  setInterval(tick,1000)
})()
