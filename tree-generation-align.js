(() => {
'use strict';
const root=document.getElementById('fluidTreeRoot'); if(!root)return;
const selectors=['#fluidTreeRoot.whole-tree-root > .whole-tree-branch[data-layout-generation]','#fluidTreeRoot .branch-node[data-layout-generation]','#fluidTreeRoot .alt-tree-branch[data-layout-generation]','#fluidTreeRoot .smart10-section[data-layout-generation]','#fluidTreeRoot .smart10-card[data-layout-generation]'].join(',');
const baseMargins=new WeakMap();let frame=0,isAligning=false;
function getBaseMargin(node){let base=baseMargins.get(node);if(!base){const style=node.style;base={value:style.getPropertyValue('margin-top'),priority:style.getPropertyPriority('margin-top'),computed:Number.parseFloat(getComputedStyle(node).marginTop)||0};baseMargins.set(node,base);}return base;}
function restoreBaseMargin(node){const base=getBaseMargin(node);if(base.value)node.style.setProperty('margin-top',base.value,base.priority);else node.style.removeProperty('margin-top');return base;}
function measureElement(node){if(node.matches('.smart10-card'))return node;if(node.matches('.alt-tree-branch'))return node.querySelector(':scope > details > summary');if(node.matches('.smart10-section'))return node.querySelector(':scope > summary');return node.querySelector(':scope > .person-card, :scope > .mini-chip');}
function getGenerationDepth(node,entriesByNode){const declared=Number(node.dataset.layoutGeneration);if(Number.isFinite(declared)&&declared>=1)return declared;let depth=1,p=node.parentElement;while(p&&p!==root){if(entriesByNode.has(p))depth++;p=p.parentElement;}return depth;}
function nearestGenerationParent(node,entriesByNode){let parent=node.parentElement;while(parent&&parent!==root){if(entriesByNode.has(parent))return parent;parent=parent.parentElement;}return null;}
function alignVisibleGenerations(){if(isAligning)return;const nodes=[...root.querySelectorAll(selectors)];if(!nodes.length)return;isAligning=true;try{
const baseByNode=new Map();nodes.forEach(node=>baseByNode.set(node,restoreBaseMargin(node)));
root.querySelectorAll('.branch-level').forEach(level=>{if(getComputedStyle(level).flexDirection!=='row'){level.style.setProperty('flex-direction','row','important');level.style.setProperty('flex-wrap','nowrap','important');level.style.setProperty('align-items','flex-start','important');}});
const inner=document.getElementById('radialInner'),zoomValue=inner?Number.parseFloat(getComputedStyle(inner).zoom):1,zoom=Number.isFinite(zoomValue)&&zoomValue>0?zoomValue:1,minimumGap=18*zoom;
const entriesByNode=new Map();nodes.forEach(node=>{const measure=measureElement(node);if(!measure)return;const rect=measure.getBoundingClientRect();if(!rect.width||!rect.height)return;entriesByNode.set(node,{node,measure,top:rect.top,height:rect.height,baseMargin:baseByNode.get(node),parent:null,generation:1});});
const entries=[...entriesByNode.values()];if(!entries.length)return;
entries.forEach(entry=>{const parentNode=nearestGenerationParent(entry.node,entriesByNode);entry.parent=parentNode?entriesByNode.get(parentNode):null;entry.generation=getGenerationDepth(entry.node,entriesByNode);});
const byGeneration=new Map();entries.forEach(entry=>{if(!byGeneration.has(entry.generation))byGeneration.set(entry.generation,[]);byGeneration.get(entry.generation).push(entry);});
const generations=[...byGeneration.keys()].sort((a,b)=>a-b),cumulativeShift=new Map();let previousTarget=null,previousHeight=0;
generations.forEach(generation=>{const group=byGeneration.get(generation),positioned=group.map(entry=>{const inherited=entry.parent?(cumulativeShift.get(entry.parent)||0):0;return{entry,inherited,naturalTop:entry.top+inherited};});
const naturalTarget=Math.max(...positioned.map(item=>item.naturalTop)),target=previousTarget===null?naturalTarget:Math.max(naturalTarget,previousTarget+previousHeight+minimumGap);let rowHeight=0;
positioned.forEach(item=>{const{entry,inherited,naturalTop}=item,extraScreenPixels=Math.max(0,target-naturalTop),totalMargin=entry.baseMargin.computed+extraScreenPixels/zoom;entry.node.style.setProperty('margin-top',totalMargin.toFixed(2)+'px','important');cumulativeShift.set(entry,inherited+extraScreenPixels);rowHeight=Math.max(rowHeight,entry.height);});
previousTarget=target;previousHeight=rowHeight;});
if(root.classList.contains('whole-tree-root')&&typeof window.drawSmartConnectors==='function')requestAnimationFrame(()=>window.drawSmartConnectors());
}finally{isAligning=false;}}
function scheduleAlignment(){if(frame||isAligning)return;frame=requestAnimationFrame(()=>requestAnimationFrame(()=>{frame=0;alignVisibleGenerations();}));}
const observer=new MutationObserver(records=>{if(isAligning)return;const meaningful=records.some(record=>{if(record.target.closest&&record.target.closest('.smart-connector-svg'))return false;return[...record.addedNodes,...record.removedNodes].some(node=>!(node.nodeType===1&&node.classList.contains('smart-connector-svg')));});if(meaningful)scheduleAlignment();});
observer.observe(root,{childList:true,subtree:true});root.addEventListener('toggle',scheduleAlignment,true);window.addEventListener('resize',scheduleAlignment,{passive:true});window.addEventListener('load',scheduleAlignment,{once:true});
if(typeof ResizeObserver==='function'){const resizeObserver=new ResizeObserver(()=>scheduleAlignment());resizeObserver.observe(root);}
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(scheduleAlignment).catch(()=>{});
window.alignTreeGenerations=scheduleAlignment;scheduleAlignment();
})();