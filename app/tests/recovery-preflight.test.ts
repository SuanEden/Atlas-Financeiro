import {expect,it} from 'vitest';
import {createBackupPackage} from '../src/application/complete-backup';
import {rehearseRecovery} from '../src/application/recovery-preflight';
import {serializeLocalBackup} from '../src/backup/local-backup';
import {jsonDigest} from '../src/sync/protocol';
it('rehearses a complete local package in isolation and rejects a mismatched nested owner',async()=>{
 const owner=crypto.randomUUID(),serverId='local';
 const data={accounts:[],categories:[],events:[],settlements:[],postings:[],outbox:[]};
 const liability={format:'atlas-liabilities-local',version:1,ownerId:owner,serverId,records:[]};
 const bank={format:'atlas-bank-reconciliation',version:1,ownerId:owner,serverId,rows:[]};
 const sections={finance:serializeLocalBackup(data,owner),liabilities:JSON.stringify({...liability,integritySha256:await jsonDigest(liability)}),budget:null,localBudget:'{"format":"atlas-budget-v2","localHistory":[]}',bankReconciliations:JSON.stringify({...bank,integritySha256:await jsonDigest(bank)}),assets:'[]',billPayments:'[]'};
 const result=await rehearseRecovery(await createBackupPackage(owner,serverId,sections),owner,serverId);
 expect(result).toMatchObject({accounts:0,events:0,pending:0,liabilities:0,assets:0,links:0,bank:0});
 const other=crypto.randomUUID();
 await expect(rehearseRecovery(await createBackupPackage(owner,serverId,{...sections,finance:serializeLocalBackup(data,other)}),owner,serverId)).rejects.toThrow(/incompatível/);
});
