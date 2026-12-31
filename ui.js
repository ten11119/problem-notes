'use strict';
const notebook=typeof sourceNotebook==='undefined'?notesDB:sourceNotebook;
const $=id=>document.getElementById(id);
const paths={
  split:'M6 5v12q0 2 2 2h10M6 6q0 4 4 4h8M15 7l3 3-3 3M15 16l3 3-3 3M4 2h4v4H4z',
  tree:'M9 3h6v5H9zM2 16h6v5H2zM16 16h6v5h-6zM12 8v4M5 16v-4h14v4',
  help:'M9 9a3 3 0 1 1 5 2.2C13 12 12 12 12 14M12 17h.01M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  undo:'M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12H9',redo:'M16 4l5 5-5 5M21 9H10a6 6 0 0 0 0 12h5',
  plus:'M5 12h14M12 5v14',check:'m4 12 5 5L20 6',x:'M6 6l12 12M6 18 18 6',down:'m6 9 6 6 6-6',
  arrow:'m9 6 6 6-6 6',back:'m14 5-7 7 7 7',
  edit:'M15 5l4 4M4 20l4-.9L21 6a2.84 2.84 0 0 0-4-4L4 15zM13 20h8',
  more:'M5 12h.1M12 12h.1M19 12h.1',memo:'M5 3h14v13l-5 5H5zM14 21v-5h5M8 8h8M8 12h6',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7',
  moveUp:'M12 20V4m-7 7 7-7 7 7',moveDown:'M12 4v16m-7-7 7 7 7-7',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l6 6',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5'
};
const icon=key=>`<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="${key==='more'?3.5:1.8}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`;
for(const el of document.querySelectorAll('[data-icon]'))el.innerHTML=icon(el.dataset.icon);
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
// Local drafts refer to a specific node, never to a display preference.
const storageKey=key=>'notes:project:'+notesDB.projectKey+':'+key;
const read=(key,fallback='')=>{try{return localStorage.getItem(storageKey(key))??fallback}catch{return fallback}};
function remember(key,value){
  try{if(value)localStorage.setItem(storageKey(key),value);else localStorage.removeItem(storageKey(key))}catch{}
}
let state,byId,groups,dependencies,busy=false,search='',timer;
const panel=$('panel');
const kids=id=>groups.get(id)??[];
const get=id=>byId.get(id);
function orderedNodes(root=null){
  const stack=kids(root).slice().reverse().map(n=>[n,0]), result=[];
  while(stack.length){
    const [n,depth]=stack.pop();
    result.push([n,depth]);
    for(let i=kids(n.id).length-1;i>=0;i--)stack.push([kids(n.id)[i],depth+1]);
  }
  return result;
}
function setState(next){
  state={...next,nodes:outlineRules.organize(next.nodes)};
  dependencies=notesDB.dependencies(state.nodes);
  byId=new Map(state.nodes.map(n=>[n.id,n]));
  groups=new Map();
  for(const n of state.nodes){
    if(!groups.has(n.parent))groups.set(n.parent,[]);
    groups.get(n.parent).push(n);
  }
}
function trail(id){
  const path=[];
  for(let n=get(id);n;n=get(n.parent))path.unshift(n);
  return path;
}
const ctrl=(action,id,key,label)=>`<button class="icon" data-action="${action}" data-id="${id}" aria-label="${esc(label)}" title="${esc(label)}">${icon(key)}</button>`;
function entry(parent){
  const first=!parent, key='draft:'+(parent||'root');
  return `<form class="entry" data-add="${parent||''}">
    <input id="${first?'first':'child'}-title" type="text" data-draft="${key}" maxlength="500" required autocomplete="off" value="${esc(read(key))}"
      placeholder="${first?'例　研究会の発表を準備する':'項目名を入力'}" aria-label="${first?'最初の問題':'下位項目'}">
    <button class="solid" type="submit">${icon('plus')}${first?'問題を作る':'追加'}</button>
  </form>`;
}
