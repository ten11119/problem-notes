(() => {
  'use strict';

  const historyLimit = 100;
  const unavailable = '保存先を開けません。プライベートブラウズではない通常の画面で開き、サイトデータの保存を許可してください。';
  const invalid = '問題の形式を確認してください。項目名は500文字、メモは10,000文字までです。';
  const conflict = message => Object.assign(new Error(message), {status: 409});
  const nodeKeys = ['id', 'parent', 'title', 'note', 'status'];
  const coordinate = value => Number.isFinite(value) && Math.abs(value) <= 1e7;

  function validate(nodes) {
    if (!Array.isArray(nodes)) throw new Error(invalid);
    const parents = new Map();
    const snapshot = Array.from(nodes, node => {
      if (!node || typeof node !== 'object' || Array.isArray(node)) throw new Error(invalid);
      const keys = Object.keys(node);
      const colored = keys.includes('color');
      const placed = keys.includes('position');
      const linked = keys.includes('requires');
      if (keys.length !== nodeKeys.length + Number(placed) + Number(linked) + Number(colored) || !nodeKeys.every(k => keys.includes(k))) {
        throw new Error(invalid);
      }
      const {id, parent, title, note, status} = node;
      if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(id) || parents.has(id)
          || (parent !== null && typeof parent !== 'string')
          || typeof title !== 'string' || !title.trim() || title.length > 500
          || typeof note !== 'string' || note.length > 10000
          || !['split', 'ready', 'done'].includes(status)) throw new Error(invalid);
      parents.set(id, parent);
      const saved = {id, parent, title, note, status};
      if (colored) {
        if (!['red', 'green', 'yellow'].includes(node.color)) throw new Error(invalid);
        saved.color = node.color;
      }
      if (linked) {
        if (!Array.isArray(node.requires)) throw new Error('前提の一覧を確認してください。');
        saved.requires = [...node.requires];
      }
      if (placed) {
        const p = node.position;
        if (!p || typeof p !== 'object' || Array.isArray(p)
            || Object.keys(p).length !== 2 || !Object.hasOwn(p, 'x') || !Object.hasOwn(p, 'y')
            || !coordinate(p.x) || !coordinate(p.y)) throw new Error('全体図の位置情報を確認してください。');
        saved.position = {x: p.x, y: p.y};
      }
      return saved;
    });
    // Validate child-first imports as well as very deep outlines.
    const checked = new Set([null]);
    for (let id of parents.keys()) {
      const path = new Set();
      while (!checked.has(id)) {
        if (!parents.has(id) || path.has(id)) throw new Error('親のない項目か、循環する親子関係があります。');
        path.add(id);
        id = parents.get(id);
      }
      for (const key of path) checked.add(key);
    }
    if (snapshot.some(n => n.requires?.length)) dependencies(snapshot);
    return snapshot;
  }

  // Each problem has a start and a finish. A branch's prerequisites gate all
  // its children, but independent siblings need not wait for one another.
  function dependencies(nodes) {
    const tasks = new Map(), stages = [];
    const stage = () => {
      const item = {before: [], after: []};
      stages.push(item);
      return item;
    };
    const connect = (before, after) => {
      before.after.push(after);
      after.before.push(before);
    };
    for (const n of nodes) {
      const start = stage(), finish = stage();
      start.id = n.id;
      start.requires = n.requires ?? [];
      finish.status = n.status;
      connect(start, finish);
      tasks.set(n.id, {start, finish});
    }
    for (const n of nodes) {
      const {start, finish} = tasks.get(n.id);
      if (n.parent !== null) {
        const parent = tasks.get(n.parent);
        if (!parent) throw new Error('親のない問題があります。');
        connect(parent.start, start);
        connect(finish, parent.finish);
      }
      if (!Array.isArray(start.requires) || new Set(start.requires).size !== start.requires.length) {
        throw new Error('同じ前提を複数回指定できません。');
      }
      for (const id of start.requires) {
        if (id === n.id) throw new Error('自分自身を前提にはできません。');
        if (!tasks.has(id)) throw new Error('前提に指定した問題がこのプロジェクトにありません。');
        connect(tasks.get(id).finish, start);
      }
    }

    // Topological order also detects cycles that span multiple levels of the tree.
    const queue = [];
    for (const item of stages) {
      item.pending = item.before.length;
      if (!item.pending) queue.push(item);
    }
    for (const item of queue) {
      item.complete = item.before.every(prev => prev.complete);
      if (item.requires) {
        item.blocked = !item.complete;
      } else {
        // A leaf's only input is its own start. Branches use their children.
        if (item.before.length === 1) item.complete &&= item.status === 'done';
        item.blocked = item.before.some(prev => prev.blocked);
      }
      for (const next of item.after) if (--next.pending === 0) queue.push(next);
    }
    if (queue.length !== stages.length) {
      throw new Error('前提が循環します。親子関係や矢印の向きを確認してください。');
    }
    const blocked = new Set(), complete = new Set();
    for (const [id, {finish}] of tasks) {
      if (finish.blocked) blocked.add(id);
      if (finish.complete) complete.add(id);
    }
    function prerequisites(id, targets) {
      const result = new Set();
      if (!tasks.has(id)) return result;
      const visit = new Set([tasks.get(id).finish]);
      for (const item of visit) {
        if (item.requires?.length) {
          targets?.add(item.id);
          for (const source of item.requires) result.add(source);
        }
        for (const prev of item.before) visit.add(prev);
      }
      return result;
    }
    return {blocked, complete, prerequisites};
  }

  function withoutNodes(nodes, gone) {
    return nodes.filter(n => !gone.has(n.id)).map(n => {
      if (!n.requires?.some(id => gone.has(id))) return n;
      const {requires, ...rest} = n;
      const keep = requires.filter(id => !gone.has(id));
      return keep.length ? {...rest, requires: keep} : rest;
    });
  }

  // Legacy snapshots stay intact. Only the current snapshot is split, once.
  const key = new URLSearchParams(location.search).get('project') || document.documentElement.dataset.project;
  const formerId = 'legacy-former-root';
  const proposalId = 'legacy-form3-outline';
  const projectKey = key===formerId ? proposalId : typeof key === 'string' && /^[a-zA-Z0-9_-]+$/.test(key) ? key : '';
  function connect(name) {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (name === 'jp.problem-notes') {
          db.createObjectStore('meta').put({rev:0,pos:0,first:0,last:0},'head');
          db.createObjectStore('history').put([],0);
        } else {
          db.createObjectStore('projects',{keyPath:'id'});
          db.createObjectStore('history');
          db.createObjectStore('settings');
        }
      };
      req.onerror = () => reject(new Error(unavailable));
      req.onsuccess = () => {
        const db=req.result;
        db.onversionchange=()=>db.close();
        resolve(db);
      };
    });
  }
  function transaction(db,names,mode,run) {
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(names,mode);
      let result, failure;
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>reject(failure || new Error(tx.error?.name==='QuotaExceededError'
        ? '保存容量が足りません。空き容量を確認してください。' : unavailable));
      const fail=e=>{failure=e;tx.abort()};
      try{run(tx,value=>{result=value},fail)}catch(e){fail(e)}
    });
  }
  async function legacy() {
    const db=await connect('jp.problem-notes');
    try{
      return await transaction(db,['meta','history'],'readonly',(tx,done,fail)=>{
        const head=tx.objectStore('meta').get('head');
        head.onsuccess=()=>{
          if(!head.result)return fail(new Error('以前のノートを開けません。'));
          const snap=tx.objectStore('history').get(head.result.pos);
          snap.onsuccess=()=>{
            try{done(validate(snap.result))}catch(error){fail(error)}
          };
        };
      });
    }finally{db.close()}
  }
  function separate(nodes) {
    // Parent entries can follow children. Preserve the order of siblings and every ID.
    const parents=new Map(nodes.map(n=>[n.id,n.parent]));
    const owner=new Map();
    const groups=new Map(nodes.filter(n=>n.parent===null).map(n=>[n.id,{root:n,nodes:[]}]));
    for (const n of nodes) {
      let id=n.id;
      const path=[];
      while(!owner.has(id)&&parents.get(id)!==null){path.push(id);id=parents.get(id)}
      id=owner.get(id) || id;
      for(const item of path)owner.set(item,id);
      groups.get(id).nodes.push(n);
    }
    // A nameless backup may contain connected roots. Keep their arrows intact.
    for (const n of nodes) {
      if (n.requires?.some(id => owner.get(id) !== owner.get(n.id))) {
        return [{root: groups.values().next().value.root, nodes}];
      }
    }
    return Array.from(groups.values());
  }
  function stats(nodes) {
    const parents=new Set(nodes.map(n=>n.parent));
    const ends=nodes.filter(n=>!parents.has(n.id));
    const root=nodes.find(n=>n.parent===null);
    const summary=root?.note?.split('\n')[0] || '';
    const {blocked, complete}=dependencies(nodes);
    return {summary:summary.length<76?summary:'',total:ends.length, done:ends.filter(n=>complete.has(n.id)).length,
      ready:ends.filter(n=>n.status==='ready'&&!blocked.has(n.id)).length, question:root?.title||''};
  }
  function add(tx,id,name,nodes,order){
    const p={id,name,order,rev:0,pos:0,first:0,last:0,...stats(nodes)};
    tx.objectStore('projects').add(p);
    tx.objectStore('history').add(nodes,[id,0]);
    return p;
  }
  const stores=['projects','history'];
  function copyDrafts(groups) {
    try{
      for(const {root,nodes} of groups)for(const n of nodes){
        const old=localStorage.getItem('notes:v1:draft:'+n.id);
        const k='notes:project:'+root.id+':draft:'+n.id;
        if(old && !localStorage.getItem(k))localStorage.setItem(k,old);
      }
    }catch{}
  }
  // Both former entry points resolve to the existing outline. Never seed a second
  // active proposal. Back up complete histories in the same atomic transaction.
  const archiveKey='proposal-before-merge-v1';
  async function consolidateProposal(db){
    if(typeof proposalDocument==='undefined'||(projectKey&&projectKey!==proposalId))return;
    await transaction(db,[...stores,'settings'],'readwrite',(tx,done,fail)=>{
      const meta=tx.objectStore('projects'), history=tx.objectStore('history'), settings=tx.objectStore('settings');
      const a=meta.get(proposalId), b=meta.get(formerId);
      b.onsuccess=()=>{
        const outline=a.result, study=b.result;
        if(outline?.proposalVersion===1 || (!outline&&!study&&projectKey!==proposalId))return;
        const collect=p=>p?history.getAll(IDBKeyRange.bound([p.id,p.first],[p.id,p.last])):null;
        const forms=collect(outline), calculations=collect(study);
        const finish=()=>{
          try{
            const capture=(info,req)=>{
              if(!info)return null;
              const snapshots=req.result;
              if(snapshots.length!==info.last-info.first+1 || !snapshots[info.pos-info.first])
                throw new Error('統合前の履歴が揃っていません。元のノートはそのままです。');
              return {info,snapshots};
            };
            const saved=capture(outline,forms), research=capture(study,calculations);
            const current=p=>p?.snapshots[p.info.pos-p.info.first];
            const nodes=validate(proposalDocument.combine(
              saved?{nodes:current(saved),canRedo:outline.pos<outline.last}:null,
              current(research)
            ));
            if(saved||research)settings.add({format:'proposal-history-v1',saved,research},archiveKey);
            const first=Math.min(outline?.order??Infinity,study?.order??Infinity,Date.now());
            let h;
            if(outline){
              // Older snapshots are still present. Keep redo branches in the archive.
              const pos=outline.last+1;
              h={...outline,name:proposalDocument.name,order:first,rev:outline.rev+1,
                 first:pos,pos,last:pos,...stats(nodes)};
              history.add(nodes,[proposalId,pos]);
            }else{
              h=add(tx,proposalId,proposalDocument.name,nodes,first);
            }
            meta.put({...h,proposalVersion:1});
            if(study)meta.put({...study,rev:study.rev+1,archivedInto:proposalId});
            done(true);
          }catch(e){fail(e)}
        };
        const last=calculations||forms;
        if(last)last.onsuccess=finish;else finish();
      };
    });
  }
  async function proposalArchive(){
    if(projectKey!==proposalId)return;
    return transaction(await database(),['settings'],'readonly',(tx,done)=>{
      const req=tx.objectStore('settings').get(archiveKey);
      req.onsuccess=()=>done(req.result);
    });
  }

  // Append an undoable change on the first visit to this proposal only.
  // If the user had undone an edit, keep their redo snapshots in order.
  async function updateProposalSection(db,version,revise){
    return transaction(db,stores,'readwrite',(tx,done,fail)=>{
      const meta=tx.objectStore('projects'), history=tx.objectStore('history');
      const req=meta.get(proposalId);
      req.onsuccess=()=>{
        const h=req.result;
        if(!h || h[version])return;
        const snapshots=history.getAll(IDBKeyRange.bound([proposalId,h.pos],[proposalId,h.last]));
        snapshots.onsuccess=()=>{
          try{
            const [current,...redo]=snapshots.result;
            if(!current || redo.length!==h.last-h.pos)throw new Error('履歴を読み込めませんでした。');
            const nodes=revise(current);
            if(nodes===current)return;
            const pos=h.pos+1;
            history.put(nodes,[proposalId,pos]);
            redo.forEach((entry,i)=>history.put(entry,[proposalId,pos+i+1]));
            meta.put({...h,...stats(nodes),pos,last:h.last+1,rev:h.rev+1,[version]:1});
            done(true);
          }catch(error){fail(error)}
        };
      };
    });
  }

  async function prepare(){
    // Ask the browser not to clear the notes when the device runs short of space.
    navigator.storage?.persist?.().catch(()=>{});
    const db=await connect('jp.problem-notes.projects');
    const loaded=await transaction(db,['settings'],'readonly',(tx,done)=>{
      const req=tx.objectStore('settings').get('legacyCopied');
      req.onsuccess=()=>done(req.result);
    });
    if(!loaded){
      const groups=separate(await legacy());
      const copied=await transaction(db,[...stores,'settings'],'readwrite',(tx,done)=>{
        const settings=tx.objectStore('settings'), flag=settings.get('legacyCopied');
        flag.onsuccess=()=>{
          if(flag.result)return;
          groups.forEach(({root,nodes},i)=>add(tx,root.id,root.id===formerId?'以前のノート':root.title,nodes,i));
          settings.put(true,'legacyCopied');done(true);
        };
      });
      if(copied)copyDrafts(groups);
    }
    await consolidateProposal(db);
    if(projectKey===proposalId && typeof proposalDocument!=='undefined'){
      notesDB.purposeUpdated=await updateProposalSection(db,'purposeVersion',proposalDocument.revisePurpose);
      const years=await updateProposalSection(db,'yearsVersion',proposalDocument.reviseYears);
      const theory=await updateProposalSection(db,'theoryVersion',proposalDocument.reviseTheory);
      notesDB.yearsUpdated=years||theory;
    }
    return db;
  }
  let opening;
  const database=()=>opening ||= prepare().catch(e=>{opening=null;throw e});
  // Keep the former concept notebook and its history intact. Only the
  // manuscript notebook is active. User-created projects retain their IDs.
  function projectName(p){
    return p.id==='demo-sources'&&p.name==='Lattice DEMO｜情報整理'?'Lattice DEMO':p.name;
  }
  // Some old bookmarks open a separate, blank "lattice DEMO" project.
  // Only redirect if every saved version is empty or just a bare title.
  const isDemoTitle=t=>/^lattice\s+demo$/i.test(t?.trim());
  async function blankDemo(id,name){
    if(!isDemoTitle(name)||id==='demo-sources'||id.startsWith('demo-sources-copy-'))return false;
    return transaction(await database(),stores,'readonly',(tx,done)=>{
      const request=tx.objectStore('projects').get(id);
      request.onsuccess=()=>{
        const p=request.result;
        if(!p||p.first!==0||!isDemoTitle(p.name)||!isDemoTitle(p.question)||p.total!==1||p.summary)return done(false);
        const versions=tx.objectStore('history').getAll(IDBKeyRange.bound([id,0],[id,p.last]));
        versions.onsuccess=()=>{
          const rows=versions.result;
          done(rows.length===p.last+1&&rows.every(nodes=>!nodes.length||
            nodes.length===1&&isDemoTitle(nodes[0].title)&&!nodes[0].note&&!nodes[0].color));
        };
      };
    });
  }

  async function list(){
    const active=await transaction(await database(),['projects'],'readonly',(tx,done)=>{
      const req=tx.objectStore('projects').getAll();
      req.onsuccess=()=>done(req.result
        .filter(p=>!p.archivedInto&&p.id!=='demo-root')
        .map(p=>({...p,name:projectName(p)}))
        .sort((a,b)=>a.order-b.order));
    });
    const hidden=await Promise.all(active.map(p=>blankDemo(p.id,p.name)));
    return active.filter((p,i)=>!hidden[i]);
  }
  async function create(name,nodes,id=crypto.randomUUID()){
    if(id===formerId)id=proposalId;
    const snapshot=validate(nodes);
    if(!name.trim()||name.length>500)throw new Error('プロジェクト名を確認してください。');
    return transaction(await database(),stores,'readwrite',(tx,done)=>{
      const req=tx.objectStore('projects').get(id);
      req.onsuccess=()=>done(req.result||add(tx,id,name.trim(),snapshot,Date.now()));
    });
  }
  async function rename(id,name){
    if(id===formerId)id=proposalId;
    if(!name.trim()||name.length>500)throw new Error('プロジェクト名を確認してください。');
    return transaction(await database(),['projects'],'readwrite',(tx,done,fail)=>{
      const store=tx.objectStore('projects'), req=store.get(id);
      req.onsuccess=()=>{
        if(!req.result)return fail(new Error('プロジェクトが見つかりません。'));
        const p=req.result;p.name=name.trim();p.rev++;store.put(p);done(p);
      };
    });
  }
  const protectedIds=new Set([proposalId,formerId,'demo-sources','demo-root']);
  function canDelete(p){
    return !!p&&!p.unsaved&&!p.archivedInto&&!protectedIds.has(p.id);
  }
  async function deleteProject(id,rev){
    if(protectedIds.has(id))throw new Error('初期の研究ノートは削除できません。');
    if(typeof id!=='string'||!id||!Number.isSafeInteger(rev))throw new Error('プロジェクトを確認してください。');
    await transaction(await database(),stores,'readwrite',(tx,done,fail)=>{
      const projects=tx.objectStore('projects');
      const req=projects.get(id);
      req.onsuccess=()=>{
        const current=req.result;
        if(!current)return fail(conflict('このプロジェクトはすでに削除されています。'));
        if(!canDelete(current))return fail(new Error('この研究ノートは削除できません。'));
        if(current.rev!==rev)return fail(conflict('別のタブで変更されました。最新の内容を確認してください。'));
        // Keep the metadata and every undo/redo snapshot in the same transaction.
        tx.objectStore('history').delete(IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]));
        projects.delete(id);
      };
    });
    // Drafts and the virtual centre note are scoped to this exact project ID.
    try{
      const prefix='notes:project:'+id+':';
      for(const key of Object.keys(localStorage))if(key.startsWith(prefix))localStorage.removeItem(key);
    }catch{}
  }
  async function request(path,payload) {
    const id=projectKey;
    const read=path==='state'&&payload===undefined;
    if(!id||(!read&&(!Number.isSafeInteger(payload?.rev)||!['state','undo','redo'].includes(path))))throw new Error('操作を確認してください。');
    const snapshot=!read&&path==='state'?validate(payload.nodes):null;
    return transaction(await database(),stores,read?'readonly':'readwrite',(tx,done,fail)=>{
      const meta=tx.objectStore('projects'), history=tx.objectStore('history');
      const req=meta.get(id);
      req.onsuccess=()=>{
        const h=req.result;
        if(!h)return fail(new Error('このプロジェクトが見つかりません。プロジェクト一覧から開き直してください。'));
        if(!read){
          if(payload.rev!==h.rev)return fail(conflict('このプロジェクトは別のタブで更新されました。'));
          if(path==='state'){
            if(h.pos<h.last) history.delete(IDBKeyRange.bound([id,h.pos+1],[id,h.last]));
            h.last=++h.pos;
            history.put(snapshot,[id,h.pos]);
            if(h.pos-h.first>historyLimit)history.delete([id,h.first++]);
          }else{
            h.pos+=path==='undo'?-1:1;
            if(h.pos<h.first||h.pos>h.last)return fail(conflict('これ以上、操作を戻したりやり直したりできません。'));
          }
          h.rev++;
        }
        const entry=history.get([id,h.pos]);
        entry.onsuccess=()=>{
          if(!Array.isArray(entry.result))return fail(new Error('履歴を読み込めませんでした。'));
          if(!read){Object.assign(h,stats(entry.result));meta.put(h)}
          done({project:id,name:projectName(h),rev:h.rev,nodes:entry.result,canUndo:h.pos>h.first,canRedo:h.pos<h.last});
        };
      };
    });
  }
  window.notesDB={blankDemo,canDelete,deleteProject,request,projectKey,formerId,proposalId,proposalArchive,list,create,rename,validate,separate,dependencies,withoutNodes};
})();
