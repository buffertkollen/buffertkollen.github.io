/* Buffertkollen – räknekärna. Rena funktioner utan beroenden.
   berakna(): samma matematik som P01 (Excel-mallen), testas av verktyg/test_kalkyl.js.
   kris() och atgarder(): "om lönen försvann i morgon", testas av verktyg/test_kris.js.
   A-kassans regler: config/fakta_akassa.json (regler från 2025-10-01, kontrollerade 2026-12-13). */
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

  // ---------- Om lönen försvann i morgon ----------
  var AKASSA = {
    tak: 34000,            // högsta inkomst som ersätts, kr/mån
    dagarPerManad: 22,
    avstangningEgen: 45,   // ersättningsdagar vid egen uppsägning utan giltiga skäl
    // avstängningsdagarna räknas av från ersättningsperioden (Unionens a-kassa 2025-09-29)
    karens: 2,             // karensdagar utan ersättning
    golv: 11000,           // månader under 11 000 kr räknas inte som inkomst
    nivaer: { "12": [0.80, 0.70, 0.65], "6": [0.60, 0.50, 0.45], "0": [0.50, 0.40, 0.35], "ingen": [0, 0, 0] }
  };
  var MAX_MAN = 60;

  function nivaForDag(trappa, dag) { return dag <= 100 ? trappa[0] : dag <= 200 ? trappa[1] : trappa[2]; }

  function kris(inp) {
    var sparat = Math.max(0, Number(inp.sparat) || 0);
    var utg = Math.max(0, Number(inp.utgifter) || 0);
    var lon = Math.max(0, Number(inp.lon) || 0);
    var upps = Math.max(0, Math.round(Number(inp.uppsagningstid) || 0));
    var egen = !!inp.egenUppsagning;
    var trappa = AKASSA.nivaer[inp.medlemskap] || AKASSA.nivaer["12"];
    var dagarMax = (Number(inp.ersattningsdagar) || 300) - (egen ? AKASSA.avstangningEgen : 0);
    var skatt = Number(inp.skatt); if (!isFinite(skatt)) skatt = 0.30; if (skatt > 1) skatt = skatt / 100;
    var forsakring = egen ? 0 : Math.max(0, Number(inp.forsakringPerManad) || 0);
    var forsakringMan = Math.max(0, Number(inp.forsakringManader) || 0);
    var extraIn = Math.max(0, Number(inp.extraInkomst) || 0);  // efter skatt, bara månader utan a-kassa (arbete minskar a-kassan)
    var engang = Math.max(0, Number(inp.engangsTillskott) || 0);

    var res = { manader: null, bufferEnsam: null, akassaForst: 0, akassaPerioder: [0, 0, 0], underGolv: false, manad: [], egen: egen, utanLon: null };
    if (utg <= 0) return res;
    res.bufferEnsam = sparat / utg;

    res.underGolv = lon > 0 && lon < AKASSA.golv;
    var dagLon = res.underGolv ? 0 : Math.min(lon, AKASSA.tak) / AKASSA.dagarPerManad;
    res.akassaPerioder = trappa.map(function (n) { return Math.round(dagLon * n * AKASSA.dagarPerManad * (1 - skatt)); });
    res.akassaForst = res.akassaPerioder[0];

    var saldo = sparat + engang, avst = AKASSA.karens + (egen ? AKASSA.avstangningEgen : 0), anvanda = 0, manader = null;
    for (var m = 1; m <= MAX_MAN; m++) {
      var akassa = 0, fors = 0, lonNu = m <= upps;
      if (!lonNu) {
        var dagarDenna = AKASSA.dagarPerManad;
        // avstängningsdagar förbrukas först, sedan betalas ersättningsdagar
        var avstNu = Math.min(avst, dagarDenna); avst -= avstNu; dagarDenna -= avstNu;
        for (var d = 0; d < dagarDenna && anvanda < dagarMax; d++) {
          anvanda++;
          akassa += dagLon * nivaForDag(trappa, anvanda);
        }
        akassa *= (1 - skatt);
        if (m - upps <= forsakringMan) fors = forsakring;
      }
      var uttag = lonNu ? 0 : utg - akassa - fors - (akassa > 0 ? 0 : extraIn);
      var fore = saldo;
      saldo -= uttag;
      res.manad.push({ m: m, lon: lonNu, akassa: Math.round(akassa), forsakring: fors, saldo: Math.round(saldo) });
      if (manader === null && saldo < 0) manader = (m - 1) + (uttag > 0 ? Math.max(0, fore) / uttag : 0);
    }
    res.manader = manader === null ? MAX_MAN : manader;  // MAX_MAN = "60 eller mer"
    res.utanLon = Math.max(0, res.manader - upps);
    return res;
  }

  // Åtgärder: effekten i månader av egna belopp (b = { salj, extra, hyr, sank }).
  function atgarder(inp, b) {
    b = b || {};
    var bas = kris(inp);
    if (bas.manader === null) return [];
    function med(andring) { var x = {}; for (var k in inp) x[k] = inp[k]; for (var a in andring) x[a] = andring[a]; return kris(x).manader; }
    var salj = Math.max(0, Number(b.salj) || 0), extra = Math.max(0, Number(b.extra) || 0),
        hyr = Math.max(0, Number(b.hyr) || 0), sank = Math.max(0, Number(b.sank) || 0);
    var lista = [
      { id: "salj", rubrik: "Sälja saker", enhet: "kr en gång", belopp: salj, manader: med({ engangsTillskott: salj }) },
      { id: "sank", rubrik: "Sänka utgifterna", enhet: "kr/mån", belopp: sank, manader: med({ utgifter: Math.max(0, (Number(inp.utgifter) || 0) - sank) }) },
      { id: "hyr", rubrik: "Hyra ut något", enhet: "kr/mån", belopp: hyr, manader: med({ forsakringPerManad: (inp.egenUppsagning ? 0 : Number(inp.forsakringPerManad) || 0), extraInkomst: 0, utgifter: Math.max(0, (Number(inp.utgifter) || 0) - hyr) }) },
      { id: "extra", rubrik: "Jobba extra när a-kassan tagit slut", enhet: "kr/mån efter skatt", belopp: extra, manader: med({ extraInkomst: extra }) }
    ];
    if (inp.medlemskap === "ingen") {
      lista.unshift({ id: "akassa", rubrik: "Gå med i en a-kassa nu (effekten gäller efter 12 månaders medlemskap)", enhet: "", belopp: null, manader: med({ medlemskap: "12" }) });
    }
    lista.forEach(function (a) { a.effekt = Math.max(0, a.manader - bas.manader); });
    return lista;
  }

  glob.Frihet = { berakna: berakna, kris: kris, atgarder: atgarder, AKASSA: AKASSA };
})(typeof window !== "undefined" ? window : this);
