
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

/**
 * Robust parsing for Persian dates.
 * Handles:
 * - 14040101 (Number or String)
 * - 1404/01/01
 * - 1404/1/1
 * - 01/01/1404
 * - Excel Serial Numbers
 */
export function parseFlexibleDate(input: any): { date: Date, formatted: string, month: number } {
    if (input === null || input === undefined) {
         const now = new Date();
         const jNow = convertGregorianToJalali(now.getFullYear(), now.getMonth()+1, now.getDate());
         return { date: now, formatted: `${jNow.jy}/${jNow.jm}/${jNow.jd}`, month: jNow.jm };
    }

    let rawStr = String(input).trim();
    
    // 1. Normalize Persian Digits to English
    rawStr = rawStr.replace(/[۰-۹]/g, d => String.fromCharCode(d.charCodeAt(0) - 1728));
    rawStr = rawStr.replace(/[٠-٩]/g, d => String.fromCharCode(d.charCodeAt(0) - 1584));
    // Remove potential RTL chars
    rawStr = rawStr.replace(/[\u200B-\u200D\uFEFF]/g, '');

    let jy = 0, jm = 0, jd = 0;

    // Helper to format final string: 1403/01/05
    const fmt = (y: number, m: number, d: number) => 
        `${y}/${m.toString().padStart(2, '0')}/${d.toString().padStart(2, '0')}`;

    // Helper to create JS Date (Noon UTC)
    const toDate = (y: number, m: number, d: number) => {
        const g = convertJalaliToGregorian(y, m, d);
        return new Date(Date.UTC(g.gy, g.gm - 1, g.gd, 12, 0, 0));
    };

    // --- STRATEGY 1: 8-Digit Integer (e.g. 14040101) ---
    // Remove non-digits to check for pure numbers first
    const digitsOnly = rawStr.replace(/\D/g, '');
    
    if (digitsOnly.length === 8) {
        // Assume YYYYMMDD first (Most common in Iran systems)
        const y = parseInt(digitsOnly.substring(0, 4));
        const m = parseInt(digitsOnly.substring(4, 6));
        const d = parseInt(digitsOnly.substring(6, 8));

        if (y >= 1300 && y <= 1500 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
            return { date: toDate(y, m, d), formatted: fmt(y, m, d), month: m };
        }

        // Try DDMMYYYY (Rare but possible: 01011404)
        const d2 = parseInt(digitsOnly.substring(0, 2));
        const m2 = parseInt(digitsOnly.substring(2, 4));
        const y2 = parseInt(digitsOnly.substring(4, 8));

        if (y2 >= 1300 && y2 <= 1500 && m2 >= 1 && m2 <= 12 && d2 >= 1 && d2 <= 31) {
            return { date: toDate(y2, m2, d2), formatted: fmt(y2, m2, d2), month: m2 };
        }
    }

    // --- STRATEGY 2: Delimiters (/, -, ., space) ---
    const parts = rawStr.split(/[\/\-\.\s]+/);
    if (parts.length === 3) {
        const p1 = parseInt(parts[0]);
        const p2 = parseInt(parts[1]);
        const p3 = parseInt(parts[2]);

        if (!isNaN(p1) && !isNaN(p2) && !isNaN(p3)) {
            // Format 1: YYYY/MM/DD (1404/1/1)
            if (p1 >= 1300 && p1 <= 1500 && p2 >= 1 && p2 <= 12 && p3 >= 1 && p3 <= 31) {
                return { date: toDate(p1, p2, p3), formatted: fmt(p1, p2, p3), month: p2 };
            }
            // Format 2: DD/MM/YYYY (1/1/1404)
            if (p3 >= 1300 && p3 <= 1500 && p2 >= 1 && p2 <= 12 && p1 >= 1 && p1 <= 31) {
                return { date: toDate(p3, p2, p1), formatted: fmt(p3, p2, p1), month: p2 };
            }
        }
    }

    // --- STRATEGY 3: Excel Serial Number ---
    // Excel dates are usually > 20000. 14040101 is > 14million, so simple check works.
    if (typeof input === 'number' && input < 100000 && input > 1000) {
        const excelEpoch = new Date(Date.UTC(1899, 11, 30));
        const jsDate = new Date(excelEpoch.getTime() + input * 24 * 60 * 60 * 1000);
        // Convert back to Jalali for display
        const j = convertGregorianToJalali(jsDate.getUTCFullYear(), jsDate.getUTCMonth() + 1, jsDate.getUTCDate());
        return { 
            date: jsDate, 
            formatted: fmt(j.jy, j.jm, j.jd), 
            month: j.jm 
        };
    }

    // Fallback: Return today with error formatting
    const now = new Date();
    const jNow = convertGregorianToJalali(now.getFullYear(), now.getMonth()+1, now.getDate());
    return {
        date: now,
        formatted: rawStr || fmt(jNow.jy, jNow.jm, jNow.jd), // Return original string if fail, so user sees what failed
        month: 0
    };
}
