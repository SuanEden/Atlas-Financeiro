import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  emptyPlan, type FinancialPlan, type Goal,
} from '../src/planning/model';
import {
  mergePlanningThreeWay, samePlanContent, PlanningCloudConflict,
  type PlanningCloudPort, type PlanningCloudSnapshot,
} from '../src/planning/cloud-model';
import {
  readPlanning, mutatePlanning, readPlanningCloudEnabled,
  setPlanningCloudEnabled, syncPlanningCloud, receiveInitialPlanning,
} from '../src/planning/store';

const owner='owner-planning-cloud-tests';
const goal=(id:string,name=id):Goal=>({
  id,name,targetCents:null,deadline:null,priority:'unset',status:'active',allocations:[]
});
const withGoals=(...rows:Goal[]):FinancialPlan=>({
  ...emptyPlan(owner),goals:rows
});
function server(initial:PlanningCloudSnapshot={revision:0,document:null}) {
  let current=structuredClone(initial);
  let writes=0;
  const port:PlanningCloudPort={
    read:async()=>structuredClone(current),
    write:async(expectedRevision,document)=>{
      writes++;
      if(expectedRevision!==current.revision)
        return {...structuredClone(current),applied:false};
      current={revision:current.revision+1,document:structuredClone(document)};
      return {...structuredClone(current),applied:true};
    }
  };
  return {port,getSnapshot:()=>structuredClone(current),getWrites:()=>writes,
    simulateChange:(document:FinancialPlan)=>{
      current={revision:current.revision+1,document:structuredClone(document)};
    }};
}
describe('recebimento inicial em geração ativa',()=>{
  const scope='factory-4a3cd53d-0b77-4d56-b781-63c92a84bc24.test';
  it('recebe metas na cópia vazia sem gravar na nuvem nem ativar envio',async()=>{
    const id=owner+'-factory-receive',document={...emptyPlan(id),revision:1,goals:[goal('remote')]};
    const cloud=server({revision:1,document});
    const result=await receiveInitialPlanning(id,cloud.port,scope);
    expect(result.goals).toEqual(document.goals);
    expect((await readPlanning(id,scope)).goals).toEqual(document.goals);
    expect((await readPlanning(id)).goals).toEqual([]);
    expect(await readPlanningCloudEnabled(id,scope)).toBe(false);
    expect(cloud.getWrites()).toBe(0);
    await setPlanningCloudEnabled(id,true,scope);
    await syncPlanningCloud(id,cloud.port,scope);
    expect(cloud.getWrites()).toBe(0);
  });
  it('não sobrescreve uma edição local feita durante a leitura',async()=>{
    const id=owner+'-factory-race',document={...emptyPlan(id),revision:1,goals:[goal('remote')]};
    const cloud=server({revision:1,document});
    const port:PlanningCloudPort={...cloud.port,read:async()=>{
      await mutatePlanning(id,p=>({...p,revision:p.revision+1,goals:[goal('local')]}),scope);
      return cloud.port.read();
    }};
    const result=await receiveInitialPlanning(id,port,scope);
    expect(result.goals.map(g=>g.id)).toEqual(['local']);
    expect(cloud.getWrites()).toBe(0);
  });
  it('recusa documento de outro titular e preserva a base local',async()=>{
    const id=owner+'-factory-other';
    const cloud=server({revision:1,document:{...emptyPlan(owner),revision:1,goals:[goal('foreign')]}});
    await expect(receiveInitialPlanning(id,cloud.port,scope)).rejects.toThrow();
    expect((await readPlanning(id,scope)).goals).toEqual([]);
  });
});
describe('sincronização independente do Planejamento',()=>{
  it('integra metas novas de dois dispositivos que editaram registros diferentes',()=>{
    const base=withGoals(goal('a'));
    const local={...base,goals:[goal('a'),goal('b')]};
    const remote={...base,goals:[goal('a'),goal('c')]};
    const merged=mergePlanningThreeWay(owner,base,local,remote);
    expect(merged.goals.map(x=>x.id).sort()).toEqual(['a','b','c']);
  });
  it('não sobrescreve edições conflitantes ou remoção unilateral',()=>{
    const base=withGoals(goal('same'));
    const local=withGoals(goal('same','texto A'));
    const remote=withGoals(goal('same','texto B'));
    expect(()=>mergePlanningThreeWay(owner,base,local,remote)).toThrow(PlanningCloudConflict);
    expect(()=>mergePlanningThreeWay(owner,base,withGoals(),base)).toThrow(/Remoção ambígua/);
  });
  it('ignora revisão de navegador ao comparar conteúdo',()=>{
    const a=withGoals(goal('a'));
    expect(samePlanContent({...a,revision:9},a)).toBe(true);
  });
  it('reconhece conteúdo JSONB com chaves reordenadas sem criar conflito',()=>{
    const original=withGoals(goal('a'));
    const reordered=JSON.parse(JSON.stringify(original,(_key,value)=>value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.entries(value).reverse()):value)) as FinancialPlan;
    expect(samePlanContent(original,reordered)).toBe(true);
    expect(samePlanContent(mergePlanningThreeWay(owner,original,original,reordered),original)).toBe(true);
  });
  it('não envia planejamento antes de ativar a opção',async()=>{
    const id=owner+'-inactive';
    const cloud=server();
    expect(await readPlanningCloudEnabled(id)).toBe(false);
    await expect(syncPlanningCloud(id,cloud.port)).rejects.toThrow(/Ative/);
    expect(cloud.getWrites()).toBe(0);
  });
  it('sincroniza sem apagar o IndexedDB e evita reenvios duplicados',async()=>{
    const id=owner+'-local';
    const cloud=server();
    await setPlanningCloudEnabled(id,true);
    await mutatePlanning(id,prev=>({...prev,revision:prev.revision+1,goals:[goal('first')]}));
    const first=await syncPlanningCloud(id,cloud.port);
    expect(first.cloudRevision).toBe(1);
    expect(cloud.getSnapshot().document?.goals[0]?.id).toBe('first');
    const again=await syncPlanningCloud(id,cloud.port);
    expect(again.cloudRevision).toBe(1);
    expect(cloud.getWrites()).toBe(1);
    expect((await readPlanning(id)).goals.map(x=>x.id)).toEqual(['first']);
  });
  it('reconcilia uma edição local com outra edição remota sem perder IDs',async()=>{
    const id=owner+'-merge';
    const cloud=server();
    await setPlanningCloudEnabled(id,true);
    await mutatePlanning(id,prev=>({...prev,revision:prev.revision+1,goals:[goal('base')]}));
    await syncPlanningCloud(id,cloud.port);
    const current=cloud.getSnapshot().document!;
    await mutatePlanning(id,prev=>({...prev,revision:prev.revision+1,goals:[...prev.goals,goal('local')]}));
    cloud.simulateChange({...current,goals:[...current.goals,goal('other-device')]});
    const merged=await syncPlanningCloud(id,cloud.port);
    expect(merged.cloudRevision).toBe(3);
    expect((await readPlanning(id)).goals.map(x=>x.id).sort()).toEqual(['base','local','other-device']);
  });
  it('preserva nova meta local durante leitura remota e incorpora outras metas',async()=>{
    const id=owner+'-inflight',cloud=server();
    await setPlanningCloudEnabled(id,true);
    await mutatePlanning(id,prev=>({...prev,revision:prev.revision+1,goals:[goal('first')]}));
    await syncPlanningCloud(id,cloud.port);
    cloud.simulateChange({...cloud.getSnapshot().document!,goals:[goal('first'),goal('remote')]});
    const port:PlanningCloudPort={...cloud.port,read:async()=>{
      await mutatePlanning(id,prev=>({...prev,revision:prev.revision+1,goals:[...prev.goals,goal('during')]}));
      return cloud.port.read();
    }};
    const result=await syncPlanningCloud(id,port);
    expect(result.changedLocally).toBe(true);
    expect((await readPlanning(id)).goals.map(x=>x.id).sort()).toEqual(['during','first','remote']);
    await syncPlanningCloud(id,cloud.port);
    expect(cloud.getSnapshot().document?.goals.map(x=>x.id).sort()).toEqual(['during','first','remote']);
  });
  it('não grava sobre versão mais nova se ambos alteraram a mesma meta',async()=>{
    const id=owner+'-conflict';
    const cloud=server();
    await setPlanningCloudEnabled(id,true);
    await mutatePlanning(id,prev=>({...prev,revision:prev.revision+1,goals:[goal('base')]}));
    await syncPlanningCloud(id,cloud.port);
    const base=cloud.getSnapshot().document!;
    await mutatePlanning(id,prev=>({...prev,revision:prev.revision+1,goals:[goal('base','alteração local')]}));
    cloud.simulateChange({...base,goals:[goal('base','alteração remota')]});
    const writes=cloud.getWrites();
    await expect(syncPlanningCloud(id,cloud.port)).rejects.toThrow(PlanningCloudConflict);
    expect(cloud.getWrites()).toBe(writes);
    expect((await readPlanning(id)).goals[0]?.name).toBe('alteração local');
    expect(cloud.getSnapshot().document?.goals[0]?.name).toBe('alteração remota');
  });
});
