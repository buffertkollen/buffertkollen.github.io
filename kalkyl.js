/* Buffertkollen – räknekärna. Samma matematik som P01 (Excel-mallen).
   Ren funktion utan beroenden: testas av verktyg/test_kalkyl.js. */
(function (glob) {
  function berakna(inp) {
    var sparat = Math.max(0, Number(inp.sparat) || 0);
    var utg = Math.max(0, Number(inp.utgifter) || 0);
    var spar = Math.max(0, Number(inp.sparPerManad) || 0);
    var malM = Math.max(1, Number(inp.malManader) || 1);
    var r = Math.max(0, Number(inp.avkastningAr) || 0);
    if (r > 1) r = r / 100; // tål att någon skriver 5 i stället för 0,05
    var rm = Math.pow(1 + r, 1 / 12) - 1;

    var res = { frihetManader: null, malbelopp: utg * malM, andel: 0, manaderKvar: null, prognos: [] };
    if (utg <= 0) return res;
    res.frihetManader = sparat / utg;
    res.andel = Math.min(1, sparat / res.malbelopp);
    if (sparat >= res.malbelopp) res.manaderKvar = 0;
    else if (spar <= 0) res.manaderKvar = Infinity;
    else if (rm === 0) res.manaderKvar = (res.malbelopp - sparat) / spar;
    else res.manaderKvar = Math.log((res.malbelopp * rm + spar) / (sparat * rm + spar)) / Math.log(1 + rm);

    var saldo = sparat;
    for (var ar = 0; ar <= 20; ar++) {
      if (ar > 0) saldo = saldo * Math.pow(1 + rm, 12) + (rm === 0 ? spar * 12 : spar * (Math.pow(1 + rm, 12) - 1) / rm);
      res.prognos.push({ ar: ar, saldo: saldo, frihet: saldo / utg });
    }
    return res;
  }
  glob.Frihet = { berakna: berakna };
})(typeof window !== "undefined" ? window : this);
