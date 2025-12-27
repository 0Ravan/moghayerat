
const GREGORIAN_EPOCH = 1721425.5;
const JALALI_EPOCH = 1948320.5;

function isLeapJalali(year: number): boolean {
    return (((((year - 474) % 2820) + 474) + 38) * 682) % 2816 < 682;
}

function jalaliToJdn(year: number, month: number, day: number): number {
    const epbase = year - (year >= 0 ? 474 : 473);
    const epyear = 474 + (epbase % 2820);
    const mdays = month <= 7 ? (month - 1) * 31 : (month - 1) * 30 + 6;
    return day + mdays + Math.floor((epyear * 682 - 110) / 2816) + (epyear - 1) * 365 + Math.floor(epbase / 2820) * 1029983 + (JALALI_EPOCH - 1);
}

function isLeapGregorian(year: number): boolean {
    return (year % 4 === 0) && (!((year % 100 === 0) && (year % 400 !== 0)));
}

function gregorianToJdn(year: number, month: number, day: number): number {
    return (GREGORIAN_EPOCH - 1) + (365 * (year - 1)) + Math.floor((year - 1) / 4) - Math.floor((year - 1) / 100) + Math.floor((year - 1) / 400) + Math.floor((((367 * month) - 362) / 12) + ((month <= 2) ? 0 : (isLeapGregorian(year) ? -1 : -2)) + day);
}

function jdnToJalali(jdn: number): { jy: number; jm: number; jd: number } {
    const depoch = jdn - JALALI_EPOCH;
    const cycle = Math.floor(depoch / 1029983);
    const cdepoch = depoch % 1029983;
    const ycycle = cdepoch === 1029982 ? 2820 : Math.floor((2134 * cdepoch + 2816) / 1028522);
    const year = ycycle + 2820 * cycle + 474;
    const yday = jdn - jalaliToJdn(year, 1, 1) + 1;
    const month = yday <= 186 ? Math.ceil(yday / 31) : Math.ceil((yday - 6) / 30);
    const day = jdn - jalaliToJdn(year, month, 1) + 1;
    return { jy: year, jm: month, jd: day };
}

function jdnToGregorian(jdn: number): { gy: number; gm: number; gd: number } {
    const wjd = Math.floor(jdn - 0.5) + 0.5;
    const depoch = wjd - GREGORIAN_EPOCH;
    const quadricent = Math.floor(depoch / 146097);
    const dqc = depoch % 146097;
    const cent = Math.floor(dqc / 36524);
    const dcent = dqc % 36524;
    const quad = Math.floor(dcent / 1461);
    const dquad = dcent % 1461;
    const yindex = Math.floor(dquad / 365);
    let year = quadricent * 400 + cent * 100 + quad * 4 + yindex;
    if (!(cent === 4 || yindex === 4)) {
        year++;
    }
    const yearday = wjd - gregorianToJdn(year, 1, 1);
    const leapadj = wjd < gregorianToJdn(year, 3, 1) ? 0 : isLeapGregorian(year) ? 1 : 2;
    const month = Math.floor(((yearday + leapadj) * 12 + 373) / 367);
    const day = wjd - gregorianToJdn(year, month, 1) + 1;
    return { gy: year, gm: month, gd: day };
}

export function convertJalaliToGregorian(jy: number, jm: number, jd: number): { gy: number; gm: number; gd: number } {
    const jdn = jalaliToJdn(jy, jm, jd);
    return jdnToGregorian(jdn);
}

export function convertGregorianToJalali(gy: number, gm: number, gd: number): { jy: number; jm: number; jd: number } {
    const jdn = gregorianToJdn(gy, gm, gd);
    return jdnToJalali(jdn);
}

export const PERSIAN_MONTHS = [
    'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
    'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'
];

// --- New Robust Parsing Logic ---

