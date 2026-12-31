'use strict';
const $=id=>document.getElementById(id);
const panel=$('panel');
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+({
  trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  edit:'M4 20l4-.8L20 7a2.5 2.5 0 0 0-3.5-3.5L4.7 16zM14 6l4 4',
  plus:'M5 12h14M12 5v14',x:'M6 6l12 12M6 18 18 6',
  upload:'M12 16V3M7 8l5-5 5 5M4 15v5h16v-5'
})[k]+'"/></svg>';
for(const el of document.querySelectorAll('[data-icon]'))el.innerHTML=icon(el.dataset.icon);
let projects=[],busy=false;
function dialog(title,body,auto){
  $('panel-title').textContent=title;
  $('panel-content').innerHTML=body;
  $('panel-error').hidden=true;
  if(!panel.open)panel.showModal();
  panel.scrollTop=0;
  if(auto)$(auto)?.focus();
}
function problem(error){
  const el=$(panel.open?'panel-error':'message');
  el.hidden=false;el.textContent=error.message;
}
function projectUrl(id){
  if(id===notesDB.proposalId||id===notesDB.formerId)return './project.html';
  if(id==='demo-sources')return './Lattice-DEMO-Sources.html';
  if(id.startsWith('demo-sources-copy-'))return './Lattice-DEMO-Sources.html?project='+encodeURIComponent(id);
  return './project.html?project='+encodeURIComponent(id);
}
function linkProject(p){
  const trash=notesDB.canDelete(p)?
    `<button type="button" class="icon trash" data-delete="${esc(p.id)}" aria-label="${esc(p.name)}を削除" title="プロジェクトを削除">${icon('trash')}</button>`:'';
  return `<article class="book">
    <a class="visit" href="${projectUrl(p.id)}" data-project="${esc(p.id)}">
      <span class="jacket" aria-hidden="true"><canvas data-cover="${esc(p.id)}"></canvas></span>
      <h2>${esc(p.name)}</h2>
    </a>
    ${p.unsaved?'':`<div class="project-actions">
      <button type="button" class="icon pen" data-rename="${esc(p.id)}" aria-label="${esc(p.name)}の名前を変更" title="名前を変更">${icon('edit')}</button>
      ${trash}
    </div>`}
  </article>`;
}
async function render(){
  if(panel.open)return;
  try{
    projects=await notesDB.list();
    $('message').hidden=true;
    // The public phone edition carries no notebook of its own.
    const seeded=document.documentElement.dataset.seed!=='none';
    if(seeded&&!projects.some(p=>p.id==='demo-sources')){
      projects.push({id:'demo-sources',name:'Lattice DEMO',question:'',unsaved:true});
    }
    const library=$('library');
    library.innerHTML=projects.map(linkProject).join('')||
      '<div class="empty"><p>プロジェクトはまだありません。<br>右上の「読み込む」（↑のボタン）でバックアップ（JSON）を選ぶか、「新規プロジェクト」で作ります。</p></div>';
    covers(library);
  }catch(e){problem(e)}
}
async function save(action){
  if(busy)return;
  busy=true;
  try{await action()}catch(error){problem(error)}finally{busy=false}
}
function createProject(name,nodes){
  return save(async()=>{const p=await notesDB.create(name,nodes);location.assign(projectUrl(p.id))});
}
function form(p){
  const title=p?'プロジェクト名を変更':'新しいプロジェクト';
  dialog(title,`<form id="project-form"><label>プロジェクト名<input id="pname" required autocomplete="off" maxlength="500" value="${esc(p?.name||'')}" placeholder="研究テーマを入力"></label>
  ${p?'':'<label>最初の問題（任意）<input id="question" autocomplete="off" maxlength="500" placeholder="何を明らかにしたいですか？"></label>'}
  <div class="actions"><button type="button" class="soft" data-action="close">キャンセル</button><button type="submit" class="solid">${p?'保存':'作成'}</button></div></form>`,'pname');
  $('project-form').onsubmit=e=>{
    e.preventDefault();
    const title=$('pname').value.trim();
    if(!title){$('pname').focus();return}
    if(p)return save(async()=>{await notesDB.rename(p.id,title);panel.close();await render()});
    const q=$('question').value.trim();
    createProject(title,q?[{id:crypto.randomUUID(),title:q,note:'',parent:null,status:'split'}]:[]);
  };
}
function confirmProjectDelete(p){
  if(!notesDB.canDelete(p))return;
  dialog('プロジェクトを削除しますか？',`
    <p>「${esc(p.name)}」の項目、メモ、編集履歴をすべて削除します。この操作は取り消せません。</p>
    <div class="actions">
      <button type="button" class="soft" data-action="close" id="keep-project">キャンセル</button>
      <button type="button" class="danger" id="delete-project">削除する</button>
    </div>`,'keep-project');
  $('delete-project').onclick=()=>save(async()=>{
    try{
      await notesDB.deleteProject(p.id,p.rev);
    }catch(error){
      if(error.status===409){panel.close();await render()}
      throw error;
    }
    panel.close();await render();
  });
}
$('add-project').onclick=()=>form();
document.addEventListener('click',e=>{
  const btn=e.target.closest('button');if(!btn||busy)return;
  if(btn.dataset.action==='close')panel.close();
  if(btn.dataset.delete)confirmProjectDelete(projects.find(p=>p.id===btn.dataset.delete));
  if(btn.dataset.rename)form(projects.find(p=>p.id===btn.dataset.rename));
});
$('load-json').onclick=()=>$('import').click();
$('import').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  try{
    const data=JSON.parse(await file.text());
    if(data.format!=='problem-notes-v1'||!data.nodes?.length)throw new Error();
    const nodes=notesDB.validate(data.nodes);
    const packs=typeof data.projectName==='string'&&data.projectName.trim()?
      [{name:data.projectName.trim(),nodes}]:notesDB.separate(nodes).map(g=>({name:g.root.title,nodes:g.nodes}));
    dialog('プロジェクトとして読み込む',`<p>「${esc(file.name)}」から ${packs.length} 件のプロジェクトを新しく作ります。既存のプロジェクトは残ります。</p>
      <div class="actions"><button class="soft" data-action="close" id="cancel">キャンセル</button><button class="solid" id="import-now">読み込む</button></div>`,'cancel');
    $('import-now').onclick=()=>save(async()=>{
      for(const p of packs)await notesDB.create(p.name.slice(0,500),p.nodes,
        data.projectType==='demo-sources'&&p.nodes.some(n=>n.id==='ws-root')?'demo-sources-copy-'+crypto.randomUUID():undefined);
      panel.close();await render();
    });
  }catch{problem(new Error('問題ノートから書き出した、問題を含むJSONを選んでください。'))}
};
window.addEventListener('focus',render);
window.addEventListener('pageshow',e=>{if(e.persisted)render()});
render();
