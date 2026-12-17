const PB = require(process.env.PB || '/home/claude/mdot/work5/web/partition-builder.js');
const KG = {FUx001G:1.055,FUx004:1.130,FUx008:0.317,FUx009:0.220,FUx003:1.650,FUx007:1.517,Fx014:1.350,Fx001:1.0,Fx004:1.05,Fx008:0.325,Fx003:1.57,Fx007:1.585};
const kgOf = c => KG[c] || 0;
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const find = (r, n) => r.items.find(i => i.name === n);

// 1. Fixed window: frame + bead only, no sash, no mullion
let r = PB.calcGrid({kind:'fixed',brand:'ultra',widthMm:1200,heightMm:1500,qty:1,profileKg:kgOf});
ok(r.ok, 'fixed ok');
ok(!find(r,'Door Sash') && !find(r,'T Mullion / Transom'), 'fixed: no sash, no mullion');
ok(find(r,'Frame').code==='FUx001G' && Math.abs(find(r,'Frame').m-5.4)<1e-6, 'fixed frame FUx001G 5.4m');
ok(find(r,'Glass beading').code==='FUx008' && Math.abs(find(r,'Glass beading').m-5.4)<1e-6, 'fixed bead FUx008 5.4m');
ok(Math.abs(r.glassSqFt - 1200/304.8*1500/304.8) < 1e-6, 'fixed glass sq.ft');

// 2. 2 columns x 2 rows, all glass, 1200x1500 (cols 600/600, rows 750/750)
const g = [['glass','glass'],['glass','glass']];
r = PB.calcGrid({kind:'partition',brand:'ultra',widthMm:1200,heightMm:1500,qty:1,cols:[600,600],rows:[750,750],cells:g,profileKg:kgOf});
ok(r.ok, 'grid 2x2 ok');
ok(Math.abs(find(r,'T Mullion / Transom').m - (1*1.5 + 1*1.2)) < 1e-6, 'mullion = 1 vertical x1.5 + 1 transom x1.2 = 2.7m');
ok(Math.abs(find(r,'Glass beading').m - 4*2.7) < 1e-6, 'bead = 4 cells x 2.7m = 10.8m');
ok(Math.abs(r.glassSqFt - 1.2*1.5/0.09290304) < 1e-3, 'glass sq.ft = whole window (4 glass cells)');
ok(!find(r,'Door Sash'), 'no door sash when no door cell');

// 3. Door cell: 2 cols x 1 row, door left, glass right, out-swing
r = PB.calcGrid({kind:'partition',brand:'ultra',widthMm:1200,heightMm:1500,qty:1,cols:[600,600],rows:[1500],cells:[['door','glass']],swing:'out',profileKg:kgOf});
ok(r.ok, 'door grid ok');
ok(find(r,'Door Frame').code==='Fx014' && Math.abs(find(r,'Door Frame').m-4.2)<1e-6, 'door frame Fx014 = door perimeter 4.2m');
ok(find(r,'Door Sash').code==='FUx003', 'out-swing ultra door sash FUx003');
ok(r.hinges===3 && r.locks===1 && r.doorCount===1, 'door: 3 hinges, 1 lock');
ok(Math.abs(find(r,'T Mullion / Transom').m - 1.5) < 1e-6, 'door grid: 1 vertical mullion = 1.5m');

// 4. In-swing changes sash code; standard brand codes
r = PB.calcGrid({kind:'partition',brand:'ultra',widthMm:1200,heightMm:1500,qty:1,cols:[600,600],rows:[1500],cells:[['door','glass']],swing:'in',profileKg:kgOf});
ok(find(r,'Door Sash').code==='FUx007', 'in-swing ultra door sash FUx007');
r = PB.calcGrid({kind:'partition',brand:'standard',widthMm:1200,heightMm:1500,qty:1,cols:[600,600],rows:[1500],cells:[['door','glass']],swing:'out',profileKg:kgOf});
ok(find(r,'Door Sash').code==='Fx003' && find(r,'Frame').code==='Fx001' && find(r,'Glass beading').code==='Fx008', 'standard codes Fx003/Fx001/Fx008');

// 5. Sheet uses the same bead as glass (FUx008)
r = PB.calcGrid({kind:'partition',brand:'ultra',widthMm:1200,heightMm:1500,qty:1,cols:[1200],rows:[500,1000],cells:[['sheet'],['glass']],profileKg:kgOf});
ok(find(r,'Glass beading').code==='FUx008', 'sheet bead = FUx008 (same as glass)');
ok(Math.abs(r.sheetSqFt - 1.2*0.5/0.09290304) < 1e-3, 'sheet sq.ft');

// 6. Validation
r = PB.calcGrid({kind:'partition',brand:'ultra',widthMm:1200,heightMm:1500,qty:1,cols:[500,600],rows:[1500],cells:[['glass','glass']],profileKg:kgOf});
ok(!r.ok && /Column widths/.test(r.error), 'rejects column widths not summing to width');
r = PB.calcGrid({kind:'partition',brand:'ultra',widthMm:1200,heightMm:1500,qty:1,cols:[1200],rows:[500,1000],cells:[['glass']],profileKg:kgOf});
ok(!r.ok && /Cell grid/.test(r.error), 'rejects cell grid size mismatch');

// 7. Quantity doubles metres, hinges and glass
r = PB.calcGrid({kind:'partition',brand:'ultra',widthMm:1200,heightMm:1500,qty:2,cols:[600,600],rows:[1500],cells:[['door','glass']],profileKg:kgOf});
ok(r.hinges===6 && r.doorCount===2 && Math.abs(find(r,'Frame').m-10.8)<1e-6, 'qty 2: hinges 6, frame 10.8m');

console.log(fails ? `\n${fails} FAILED` : '\nALL TESTS PASSED');
process.exit(fails ? 1 : 0);
