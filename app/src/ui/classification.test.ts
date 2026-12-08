import {describe,it,expect} from 'vitest';
import {classificationQueue} from './classification';
import type {FinancialDataset,FinancialEvent} from '../domain';
const event=(id:string,description:string,categoryId?:string):FinancialEvent=>({id,userId:'u',accountId:'a',kind:'expense',source:'import',status:'confirmed',certainty:'confirmed',amountCents:1500n,competenceDate:'2026-12-02',description,...(categoryId?{categoryId}:{})});
const fixture=(events:FinancialEvent[]):FinancialDataset=>({accounts:[],categories:[{id:'food',userId:'u',name:'Alimentação',kind:'expense'},{id:'other',userId:'u',name:'Outros',kind:'expense'}],events,settlements:[],postings:[]});
describe('fila de classificação',()=>{
 it('agrupa descrição normalizada sem depender do valor e sugere apenas categoria unânime',()=>{
 const d=fixture([event('1','João Lanche','food'),{...event('2','  JOÃO  LANCHE '),amountCents:2200n},event('3','João Lanche')]);
 expect(classificationQueue(d)).toMatchObject([{suggestedCategoryId:'food',totalCents:3700n,ambiguous:false}]);
 });
 it('não sugere se histórico diverge, ou se descrição é genérica',()=>{
 const d=fixture([event('1','Loja','food'),event('2','Loja','other'),event('3','Loja'),event('4','Pix','food'),event('5','Pix')]);
 expect(classificationQueue(d).find(g=>g.key==='loja')).toMatchObject({ambiguous:true,suggestedCategoryId:undefined});
 expect(classificationQueue(d).find(g=>g.key==='pix')?.suggestedCategoryId).toBeUndefined();
 });
 it('exclui estornos, versões substituídas, transferências e recorrências',()=>{
 const d=fixture([event('1','Loja'),{...event('2','Estorno'),reversesEventId:'1'},{...event('3','Transferência'),kind:'transfer'},{...event('4','Modelo'),recurrenceJson:'{}'},event('5','Loja'),{...event('6','Loja','food'),replacesEventId:'5'}]);
 expect(classificationQueue(d)).toEqual([]);
 });
});

it('não aprende de Pix identificados por texto, previsões ou categorias não disponíveis',()=>{
 const d=fixture([event('1','Pix Loja','food'),event('2','Pix Loja'),{...event('3','Loja A','food'),status:'planned'},event('4','Loja A'),event('5','Loja B','food'),event('6','Loja B','missing'),event('7','Loja B')]);
 expect(classificationQueue(d).every(group=>group.suggestedCategoryId===undefined)).toBe(true);
 expect(classificationQueue(d).find(group=>group.key==='loja b')?.ambiguous).toBe(true);
});

it('sugere categorias existentes na configuração inicial, sem gravar ou adivinhar Pix',()=>{
 const d=fixture([event('1','Uber *Trip'),event('2','Spotify Premium'),event('3','Pix Uber')]);
 d.categories.push({id:'transport',userId:'u',name:'Transporte',kind:'expense'},{id:'uber',userId:'u',name:'Uber',kind:'expense',parentId:'transport'},{id:'subscriptions',userId:'u',name:'Serviços e assinaturas',kind:'expense'},{id:'spotify',userId:'u',name:'Spotify',kind:'expense',parentId:'subscriptions'});
 const groups=classificationQueue(d);
 expect(groups.find(g=>g.key==='uber *trip')?.suggestedCategoryId).toBe('uber');
 expect(groups.find(g=>g.key==='spotify premium')?.suggestedCategoryId).toBe('spotify');
 expect(groups.find(g=>g.key==='pix uber')?.suggestedCategoryId).toBeUndefined();
 expect(d.events.every(e=>!e.categoryId)).toBe(true);
});
