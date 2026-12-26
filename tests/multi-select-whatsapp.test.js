const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {whatsappGroups}=require('../catalog-ui.js');
const parts=g=>{const u=new URL(g.href);return {to:u.pathname.slice(1),text:u.searchParams.get('text')};};
test('several homes make one message to the bot with every number',()=>{
 const groups=whatsappGroups([{id:101,type:'rent'},{id:104,type:'sale'},{id:59,type:'rent'}]);
 assert.equal(groups.length,1);
 const {to,text}=parts(groups[0]);
 assert.equal(to,'972535542002');
 assert.deepEqual(text.match(/נכס #\d+/g),['נכס #101','נכס #104','נכס #59']);
 assert.match(text,/לתאם ביקור/);
});
test('commercial and building picks go to the office, apart from the homes',()=>{
 const groups=whatsappGroups([{id:111,type:'commercial-rent'},{id:101,type:'rent',title:'דירת 2 חדרים בבניין חדש'}]);
 assert.deepEqual(groups.map(g=>[parts(g).to,g.ids]),[['972535542002',[101]],['972548026123',[111]]]);
 assert.deepEqual(groups.map(g=>g.label),['מגורים (1)','מסחרי / בניין (1)']);
 const buildings=whatsappGroups([
  {id:201,type:'sale',title:'בניין מגורים למכירה בפלורנטין'},
  {id:202,type:'building',title:'נכס להשכרה'},
  {id:203,type:'rent',title:'דירה בבניין לשימור'},
 ]);
 assert.deepEqual(buildings.map(g=>[parts(g).to,g.ids]),[['972535542002',[203]],['972548026123',[201,202]]]);
});
test('no picks, no buttons; numbers match the single-property button',()=>{
 assert.deepEqual(whatsappGroups([]),[]);
 const app=fs.readFileSync(__dirname+'/../app.js','utf8');
 assert.match(app,/WA_NUMBER = '972535542002'/);assert.match(app,/OFFICE_WA_NUMBER = '972548026123'/);
});
