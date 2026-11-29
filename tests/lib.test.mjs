import assert from 'node:assert'
import { businessDay, businessRange, addDays, tableCharge, weekRange, seasonKey, seasonRange, prevSeason, dayKey, normalizePhone, hashPin, checkPin, prizeIsMoney } from '../server/lib.js'
const s={rate_day:40000,rate_night:50000,day_start:10,day_end:17,min_minutes:120,block_minutes:30}
const at=(d,h,m=0)=>Date.UTC(2026,10,d,h-7,m)
// minimum 2 jam
assert.deepEqual(tableCharge(at(5,13),at(5,13,20),s),{minutes:120,amount:80000})
// 2j01m dibulatkan ke 2,5 jam, siang
assert.deepEqual(tableCharge(at(5,13),at(5,15,1),s),{minutes:150,amount:100000})
// tepat 2,5 jam tidak naik blok
assert.deepEqual(tableCharge(at(5,13),at(5,15,30),s),{minutes:150,amount:100000})
// melewati batas 17.00: 16.00-19.00 = 1 jam siang + 2 jam malam
assert.deepEqual(tableCharge(at(5,16),at(5,19),s),{minutes:180,amount:140000})
// lewat tengah malam, jam 09 masih tarif malam
assert.deepEqual(tableCharge(at(5,9),at(5,11),s),{minutes:120,amount:50000+40000})
// minggu Senin 00.00 WIB. 5 Nov 2026 = Kamis, Senin = 2 Nov
const [w0,w1]=weekRange(at(5,12)); assert.equal(dayKey(w0),'2026-11-02'); assert.equal(dayKey(w1),'2026-11-09')
assert.equal(new Date(w0).toISOString(),'2026-11-01T17:00:00.000Z')
// Minggu malam 23.30 masih minggu yang sama
assert.equal(weekRange(at(8,23,30))[0],w0)
// Senin 00.10 WIB minggu baru
assert.equal(weekRange(at(9,0,10))[0],w1)
assert.equal(seasonKey(at(5,12)),'2026-Q4')
assert.equal(prevSeason('2026-Q1'),'2025-Q4')
assert.equal(seasonKey(Date.UTC(2026,8,30,17,0)),'2026-Q4') // 1 Okt 00.00 WIB
const [a,b]=seasonRange('2026-Q4'); assert.equal(dayKey(a),'2026-10-01'); assert.equal(dayKey(b),'2027-01-01')
assert.equal(normalizePhone('0812-3456-7890'),'6281234567890'); assert.equal(normalizePhone('+62 812 3456 7890'),'6281234567890')
const h=await hashPin('123456'); assert(await checkPin('123456',h)); assert(!(await checkPin('654321',h)))
assert(prizeIsMoney('Rp500.000')); assert(prizeIsMoney('Voucher belanja')); assert(prizeIsMoney('uang tunai')); assert(prizeIsMoney('Saldo 1 juta'))
assert(!prizeIsMoney('Trofi Juara Musim')); assert(!prizeIsMoney('Medali perak dan kaus Huhu Haha'))
assert.equal(businessDay(at(6,1,30),4),'2026-11-05'); assert.equal(businessDay(at(6,4,0),4),'2026-11-06')
const [r0,r1]=businessRange('2026-11-05',4); assert.equal(r0,at(5,4)); assert.equal(r1,at(6,4))
assert.equal(addDays('2026-12-31',1),'2027-01-01'); assert.equal(addDays('2026-03-01',-1),'2026-02-28')
console.log('lib ok')
