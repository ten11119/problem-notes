'use strict';

// A requirement on a card is a link from its prerequisite to that card.
// Selection only changes the view. Saving the checklist is one undoable edit.
const Needs=(()=>{
  paths.link='M9 15l6-6M10 7l2-2a5 5 0 1 1 7 7l-2 2M14 17l-2 2a5 5 0 0 1-7-7l2-2';
  function button(n,caption=''){
    const label='「'+n.title+'」の前提を設定';
    return `<button class="icon need-button ${n.requires?.length?'has-needs':''}" data-action="prereqs" data-id="${n.id}"
      title="${esc(label)}" aria-label="${esc(label)}">${icon('link')}${caption}</button>`;
  }
  function detail(n){
    const needed=[...dependencies.prerequisites(n.id)];
    return `<section class="need-detail">
      <div>${button(n,'前提を設定')}</div>
      ${needed.length?`<small>この問題や枝に必要な前提</small>${needed.map(id=>
        `<button data-open="${id}">${esc(get(id).title)}${icon('arrow')}</button>`
      ).join('')}`:''}</section>`;
  }
  function edit(n){
    if(!n)return;
    const direct=new Set(n.requires||[]);
    const exclude=new Set([...trail(n.id).map(p=>p.id),...orderedNodes(n.id).map(([c])=>c.id)]);
    const choices=orderedNodes().filter(([p])=>!exclude.has(p.id));
    const rows=choices.map(([p,depth])=>{
      const path=trail(p.id).slice(0,-1).map(a=>a.title).join(' › ');
      return `<label class="need-option" title="${esc(path)}"><input type="checkbox" value="${p.id}" ${direct.has(p.id)?'checked':''}>
        <span>${depth?`<small>${esc(path)}</small>`:''}${esc(p.title)}</span>
        </label>`;
    });
    const other=[...dependencies.prerequisites(n.id)].filter(id=>!direct.has(id));
    dialog('前提を設定',`<div id="need-editor">
        <div class="excerpt">${esc(n.title)}</div>
        <p>この問題より先に済ませるものを選びます。${kids(n.id).length?'ここで選ぶ前提は下の枝すべてに適用されます。':''}</p>
        ${choices.length?`<input type="search" id="need-search" autocomplete="off" placeholder="問題を検索" aria-label="前提の候補を検索">
        <div class="need-options">${rows.join('')}<small id="need-empty" hidden>該当する問題はありません。</small></div>`:
        '<p>選べる問題がありません。同じプロジェクトに、自分やその親子以外の問題を追加してください。</p>'}
        ${other.length?`<details><summary>ほかのカードからつながる前提</summary>
            ${other.map(id=>`<div>${esc(get(id).title)}</div>`).join('')}</details>`:''}
        <div class="actions"><button class="soft" data-action="close">キャンセル</button>
          <button id="save-prereqs" class="solid" ${choices.length?'':'disabled'}>保存</button></div>
      </div>`,choices.length>8?'need-search':'');
    const options=[...panel.querySelectorAll('.need-option')];
    const selected=()=>[...panel.querySelectorAll('.need-option input:checked')].map(c=>c.value);
    function update(){
      const q=($('need-search')?.value||'').trim().toLowerCase();
      options.forEach(row=>row.hidden=!row.textContent.toLowerCase().includes(q));
      if($('need-empty'))$('need-empty').hidden=options.some(row=>!row.hidden);
      $('panel-error').hidden=true;
    }
    $('need-editor').oninput=update;
    update();
    $('save-prereqs').onclick=()=>{
      if(busy)return;
      const ids=selected();
      if(ids.length===direct.size&&ids.every(id=>direct.has(id))){panel.close();return}
      const changed={...n};
      if(ids.length)changed.requires=ids;
      else delete changed.requires;
      const next=state.nodes.map(item=>item===n?changed:item);
      try{notesDB.validate(next)}catch(e){showError(e);return}
      mutate(next,()=>{

        flash(ids.length?'前提を保存しました':'直接の前提を外しました');
      });
    };
  }

  return {detail,edit};
})();
