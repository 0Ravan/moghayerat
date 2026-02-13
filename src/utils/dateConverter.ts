
/*
  Robust Jalali/Gregorian Date Converter
*/

const breaks =  [ -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210
    , 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178
    ];
  
function jalCal(jy: number) {
    const bl = breaks.length;
    const gy = jy + 621;
    let leapJ = -14;
    let jp = breaks[0];
    let jump = 0; // default value
    
    if (jy < jp || jy >= breaks[bl - 1])
      throw new Error('Invalid Jalali year ' + jy);
  
    for (let i = 1; i < bl; i += 1) {
      const jm = breaks[i];
      jump = jm - jp;
      if (jy < jm)
        break;
      leapJ = leapJ + Math.floor(jump / 33) * 8 + Math.floor((jump % 33) / 4);
      jp = jm;
    }
    
    let n = jy - jp;
    
    leapJ = leapJ + Math.floor(n / 33) * 8 + Math.floor(((n % 33) + 3) / 4);
    
    if ((jump % 33) === 4 && jump - n === 4)
      leapJ += 1;
  
    const leapG = Math.floor(gy / 4) - Math.floor((gy / 100) + 1) * 3 / 4 - 150;
  
    return {
      leap: leapJ,
      gy: gy,
      march: 20 + leapJ - leapG
    };
}
  
export function j2g(jy: number, jm: number, jd: number) {
    const r = jalCal(jy);
    return g2d(r.gy, 3, r.march + (jm - 1) * 31 - Math.floor(jm / 7) * (jm - 7) + jd - 1);
}
  
export function g2j(gy: number, gm: number, gd: number) {
    const g2dRes = g2d(gy, gm, gd);
    const jy = g2dRes.gy - 621;
    const r = jalCal(jy);
    const jdn = g2d(gy, gm, gd).jdn;
    const rJdn = g2d(r.gy, 3, r.march).jdn;
    let k = jdn - rJdn;
    
    if (k >= 0) {
      if (k <= 185) {
        return {
          jy: jy,
          jm: 1 + Math.floor(k / 31),
          jd: (k % 31) + 1
        };
      } else {
        k -= 186;
      }
      return {
        jy: jy,
        jm: 7 + Math.floor(k / 30),
        jd: (k % 30) + 1
      };
    } else {
      k += 179;
      if (r.leap === 1)
        k += 1;
      return {
        jy: jy - 1,
        jm: 7 + Math.floor(k / 30),
        jd: (k % 30) + 1
      };
    }
}
  
function g2d(gy: number, gm: number, gd: number) {
    let d = Math.floor((gy + Math.floor((gm - 8) / 6) + 100100) * 1461 / 4)
        + Math.floor((153 * ((gm + 9) % 12) + 2) / 5)
        + gd - 34840408;
    d = d - Math.floor((gy + 100100 + Math.floor((gm - 8) / 6)) / 100) * 3 / 4 + 752;
    return {
      jdn: d,
      gy: gy, 
      gm: gm, 
      gd: gd
    };
}

export function convertJalaliToGregorian(jy: number, jm: number, jd: number) {
    const res = j2g(jy, jm, jd);
    return { gy: res.gy, gm: res.gm, gd: res.gd };
}

export function convertGregorianToJalali(gy: number, gm: number, gd: number) {
    return g2j(gy, gm, gd);
}

export const PERSIAN_MONTHS = [
    'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
    'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'
];

/**
 * Intelligent Parser
 */
export function parseFlexibleDate(input: any): { date: Date, formatted: string, month: number } {
    if (input === null || input === undefined || input === '') {
         const now = new Date();
         const jNow = g2j(now.getFullYear(), now.getMonth()+1, now.getDate());
         return { 
             date: now, 
             formatted: `${jNow.jy}/${String(jNow.jm).padStart(2,'0')}/${String(jNow.jd).padStart(2,'0')}`, 
             month: jNow.jm 
         };
    }

    let rawStr = String(input).trim();
    // Normalize Persian Digits
    rawStr = rawStr.replace(/[۰-۹]/g, d => String.fromCharCode(d.charCodeAt(0) - 1728));
    rawStr = rawStr.replace(/[٠-٩]/g, d => String.fromCharCode(d.charCodeAt(0) - 1584));
    rawStr = rawStr.replace(/[\u200B-\u200D\uFEFF]/g, ''); // Remove RTL chars

    // Format Helper
    const fmt = (y: number, m: number, d: number) => 
        `${y}/${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}`;

    // Date Object Helper (UTC Noon to avoid TZ issues)
    const toDate = (y: number, m: number, d: number) => {
        const g = j2g(y, m, d);
        return new Date(Date.UTC(g.gy, g.gm - 1, g.gd, 12, 0, 0));
    };

    // 1. Check Excel Serial Number
    const num = Number(rawStr);
    if (!isNaN(num) && num > 1000 && num < 100000 && String(num).indexOf('.') === -1) {
        const excelEpoch = new Date(Date.UTC(1899, 11, 30));
        const jsDate = new Date(excelEpoch.getTime() + num * 24 * 60 * 60 * 1000);
        const j = g2j(jsDate.getUTCFullYear(), jsDate.getUTCMonth() + 1, jsDate.getUTCDate());
        return { date: jsDate, formatted: fmt(j.jy, j.jm, j.jd), month: j.jm };
    }

    // 2. Check 8-digit Integer (14030101)
    const digitsOnly = rawStr.replace(/\D/g, '');
    if (digitsOnly.length === 8) {
        const y = parseInt(digitsOnly.substring(0, 4));
        const m = parseInt(digitsOnly.substring(4, 6));
        const d = parseInt(digitsOnly.substring(6, 8));
        if (y > 1300 && y < 1500) {
            return { date: toDate(y, m, d), formatted: fmt(y, m, d), month: m };
        }
    }

    // 3. Check Delimited String (1403/1/1 or 1403-1-1 or 1403.1.1)
    const parts = rawStr.split(/[\/\-\.\s]+/);
    if (parts.length === 3) {
        const p1 = parseInt(parts[0]);
        const p2 = parseInt(parts[1]);
        const p3 = parseInt(parts[2]);

        if (!isNaN(p1) && !isNaN(p2) && !isNaN(p3)) {
            // YYYY/MM/DD
            if (p1 > 1300 && p1 < 1500) {
                return { date: toDate(p1, p2, p3), formatted: fmt(p1, p2, p3), month: p2 };
            }
            // DD/MM/YYYY
            if (p3 > 1300 && p3 < 1500) {
                return { date: toDate(p3, p2, p1), formatted: fmt(p3, p2, p1), month: p2 };
            }
        }
    }

    // Fallback: If parsing fails, try JS Date parser, then default to today
    const fallbackDate = new Date(rawStr);
    if (!isNaN(fallbackDate.getTime())) {
         const j = g2j(fallbackDate.getFullYear(), fallbackDate.getMonth()+1, fallbackDate.getDate());
         return { date: fallbackDate, formatted: fmt(j.jy, j.jm, j.jd), month: j.jm };
    }

    const now = new Date();
    const jNow = g2j(now.getFullYear(), now.getMonth()+1, now.getDate());
    return {
        date: now,
        formatted: rawStr || fmt(jNow.jy, jNow.jm, jNow.jd),
        month: 0
    };
}
