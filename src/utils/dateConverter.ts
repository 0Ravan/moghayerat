
/*
  Reliable Jalali/Gregorian Date Converter
  Standard Algorithm
*/

export const PERSIAN_MONTHS = [
    'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
    'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'
];

function div(a: number, b: number) {
    return ~~(a / b);
}

function gregorianToJalali(gy: number, gm: number, gd: number) {
    const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    let jy: number;
    if (gy > 1600) {
        jy = 979;
        gy -= 1600;
    } else {
        jy = 0;
        gy -= 621;
    }
    const gy2 = (gm > 2) ? (gy + 1) : gy;
    let days = (365 * gy) + (div(gy2 + 3, 4)) - (div(gy2 + 99, 100)) + (div(gy2 + 399, 400)) - 80 + gd + g_d_m[gm - 1];
    jy += 33 * (div(days, 12053));
    days %= 12053;
    jy += 4 * (div(days, 1461));
    days %= 1461;
    if (days > 365) {
        jy += div(days - 1, 365);
        days = (days - 1) % 365;
    }
    const jm = (days < 186) ? 1 + div(days, 31) : 7 + div(days - 186, 30);
    const jd = 1 + ((days < 186) ? (days % 31) : ((days - 186) % 30));
    return { jy, jm, jd };
}

function jalaliToGregorian(jy: number, jm: number, jd: number) {
    let gy: number;
    if (jy > 979) {
        gy = 1600;
        jy -= 979;
    } else {
        gy = 621;
    }
    let days = (365 * jy) + ((div(jy, 33)) * 8) + (div(((jy % 33) + 3), 4)) + 78 + jd + ((jm < 7) ? (jm - 1) * 31 : ((jm - 7) * 30) + 186);
    gy += 400 * (div(days, 146097));
    days %= 146097;
    if (days > 36524) {
        gy += 100 * (div(--days, 36524));
        days %= 36524;
        if (days >= 365) days++;
    }
    gy += 4 * (div(days, 1461));
    days %= 1461;
    if (days > 365) {
        gy += div(days - 1, 365);
        days = (days - 1) % 365;
    }
    let gd = days + 1;
    const sal_a = [0, 31, ((gy % 4 === 0 && gy % 100 !== 0) || (gy % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    let gm: number;
    for (gm = 0; gm < 13; gm++) {
        const v = sal_a[gm];
        if (gd <= v) break;
        gd -= v;
    }
    return { gy, gm, gd };
}

export function convertJalaliToGregorian(jy: number, jm: number, jd: number) {
    return jalaliToGregorian(jy, jm, jd);
}

export function convertGregorianToJalali(gy: number, gm: number, gd: number) {
    return gregorianToJalali(gy, gm, gd);
}

/**
 * Intelligent Parser
 */
export function parseFlexibleDate(input: any): { date: Date, formatted: string, month: number } {
    if (input === null || input === undefined || input === '') {
         const now = new Date();
         const jNow = gregorianToJalali(now.getFullYear(), now.getMonth()+1, now.getDate());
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

    // Helper: Create UTC Date from Jalali
    const createDateFromJalali = (y: number, m: number, d: number) => {
        const g = jalaliToGregorian(y, m, d);
        // Use UTC noon to avoid timezone shifts
        return new Date(Date.UTC(g.gy, g.gm - 1, g.gd, 12, 0, 0));
    };
    
    // Format Helper
    const fmt = (y: number, m: number, d: number) => 
        `${y}/${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}`;

    // 1. Check Excel Serial Number
    const num = Number(rawStr);
    if (!isNaN(num) && num > 1000 && num < 100000 && String(num).indexOf('.') === -1) {
        const excelEpoch = new Date(Date.UTC(1899, 11, 30));
        const jsDate = new Date(excelEpoch.getTime() + num * 24 * 60 * 60 * 1000);
        const j = gregorianToJalali(jsDate.getUTCFullYear(), jsDate.getUTCMonth() + 1, jsDate.getUTCDate());
        return { date: jsDate, formatted: fmt(j.jy, j.jm, j.jd), month: j.jm };
    }

    // 2. Check 8-digit Integer (14030101)
    const digitsOnly = rawStr.replace(/\D/g, '');
    if (digitsOnly.length === 8) {
        const y = parseInt(digitsOnly.substring(0, 4));
        const m = parseInt(digitsOnly.substring(4, 6));
        const d = parseInt(digitsOnly.substring(6, 8));
        if (y > 1300 && y < 1500 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
            return { date: createDateFromJalali(y, m, d), formatted: fmt(y, m, d), month: m };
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
            if (p1 > 1300 && p1 < 1500 && p2 >= 1 && p2 <= 12 && p3 >= 1 && p3 <= 31) {
                return { date: createDateFromJalali(p1, p2, p3), formatted: fmt(p1, p2, p3), month: p2 };
            }
            // DD/MM/YYYY (less common for Jalali but possible)
            if (p3 > 1300 && p3 < 1500 && p2 >= 1 && p2 <= 12 && p1 >= 1 && p1 <= 31) {
                return { date: createDateFromJalali(p3, p2, p1), formatted: fmt(p3, p2, p1), month: p2 };
            }
        }
    }

    // Fallback: If parsing fails, try JS Date parser (Gregorian)
    const fallbackDate = new Date(rawStr);
    if (!isNaN(fallbackDate.getTime())) {
         const j = gregorianToJalali(fallbackDate.getFullYear(), fallbackDate.getMonth()+1, fallbackDate.getDate());
         return { date: fallbackDate, formatted: fmt(j.jy, j.jm, j.jd), month: j.jm };
    }

    // Final Fallback: Today
    const now = new Date();
    const jNow = gregorianToJalali(now.getFullYear(), now.getMonth()+1, now.getDate());
    return {
        date: now,
        formatted: fmt(jNow.jy, jNow.jm, jNow.jd),
        month: jNow.jm
    };
}
