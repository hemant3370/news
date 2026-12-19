const $ = selector => document.querySelector(selector)
const main = $('main')
const dialog = $('dialog')
const home = 'Top Stories'
let current = home, sections = {}, all = [], visible = [], limit = 15
let saved = []
try {
  saved = JSON.parse(localStorage.getItem('saved') || '[]').filter(a =>
    ['www.bbc.co.uk','www.bbc.com','xkcd.com','www.smbc-comics.com','www.buttersafe.com']
      .some(host => a.url.startsWith('https://'+host+'/')))
  document.body.classList.toggle('night', localStorage.getItem('night') === 'true')
} catch {}
const escapeHTML = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const time = date => new Date(date).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})
const day = date => new Date(date).toLocaleDateString('en-US',{month:'short',day:'numeric'})
function age(date) {
  const minutes = Math.floor((Date.now()-Date.parse(date))/60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return minutes+'m ago'
  return minutes < 1440 ? Math.floor(minutes/60)+'h ago' : day(date)
}
function isSaved(article) {
  return saved.some(a => a.url === article.url)
}
function bookmark(article) {
  const marked = isSaved(article)
  return `<button class="mark" aria-label="${marked?'Remove saved story':'Save story'}" aria-pressed="${marked}"><svg><use href="#bookmark"/></svg></button>`
}
function photo(a, large) {
  if (!a.image) return ''
  const url = a.image.replace('/standard/240/', large?'/standard/1024/':'/standard/480/')
  return `<img class="${a.section==='Comics'?'strip':''}" alt="${a.section==='Comics'?escapeHTML(a.title):''}" loading="${large?'eager':'lazy'}" src="${escapeHTML(url)}" data-original="${escapeHTML(a.image)}">`
}
document.addEventListener('error', e => {
  const img = e.target
  if (!(img instanceof HTMLImageElement)) return
  if (img.src === img.dataset.original) img.remove()
  else img.src = img.dataset.original
}, true)

function card(a, type='') {
  const brief = type === 'brief'
  return `<article class="${type}" data-id="${visible.indexOf(a)}">
    ${brief?'':photo(a,type==='lead')}
    <div class="meta">${brief?age(a.date):escapeHTML(a.section)} ${bookmark(a)}</div>
    <h2><button class="open">${escapeHTML(a.title)}</button></h2>
    ${type==='lead' ? '<p>'+escapeHTML(a.summary)+'</p>':''}
    ${brief?'':`<small>${escapeHTML(a.source)} &nbsp; · &nbsp; ${age(a.date)}</small>`}
  </article>`
}
let series = 'All'
function comicPage() {
  const names = [...new Set(sections.Comics.map(a=>a.source))]
  if (series !== 'All') visible = visible.filter(a=>a.source===series)
  return `<div class="comics"><h1>The Funny Pages</h1>
    <div class="series">${['All',...names].map(name=>`<button aria-pressed="${series===name}">${escapeHTML(name)}</button>`).join('')}</div>
    ${visible.map((a,i)=>`<article data-id="${i}">
      <div class="meta">${escapeHTML(a.source)} · ${day(a.date)} ${bookmark(a)}</div>
      <h2><a target="_blank" rel="noopener noreferrer" href="${escapeHTML(a.url)}">${escapeHTML(a.title)} ↗</a></h2>
      ${photo(a,false)}
      ${a.summary?'<p>'+escapeHTML(a.summary)+'</p>':''}
    </article>`).join('')}</div>`
}
function render() {
  const searching = current === 'Search'
  $('#find').hidden = !searching
  $('#saved').setAttribute('aria-pressed',current === 'Saved')
  for (const button of $('nav').children) button.setAttribute('aria-current',button.textContent === current)
  const query = $('input').value.trim().toLowerCase()
  visible = searching ? all.filter(a => [a.title,a.summary,a.section,a.source].join(' ').toLowerCase().includes(query))
    : current === 'Saved' ? saved : sections[current] || []
  if (current==='Comics' && visible.length) {
    main.innerHTML = comicPage()
    return
  }
  let html = ''
  let rest = visible
  if (sections[current] && visible.length >= 8) {
    const [lead,second,third] = visible
    const latest = (current===home ? all.filter(a=>a.section!=='Comics') : visible).filter(a => ![lead,second,third].some(b=>b.url===a.url))
      .sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).slice(0,5)
    rest = visible.slice(3).filter(a=>!latest.some(b=>a.url===b.url))
    visible = [...new Set([...visible,...latest])]
    html = `<div class="front">${card(lead,'lead')}<div class="pair">${card(second)}${card(third)}</div>
      <aside><h3>Latest News</h3>${latest.map(a=>card(a,'brief')).join('')}</aside></div>`
  }
  if (rest.length) {
    const label = searching ? visible.length+' results' : current==='Saved'?'Saved stories':html?'More stories':current
    html += `<h1>${label}</h1><div class="grid">${rest.slice(0,limit).map(a=>card(a)).join('')}</div>`
    if (rest.length > limit) html += '<button id="more">Show more stories ↓</button>'
  }
  main.innerHTML = html || (current==='Saved' ? '<h1>No saved stories yet</h1>Select the bookmark on a story to keep it in this browser.' : '<h1>No stories found</h1>Try another search.')
}
function select(section) {
  if (section==='Comics' || location.hash==='#comics')
    history.replaceState(null,'',section==='Comics'?'#comics':location.pathname)
  current = section
  limit = 15
  $('input').value = ''
  render()
  if (section==='Search') $('input').focus()
}
function openStory(a) {
  $('#story').innerHTML = `<article data-id="${visible.indexOf(a)}">
    <div class="meta">${escapeHTML(a.section)}</div><h1 id="headline">${escapeHTML(a.title)}</h1>
    <small>${escapeHTML(a.source)} · ${day(a.date)}, ${time(a.date)}</small>
    ${photo(a,true)}<p>${escapeHTML(a.summary)}</p>
    <div class="actions"><a href="${escapeHTML(a.url)}" target="_blank" rel="noopener noreferrer">Read on ${escapeHTML(a.source)} ↗</a>${bookmark(a)}</div></article>`
  dialog.showModal()
  dialog.scrollTop = 0
}
document.addEventListener('click', e => {
  const button = e.target.closest('button')
  if (!button) return
  if (button.closest('.series')) { series=button.textContent; render(); return }
  if (button.closest('nav')) select(button.textContent)
  if (button.id==='more') { limit+=15; render() }
  const article = button.closest('article')
  if (!article) return
  const a = visible[article.dataset.id]
  if (button.matches('.open')) openStory(a)
  if (button.matches('.mark')) {
    saved = isSaved(a) ? saved.filter(b=>b.url!==a.url) : [a,...saved]
    try { localStorage.setItem('saved',JSON.stringify(saved)) }
    catch { alert('Browser storage unavailable. Changes will only last for this visit.') }
    button.outerHTML = bookmark(a)
    if (!dialog.open) render()
  }
})
$('#dismiss').onclick = () => dialog.close()
dialog.onclose = render
dialog.onclick = e => { if (e.target===dialog) dialog.close() }
$('#search').onclick = () => select(current==='Search'?home:'Search')
$('#find button').onclick = () => select(home)
$('input').oninput = () => { limit=15; render() }
$('input').onkeydown = e => { if(e.key==='Escape') select(home) }
$('#saved').onclick = () => select(current==='Saved'?home:'Saved')
$('#theme').onclick = () => {
  const dark = document.body.classList.toggle('night')
  try { localStorage.setItem('night',dark) } catch {}
}
$('#today').textContent = new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'})
async function load() {
  try {
    const response = await fetch('edition.json',{cache:'no-cache'})
    if (!response.ok) throw Error()
    const edition = await response.json()
    sections = edition.sections
    const topics = new Map()
    for (const [name,items] of Object.entries(sections)) {
      if (name !== home) for (const a of items) topics.set(a.url,name)
    }
    const unique = new Map()
    for (const [name,items] of Object.entries(sections)) {
      for (const a of items) {
        a.section = name===home ? topics.get(a.url)||'Headlines' : name
        unique.set(a.url,a)
      }
    }
    all = [...unique.values()]
    $('#updated').textContent = 'Updated '+age(edition.updated)
    $('nav').innerHTML = Object.keys(sections).map(name=>`<button>${name}</button>`).join('')
    if (location.hash==='#comics' && sections.Comics) current='Comics'
    render()
    if (current==='Comics') $('nav').scrollLeft = $('nav').scrollWidth
  } catch {
    main.innerHTML = 'The edition could not load. <a href="./">Retry</a> or open Saved.'
  }
}
load()
