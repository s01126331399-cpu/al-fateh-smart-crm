(() => {
 const inp=document.getElementById('treeSearch'),box=document.getElementById('searchResultsBox');
 if(!inp||!box)return;
 const jump=id=>{
   focusId=id;box.classList.add('hidden');box.innerHTML='';inp.value='';
   const go=el=>{
     if(!el)return;el.classList.add('search-jump-highlight');setTimeout(()=>el.classList.remove('search-jump-highlight'),1800);
     if(typeof window.smartCenterTreeElement==='function')window.smartCenterTreeElement(el);
     else el.scrollIntoView({behavior:'smooth',block:'center',inline:'center'});
   };
   if(typeof mode!=='undefined'&&mode!=='original'&&typeof draw==='function'){
     draw(mode);
     requestAnimationFrame(()=>requestAnimationFrame(()=>{
       const el=[...document.querySelectorAll('#fluidTreeRoot [data-tree-focus]')].find(x=>x.getAttribute('data-tree-focus')===id);go(el);
     }));
   }else{
     showWholeTree=false;renderTree();
     requestAnimationFrame(()=>requestAnimationFrame(()=>{
       const q=CSS.escape(String(id));
       go(document.querySelector('#fluidTreeRoot [data-focus="'+q+'"]')||
          document.querySelector('#fluidTreeRoot [data-tree-focus="'+q+'"]')||
          document.querySelector('#fluidTreeRoot .focus-hero-card'));
     }));
   }
 };
 box.addEventListener('click',e=>{const item=e.target.closest('[data-sr-focus]');if(item){e.preventDefault();jump(item.getAttribute('data-sr-focus'));}});
})();