// Returns a normalized { date: Date, raw: string, month: number }
// Ideally converts everything to a Gregorian Date object for calculation
export function parseFlexibleDate(input: string | number): { date: Date, formatted: string, month: number } {
    let dateStr = String(input).trim();
    
    // Normalize Persian digits to English
    dateStr = dateStr.replace(/[۰-۹]/g, d => String.fromCharCode(d.charCodeAt(0) - 1728));
    dateStr = dateStr.replace(/[٠-٩]/g, d => String.fromCharCode(d.charCodeAt(0) - 1584));

    let year = 0, month = 0, day = 0;

    // Helper to Create UTC Date (Noon)
    const createDate = (y: number, m: number, d: number) => {
        // Assume input is Jalali if year < 1800 (e.g. 1403)
        if (y < 1800) {
            const g = convertJalaliToGregorian(y, m, d);
            return new Date(Date.UTC(g.gy, g.gm - 1, g.gd, 12, 0, 0));
        } else {
            // Gregorian
            return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
        }
    };

    // Helper to format output as YYYY/MM/DD (Jalali)
    const formatJalali = (y: number, m: number, d: number) => {
        // If year is Gregorian (e.g. 2024), convert to display Jalali
        if (y > 1800) {
            const j = convertGregorianToJalali(y, m, d);
            y = j.jy; m = j.jm; d = j.jd;
        }
        return `${y}/${m.toString().padStart(2, '0')}/${d.toString().padStart(2, '0')}`;
    };

    // Case 1: 8 Digits (e.g., 14030101 or 01011403)
    const match8Digit = dateStr.match(/^(\d{8})$/);
    if (match8Digit) {
        const val = match8Digit[1];
        // Try YYYYMMDD (14030101)
        const y1 = parseInt(val.substring(0, 4));
        if (y1 >= 1300 && y1 <= 1500) {
            year = y1;
            month = parseInt(val.substring(4, 6));
            day = parseInt(val.substring(6, 8));
        } 
        // Try DDMMYYYY (01011403) - rare but possible
        else {
            const y2 = parseInt(val.substring(4, 8));
            if (y2 >= 1300 && y2 <= 1500) {
                year = y2;
                month = parseInt(val.substring(2, 4));
                day = parseInt(val.substring(0, 2));
            }
        }
    }

    // Case 2: Delimited (e.g., 1403/01/01 or 1403-1-1 or 1/1/1403)
    if (year === 0) {
        const parts = dateStr.split(/[\/\-\.]/);
        if (parts.length === 3) {
            const p1 = parseInt(parts[0]);
            const p2 = parseInt(parts[1]);
            const p3 = parseInt(parts[2]);

            // Check pattern YYYY/MM/DD
            if (p1 >= 1300 && p1 <= 1500) {
                year = p1; month = p2; day = p3;
            }
            // Check pattern DD/MM/YYYY
            else if (p3 >= 1300 && p3 <= 1500) {
                year = p3; month = p2; day = p1;
            }
            // Check pattern Gregorian YYYY/MM/DD
            else if (p1 > 1900) {
                year = p1; month = p2; day = p3;
            }
        }
    }

    // Excel Serial Date check (if input was number)
    if (year === 0 && typeof input === 'number' && input > 10000 && input < 100000) {
         const excelEpoch = new Date(Date.UTC(1899, 11, 30));
         const jsDate = new Date(excelEpoch.getTime() + input * 24 * 60 * 60 * 1000);
         // Convert this Gregorian date back to Jalali for "formatted" string
         const j = convertGregorianToJalali(jsDate.getUTCFullYear(), jsDate.getUTCMonth() + 1, jsDate.getUTCDate());
         return {
             date: jsDate,
             formatted: `${j.jy}/${j.jm.toString().padStart(2, '0')}/${j.jd.toString().padStart(2, '0')}`,
             month: j.jm
         };
    }

    // Validation
    if (year > 0 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        return {
            date: createDate(year, month, day),
            formatted: formatJalali(year, month, day),
            month: (year < 1800) ? month : convertGregorianToJalali(year, month, day).jm
        };
    }

    // Fallback: Return today (or handle error)
    const now = new Date();
    const jNow = convertGregorianToJalali(now.getFullYear(), now.getMonth()+1, now.getDate());
    return {
        date: now,
        formatted: dateStr || `${jNow.jy}/${jNow.jm}/${jNow.jd}`,
        month: 0
    };
}
