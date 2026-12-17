import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import originais from '../public/catalogo.js';
export const dataFile=fileURLToPath(new URL('../dados/autoverse.sqlite',import.meta.url));
export function banco(file=dataFile){
  if(file!==':memory:')fs.mkdirSync(new URL('../dados/',import.meta.url),{recursive:true});
  const db=new DatabaseSync(file);
  const run=(q,...a)=>db.prepare(q).run(...a);
  const all=(q,...a)=>db.prepare(q).all(...a);
  const one=(q,...a)=>db.prepare(q).get(...a);
  function transaction(fn){
    db.exec('BEGIN IMMEDIATE');
    try {const out=fn();db.exec('COMMIT');return out}
    catch(e){db.exec('ROLLBACK');throw e}
  }
  db.exec(fs.readFileSync(new URL('schema.sql',import.meta.url),'utf8'));
  const aliases={'s63-capa':['s63brabus','s63amgbrabus','amgs63brabus','brabuss63'],
    gls580:['gls580','gls5804matic'],senna:['senna'],one1:['one1'],mtb:['mountainbike','mtb']};
  transaction(()=>{
    for(const [id,name,brand,price,category,power,sprint,color,pkg] of originais){
      run("INSERT OR IGNORE INTO vehicles(id,brand,model,price_cents,category,power,sprint,color,status,created,updated) VALUES(?,?,?,?,?,?,?,?,'colecao',0,0)",
          id,brand,name,price*100,category,power,sprint,color);
      if(pkg)run('INSERT OR IGNORE INTO library(vehicle,package,aliases) VALUES(?,?,?)',id,pkg,JSON.stringify(aliases[id]));
    }
    run('DELETE FROM sessions WHERE expires<=?',Date.now());
    run('DELETE FROM usage WHERE created<?',Date.now()-35*86400000);
  });
  return {db,run,all,one,transaction};
}
