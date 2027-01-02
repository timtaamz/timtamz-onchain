const timtamzDomains={"main": "https://timtamz.vercel.app/", "devtools": "https://timtaamz-devtools.vercel.app/", "network": "https://timtamz-network.vercel.app/", "mint": "https://timtamz-mint.vercel.app/", "bounty": "https://timtamz-bounty-tracker.vercel.app/", "onchain": "/", "journal": "https://timtamz-journal.vercel.app/"};
(()=>{
const names=[["devtools","Devtools"],["network","Network Guide"],["mint","Mint Notes"],["bounty","Bounty Tracker"],["onchain","Onchain Detective"],["journal","Journal"]]
const active=document.body.dataset.book
const list=names.map(([key,title])=>'<a href="'+timtamzDomains[key]+'" '+(key===active?'aria-current="page"':'')+'>'+title+'</a>').join('')
const shelf=document.createElement('div')
shelf.id='notebookIndex'
shelf.innerHTML='<a class="indexLink" href="https://timtamz.vercel.app/explore/">Notebook index ↗</a><div>'+list+'</div><a class="indexHome" href="https://timtamz.vercel.app/">Timtamz ↗</a>'
document.body.append(shelf)
if(active==='devtools'){
 document.addEventListener('keydown',e=>{
 if(e.key!=='/'||e.metaKey||e.ctrlKey||e.altKey||e.target.closest('input,select,textarea,dialog,[contenteditable]')||document.querySelector('dialog[open]'))return
 e.preventDefault();document.getElementById('search')?.focus()
 })
}
if(active==='journal'){
 const bar=document.createElement('div');bar.id='readingLine';bar.setAttribute('aria-hidden','true');document.body.append(bar)
 const update=()=>bar.style.transform='scaleX('+Math.min(1,scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight))+')'
 addEventListener('scroll',update,{passive:true});addEventListener('resize',update);update()
}
})()