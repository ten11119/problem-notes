
async function backup(){
  dialog('書き出し・復元',`<p>「${esc(state.name)}」の問題とメモだけが対象です。別のプロジェクトとして読み込むには一覧の「読み込む」を使います。</p>
    <div class="files">
      <button class="solid" data-action="json">${icon('download')}バックアップを保存（JSON）</button>
      <button class="soft" data-action="markdown">テキストで書き出す（Markdown）</button>
      <button class="soft" data-action="import">バックアップから復元</button>
    </div>`);
  if(notesDB.projectKey!==notesDB.proposalId)return;
  const files=$('panel-content').querySelector('.files');
  try{
    const prior=await notesDB.proposalArchive();
    if(!prior||!files.isConnected)return;
    const history=document.createElement('button');
    history.className='soft';history.textContent='統合前の履歴を保存（JSON）';
    history.onclick=()=>{
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([JSON.stringify(prior,null,2)],{type:'application/json'}));
      a.download='統合前の履歴.json';
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    };
    files.append(history);
  }catch(e){showError(e)}
}
function download(format){
  const json=format==='json';
  const content=json?JSON.stringify({format:'problem-notes-v1',projectName:state.name,nodes:state.nodes},null,2):
    orderedNodes().map(([n,depth])=>{
      const pad='  '.repeat(depth);
      const needs=(n.requires||[]).map(id=>'\n'+pad+'  > 前提　'+trail(id).map(t=>t.title).join(' › ')).join('');
      return pad+'- '+n.title+needs+(n.note?'\n'+n.note.split('\n').map(t=>pad+'  > '+t).join('\n'):'');
    }).join('\n');
  const name='問題ノート-'+state.name.replace(/[^a-zA-Z0-9_一-龯ぁ-んァ-ンー-]/gu,'_').slice(0,50)+'-'+new Date().toLocaleDateString('sv-SE')+(json?'.json':'.md');
  function save(){
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([content],{type:json?'application/json':'text/markdown;charset=utf-8'}));
    a.download=name;
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  // On a phone the share sheet hands the file to AirDrop or the Files app.
  const file=new File([content],name,{type:json?'application/json':'text/markdown'});
  if(matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[file]})){
    navigator.share({files:[file]}).catch(e=>{if(e.name!=='AbortError')save()});
  }else save();
}
$('import').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  try{
    const data=JSON.parse(await file.text());
    if(data.format!=='problem-notes-v1'||!Array.isArray(data.nodes))throw new Error();
    notesDB.validate(data.nodes);
    if(!data.projectName&&data.nodes.filter(n=>n.parent===null).length>1)throw new Error('複数の問題を含む旧形式のファイルは、プロジェクト一覧の「読み込む」で分けてください。');
    dialog('プロジェクトの復元',`<p>「${esc(state.name)}」の${state.nodes.length}件を「${esc(file.name)}」の${data.nodes.length}件で置き換えます。復元後に「元に戻す」で取り消せます。</p>
      <div class="actions"><button class="soft" data-action="close" id="keep">キャンセル</button>
      <button class="solid" id="restore">復元する</button></div>`,'keep');
    $('restore').onclick=()=>mutate(data.nodes,()=>{reveal();flash('復元しました')});
  }catch(e){showError(e.message?.startsWith('複数')?e:new Error('問題ノートから書き出したJSONファイルを選んでください。'))}
};
function handleAction(action,id){
  const n=get(id);
  switch(action){
    case 'close': panel.close();break;
    case 'edit': case 'memo': edit(n,action==='memo');break;
    case 'delete': confirmDelete(n);break;
    case 'remove': {
      const gone=new Set([id,...orderedNodes(id).map(([a])=>a.id)]);
      mutate(notesDB.withoutNodes(state.nodes,gone),()=>{for(const key of gone)remember('draft:'+key,'');flash('削除しました')});break;
    }
    case 'map-add': addChild(n?.id??null);break;
    case 'prereqs': Needs.edit(n);break;
    case 'backup': backup();break;
    case 'import': $('import').click();break;
    case 'json': case 'markdown': download(action);break;
  }
}
document.addEventListener('click',e=>{
  const btn=e.target.closest('button');
  if(!btn||busy)return;
  if(btn.dataset.action==='projects'){location.assign('./index.html');return}
  if(!state)return;
  const d=btn.dataset;
  if(d.open){showNote(d.open);return}
  if(d.action){handleAction(d.action,d.id);return}
  if(d.step){
    const pos=Number($('order').dataset.index)+Number(d.step);
    const len=kids(get($('edit').dataset.id).parent).length;
    $('order').dataset.index=pos;
    for(const b of document.querySelectorAll('[data-step]'))b.disabled=Number(b.dataset.step)>0?pos===len-1:pos===0;
    return;
  }
  switch(btn.id){
    case 'undo':case 'redo':mutate(null,null,btn.id);break;
    case 'help':help();break;
    case 'backup':backup();break;
    case 'add-root':newProblem();break;
  }
});
document.addEventListener('input',e=>{
  const input=e.target;
  if(input.dataset.draft)remember(input.dataset.draft,input.value);
  if(input.id==='search'){search=input.value;redrawOutline()}
});
document.addEventListener('change',e=>{
  const s=e.target;
  if(s.id==='parent'){
    const n=get($('edit').dataset.id);
    document.querySelector('.move').hidden=n.parent!==(s.value||null);
  }
});
document.addEventListener('submit',e=>{
  e.preventDefault();
  const form=e.target;
  if(busy)return;
  if(form.id==='note-form'){saveNote(form);return}
  if(form.id==='edit'){applyEdit(form.dataset.id);return}
  const parent=form.dataset.add||null, input=form.querySelector('input'),title=input.value.trim();
  if(!title){input.focus();return}
  const id=crypto.randomUUID();
  const nodes=state.nodes.concat({id,parent,title,note:'',status:'split'});
  mutate(nodes,()=>{
    remember(input.dataset.draft,'');
    reveal(id);
  });
});
document.addEventListener('keydown',e=>{
  if(e.isComposing||e.keyCode===229||panel.open||!state||busy)return;
  const editing=e.target.matches('input,textarea,select');
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'&&(!editing||!e.target.value)){
    e.preventDefault();$(e.shiftKey?'redo':'undo').click();
  }
});
async function refresh(initial=false){
  if(busy||panel.open)return;
  try{
    const next=await notebook.request('state');
    if(busy||panel.open||(state&&next.rev<=state.rev))return;
    if(initial&&notebook===notesDB&&next.nodes.length===1&&await notesDB.blankDemo(next.project,next.name)){
      location.replace('./Lattice-DEMO-Sources.html');return;
    }
    setState(next);

    paint();$('message').hidden=true;
    if(initial)$('first-title')?.focus();
  }catch(error){if(!state)$('content').textContent='';showError(error)}
}
window.addEventListener('focus',()=>refresh());
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
async function boot(){
  try{
    const id=notesDB.projectKey;
    if(id==='demo-root'||(notebook===notesDB&&id==='demo-sources')){
      location.replace('./Lattice-DEMO-Sources.html');return;
    }
    if(notebook.init)await notebook.init();
    if(!notesDB.projectKey){location.replace('./index.html');return}
    await refresh(true);
  }catch(error){showError(error)}
}
boot();
