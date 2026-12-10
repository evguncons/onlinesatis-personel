// Test double for the documented row DeveloperMetadata APIs (no production overrides).
module.exports=function installSaleMetadata(app){
 const records=[],wrapped=new WeakSet();
 app.DeveloperMetadataVisibility={PROJECT:'PROJECT'};
 function sheetWithMetadata(sheet,bookId){
  if(!sheet||wrapped.has(sheet))return sheet;wrapped.add(sheet);
  const range=sheet.getRange.bind(sheet);
  sheet.getRange=(row,col,n,w)=>{
   const entireRow=typeof row==='string' && /^(\d+):\1$/.test(row);
   if(entireRow)row=Number(row.split(':')[0]);
   const target=entireRow?range(row,1,1,sheet.getMaxColumns()):range(row,col,n,w);
   target.getRow=()=>row;target.getSheet=()=>sheet;
   target.getDeveloperMetadata=()=>records.filter(item=>item.sheet===sheet&&item.row===row).map(item=>item.api);
   target.addDeveloperMetadata=(key,value,visibility)=>{
    if(!entireRow)throw Error('Developer metadata requires an entire row dimension, e.g. 2:2');
    if(visibility!=='PROJECT')throw Error('Receipt must be project-scoped');
    const record={bookId,sheet,row,key,value};
    record.api={getKey:()=>record.key,getValue:()=>record.value,setValue:value=>{record.value=value;},
     getLocation:()=>({getRow:()=>sheet.getRange(row+':'+row)})};
    records.push(record);return target;
   };
   return target;
  };
  return sheet;
 }
 const open=app.openById.bind(app);
 app.openById=id=>{
  const original=open(id),book={...original};
  book.getSheetByName=name=>sheetWithMetadata(original.getSheetByName(name),id);
  if(original.getSheets)book.getSheets=()=>original.getSheets().map(sheet=>sheetWithMetadata(sheet,id));
  if(original.insertSheet)book.insertSheet=name=>sheetWithMetadata(original.insertSheet(name),id);
  book.createDeveloperMetadataFinder=()=>{let key;return {withKey(value){key=value;return this;},find:()=>records.filter(item=>item.bookId===id&&item.key===key).map(item=>item.api)};};
  return book;
 };
 return records;
};
