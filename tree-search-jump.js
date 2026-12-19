(() => {
 const inp=document.getElementById('treeSearch'), box=document.getElementById('searchResultsBox');
 if(!inp||!box)return;
 const jump=(id)=>{
   focusId=id;
   box.classList.add('hidden');box.innerHTML='';inp.value='';
   if(typeof mode!=='undefined' && mode!=='original' && typeof draw==='function'){
     // In the alternative views, keep the current view and scroll to the matching card.
     draw(mode);
     requestAnimationFrame(()=>requestAnimationFrame(()=>{
       const el=[...document.querySelectorAll('#fluidTreeRoot [data-tree-focus]')].find(x=>x.getAttribute('data-tree-focus')===id);
       if(el){el.scrollIntoView({behavior:'smooth',block:'center',inline:'center'});el.style.outline='3px solid #f5dfb0';setTimeout(()=>el.style.outline='',1800);}
     }));
   }else{
     showWholeTree=false;
     renderTree();
     requestAnimationFrame(()=>requestAnimationFrame(()=>{
       const el=document.querySelector('#fluidTreeRoot [data-focus="'+CSS.escape(id)+'"]')||document.querySelector('#fluidTreeRoot [data-tree-focus="'+CSS.escape(id)+'"]');
       if(el){el.scrollIntoView({behavior:'smooth',block:'center',inline:'center'});el.style.outline='3px solid #f5dfb0';setTimeout(()=>el.style.outline='',1800);}
       const stage=document.getElementById('treeStage');if(stage)stage.scrollTo({left:Math.max(0,el?el.offsetLeft-stage.clientWidth/2:0),behavior:'smooth'});
     }));
   }
 };
 box.addEventListener('click',e=>{const it=e.target.closest('[data-sr-focus]');if(it){e.preventDefault();jump(it.getAttribute('data-sr-focus'));}});
})();
