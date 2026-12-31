'use strict';

// Notes stay in IndexedDB. Opening and closing branches only updates the current drawing.
const noteColors=[['red','赤'],['default','デフォルト'],['green','緑'],['yellow','黄色']];
function showNote(id){
  const n=get(id);
  if(id&&!n)return;
  const value=n?n.note:read('hub-note');
  const selected=n?(n.color||'default'):read('hub-color','default');
  const colors=noteColors.map(([color,label])=>
    `<label title="${label}" data-color="${color}"><input type="radio" name="color" aria-label="${label}"
      value="${color}" ${selected===color?'checked':''}></label>`).join('');
  dialog(n?.title||state.name,`<form id="note-form" data-id="${esc(id||'')}">
    <textarea id="memo" rows="7" aria-label="メモ" placeholder="メモ" maxlength="10000">${esc(value)}</textarea>
    <div class="actions">
      <div class="note-colors" role="radiogroup" aria-label="円の色">${colors}</div>
      <button class="solid" type="submit">保存</button>
    </div>
  </form>`,'memo');
}
function saveNote(form){
  const id=form.dataset.id,n=get(id),note=$('memo').value;
  const color=form.elements.namedItem('color').value||'default';
  if(!id){
    remember('hub-note',note);remember('hub-color',color==='default'?'':color);
    panel.close();redrawOutline();return;
  }
  if(!n||n.note===note&&(n.color||'default')===color){panel.close();return}
  const next={...n,note};
  if(color==='default')delete next.color;
  else next.color=color;
  mutate(state.nodes.map(row=>row===n?next:row));
}
function addChild(id){
  if(id&&!get(id))return;
  dialog('分岐',entry(id),id?'child-title':'first-title');
}

function redrawOutline(focus){
  const query=search.trim().normalize('NFKC').toLowerCase();
  let rows=state.nodes;
  if(query){
    const keep=new Set();
    for(const [n] of orderedNodes().reverse()){
      if((n.title+' '+n.note).normalize('NFKC').toLowerCase().includes(query))keep.add(n.id);
      if(keep.has(n.id))keep.add(n.parent);
    }
    rows=rows.filter(n=>keep.has(n.id));
  }
  RadialTree.render($('outline'),rows,{open:showNote,branch:addChild,query:!!query,
    reveal:focus?trail(focus).slice(0,-1).map(n=>n.id):null,focus});
}
function reveal(id){
  search='';
  if($('search'))$('search').value='';
  if($('outline'))redrawOutline(id);
}

