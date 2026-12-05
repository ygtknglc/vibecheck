import {recoveryDrill} from '../server/recoveryDrill';
import Database from 'better-sqlite3';
import { config } from 'dotenv';
import { createBackup } from '../server/maintenance';
config({path:['.env.production','.env.local','.env'],quiet:true});
const db=new Database(process.env.DB_PATH||'vibecheck.db',{readonly:true});
try{const snapshot=await createBackup(db);await recoveryDrill(db,snapshot);console.log(`Yedek oluşturuldu; doğrulama ve geri yükleme provası başarılı: ${snapshot}`);}finally{db.close();}
