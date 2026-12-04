import {expect,it} from 'vitest';
import {calendarReminders} from './calendar-reminders';
it('creates private calendar reminders, omits overdue and financial details, uses stable IDs',async()=>{
 const item={id:'a',kind:'cash',name:'Segredo financeiro',date:'2026-12-07',amountCents:1234567n};
 const items=[item,item,{...item,id:'b',date:'2026-12-01'}];
 const a=await calendarReminders(items,'2026-12-04','owner','2026-12-04T12:00:00Z');
 expect(a.match(/BEGIN:VEVENT/g)).toHaveLength(1);expect(a).toContain('DTSTART;VALUE=DATE:20261207');expect(a).toContain('TRIGGER:-P1D');expect(a).not.toContain(item.name);expect(a).not.toContain('1234567');expect(a).not.toContain('20261201');
 expect(await calendarReminders(items,'2026-12-04','owner','2026-12-04T12:00:00Z')).toBe(a);
});
