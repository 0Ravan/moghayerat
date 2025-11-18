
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

// Improved extraction that relies on the original string if possible
export function getMonthFromJalaliString(dateStr: string): number {
    if (!dateStr) return 0;
    const normalized = dateStr.toString().trim().replace(/[۰-۹]/g, d => String.fromCharCode(d.charCodeAt(0) - 1728));
    
    // Try YYYY/MM/DD or YYYY-MM-DD
    const separatorMatch = normalized.match(/1[34]\d{2}[\/\-\.](\d{1,2})[\/\-\.]\d{1,2}/);
    if (separatorMatch) {
        return parseInt(separatorMatch[1], 10);
    }

    // Try YYYYMMDD
    const compactMatch = normalized.match(/1[34]\d{2}(\d{2})\d{2}/);
    if (compactMatch) {
        return parseInt(compactMatch[1], 10);
    }

    return 0;
}

export const PERSIAN_MONTHS = [
    'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
    'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'
];
