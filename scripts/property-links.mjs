// GitHub Pages cannot inspect a query string. These public routes contain only
// sequential numbers, never a snapshot of inventory, a price or a photo URL from R2.
import {mkdirSync,readFileSync} from 'node:fs';
export function buildPropertyLinks(emit,check){
 const max=Number(readFileSync('public-media.js','utf8').match(/const LAST_PROPERTY_PATH=(\d+);/)[1]);
 if(!readFileSync('wa.js','utf8').includes('Number(id)<='+max+'?'))throw Error('Keep the WhatsApp shortcut in sync with property paths');
 if(!check)mkdirSync('property',{recursive:true});
 for(let n=1;n<=max;n++){
  emit('property/'+n+'.md','---\nlayout: property\nnumber: '+n+'\npermalink: /property/'+n+'/\n---\n');
 }
}
