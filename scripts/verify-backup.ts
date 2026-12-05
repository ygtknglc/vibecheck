import { mkdtemp, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { verifyBackup } from '../server/maintenance';
const source=process.argv[2];if(!source)throw new Error('Kullanım: npm run backup:verify -- /tam/yedek/yolu');
const directory=await mkdtemp(path.join(tmpdir(),'vibecheck-restore-'));
try{const destination=path.join(directory,'snapshot');await cp(source,destination,{recursive:true});await verifyBackup(destination);console.log('Yedek geçici alana geri yüklendi; veritabanı ve dosya kontrolleri geçti. Ana veri değiştirilmedi.');}finally{await rm(directory,{recursive:true,force:true});}
