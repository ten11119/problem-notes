'use strict';
function paint(){
  document.title=state.name+'｜問題ノート';
  $('project-name').textContent=state.name;
  $('project-name').title=state.name;
  const populated=state.nodes.length>0;
  $('add-root').hidden=!populated||notebook!==notesDB;
  $('search').closest('label').hidden=!populated;
  $('content').innerHTML=populated?'<div id="outline"></div>':'<section class="first-problem">'+entry(null)+'</section>';
  if(populated)redrawOutline();
  $('undo').disabled=!state.canUndo;
  $('redo').disabled=!state.canRedo;
  document.querySelector('.under').hidden=false;
  $('save').innerHTML=icon('check')+(state.rev?'このブラウザに保存済み':'このブラウザに保存');
}
function flash(text){
  clearTimeout(timer);$('toast').textContent=text;$('toast').hidden=false;
  timer=setTimeout(()=>$('toast').hidden=true,2600);
}
function showError(error){
  const el=$(panel.open?'panel-error':'message');
  el.textContent=error.message||'保存できませんでした。空き容量を確認してください。';
  if(error.status===409){
    const b=document.createElement('button');
    b.type='button';b.textContent='最新の状態を表示';b.onclick=()=>location.reload();el.append(' ',b);
  }
  el.hidden=false;el.scrollIntoView({block:'nearest'});
}
async function mutate(nodes,after,method='state'){
  if(busy)return;

  busy=true;
  $('message').hidden=$('panel-error').hidden=true;
  $('save').textContent='保存中…';
  try{
    const next=await notebook.request(method,nodes?{rev:state.rev,nodes:outlineRules.organize(nodes)}:{rev:state.rev});
    setState(next);

    if(panel.open)panel.close();
    paint();
    if(after)after();
  }catch(error){
    $('save').textContent='保存できませんでした';
    showError(error);
  }finally{busy=false}
}
function dialog(title,body,auto){
  $('panel-title').textContent=title;
  $('panel-content').innerHTML=body;
  $('panel-error').hidden=true;
  if(!panel.open)panel.showModal();
  panel.scrollTop=0;
  if(auto)$(auto)?.focus();
}
function newProblem(){
  dialog('新しい問題',`<form data-add="">
    <label>問題名<input required id="new-title" autocomplete="off" data-draft="draft:root" maxlength="500" placeholder="問題を一つ入力" value="${esc(read('draft:root'))}"></label>
    <div class="actions"><button class="soft" type="button" data-action="close">キャンセル</button><button class="solid" type="submit">問題を作る</button></div>
  </form>`,'new-title');
}
function branchIds(id){
  return new Set([id,...orderedNodes(id).map(([child])=>child.id)]);
}
function edit(n,memo=false){
  const exclude=branchIds(n.id);
  const siblings=kids(n.parent),index=siblings.indexOf(n);
  dialog('問題の編集',`<form id="edit" data-id="${n.id}">
    <label>問題名<input id="title" value="${esc(n.title)}" maxlength="500" required autocomplete="off"></label>
    <label>メモ<textarea rows="4" id="memo" maxlength="10000" placeholder="分かったことや、次に見るところ">${esc(n.note)}</textarea></label>
    <label>上の問題<select id="parent">
      <option value="">どの問題にも属さない</option>
      ${orderedNodes().filter(([a])=>!exclude.has(a.id)).map(([a,d])=>`<option value="${a.id}" ${a.id===n.parent?'selected':''}>${'　'.repeat(Math.min(8,d))}${esc(a.title)}</option>`).join('')}
    </select></label>
    <div class="move"><span>同じ階層での順番</span>
      <button type="button" class="soft" data-step="-1" ${index===0?'disabled':''}>${icon('moveUp')}上へ</button>
      <span hidden id="order" data-index="${index}"></span>
      <button type="button" class="soft" data-step="1" ${index===siblings.length-1?'disabled':''}>${icon('moveDown')}下へ</button>
    </div>
    <div class="actions">
      <button type="button" class="remove" data-action="delete" data-id="${n.id}">${icon('trash')}削除</button>
      <button type="button" data-action="close" class="soft">キャンセル</button>
      <button class="solid" type="submit">保存</button>
    </div>
  </form>`,memo?'memo':'title');
}
// Dragging and editing the parent both append the entire branch in one undo step.
function moveBranch(n,parent){
  if(!n||busy||parent===n.parent||(parent!==null&&!get(parent)))return;
  const branch=branchIds(n.id);
  if(branch.has(parent))return;
  const unplaced=({position,...row})=>row;
  const nodes=state.nodes.filter(row=>row.id!==n.id)
    .map(row=>branch.has(row.id)?unplaced(row):row);
  nodes.push({...unplaced(n),parent});
  mutate(nodes,()=>{reveal(n.id);flash('移動しました')});
}
function applyEdit(id){
  const n=get(id),title=$('title').value.trim(),note=$('memo').value.trim(),parent=$('parent').value||null;
  if(!title){$('title').focus();return}
  const changed={...n,title,note};
  if(parent!==n.parent)return moveBranch(changed,parent);
  const index=Number($('order').dataset.index);
  if(title===n.title&&index===kids(parent).indexOf(n)){
    if(note===n.note)panel.close();
    else mutate(state.nodes.map(row=>row===n?changed:row));
    return;
  }
  const nodes=state.nodes.filter(a=>a.id!==id);
  const before=kids(parent).filter(a=>a.id!==id)[index];
  nodes.splice(before?nodes.indexOf(before):nodes.length,0,changed);
  mutate(nodes,()=>{reveal(id);flash('保存しました')});
}
function confirmDelete(n){
  const count=orderedNodes(n.id).length;
  dialog('問題を削除しますか？',`<div class="excerpt">${esc(n.title)}</div>
    <p>${count?'下にある'+count+'件の問題とメモも削除します。':''}削除後に「元に戻す」で取り消せます。</p>
    <div class="actions"><button class="soft" data-action="close" id="keep">キャンセル</button>
    <button class="danger" data-action="remove" data-id="${n.id}">削除する</button></div>`,'keep');
}
function help(){
  dialog('使い方',`<ol class="guide">
    <li>円を押すと「メモ」「分岐」「編集」が表示されます。枝のある円は同時に開閉します。</li>
    <li>どの円にも「分岐」で枝を何本でも追加できます。</li>
    <li>円を別の円にドラッグして離すと、その下に枝ごと移動します。余白で離すか Esc キーで中止できます。</li>
    <li>「編集」か円の右クリックで、項目名、親、並び順を変更できます。削除もここからです。</li>
  </ol>`);
}
