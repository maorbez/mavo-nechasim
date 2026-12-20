const test=require('node:test'),assert=require('node:assert/strict');
const c=require('../catalog.js');
test('neighborhood matching is exact, city scoped and accepts spelling variants',()=>{assert(c.inScope({location:'תל אביב-יפו, נוה צדק'},{city:'תל אביב',hood:'נווה צדק'}));assert(!c.inScope({location:'בת ים, מרכז'},{city:'תל אביב',hood:'מרכז'}));assert(!c.inScope({location:'תל אביב, ליד פלורנטין'},{hood:'פלורנטין'}));});
test('map coordinates reject missing, zero and out of range coordinates',()=>{for(const p of [{lat:null,lng:34},{lat:'x',lng:34},{lat:0,lng:0},{lat:92,lng:34},{lat:32,lng:181}])assert(!c.hasCoordinates(p));assert(c.hasCoordinates({lat:'32.05',lng:'34.76'}));});
test('query handles neighborhood and all words without searching unrelated descriptions',()=>{assert(c.matchesQuery({title:'דירה',location:'תל אביב, פלורנטין'},'פלורנטין תל אביב'));assert(!c.matchesQuery({title:'דירה',location:'בת ים',desc:'נסיעה לפלורנטין'},'פלורנטין'));});

test('property number queries match exactly, including hash and whitespace',()=>{
 for(const query of ['12','#12','# 12',' 12 ']){
  assert(c.matchesQuery({id:12},query));
  assert(!c.matchesQuery({id:123,title:'דירה 12'},query));
 }
});
test('area aliases and city scope agree with the public neighborhood pages',()=>{
 const scope={city:'תל אביב',hood:'לב העיר'};
 assert(c.inScope({location:'לב תל אביב | תל אביב-יפו'},scope));
 assert(!c.inScope({location:'מרכז העיר, בת ים'},scope));
 assert(c.inScope({location:'בת ים, מרכז העיר'},{city:'בת ים',hood:'לב העיר'}));
 for(const side of ['הצפוני','הדרומי','הדרום-מזרחי','הדרום מערבי']){
  assert(c.inScope({location:'תל אביב, הצפון הישן - החלק '+side},{city:'תל אביב',hood:'הצפון הישן'}));
 }
 assert(!c.inScope({location:'תל אביב, הצפון החדש'},{hood:'הצפון הישן'}));
});
test('Hebrew punctuation and vowel marks do not hide text matches',()=>{
 assert(c.matchesQuery({location:'תל־אביב, פלורנטין'},'תֵּל אביב פְלוֹרֶנְטִין'));
 assert(c.matchesQuery({location:'תל אביב, נוה צדק'},'נווה צדק'));
});
test('pin labels keep unit prices and only remove a trailing month',()=>{
 assert.equal(c.mapPriceLabel({priceLabel:'₪ 80 למ״ר / חודש'}),'₪ 80 למ״ר');
 assert.equal(c.mapPriceLabel({priceLabel:'₪ 450 / לילה'}),'₪ 450 / לילה');
});
