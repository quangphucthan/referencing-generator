const MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'
];

// The dates of a conference as RMIT writes them, such as "3-5 November 2020".
// Each date is [year, month, day], as Crossref sends it. Gives undefined when the start has no day.
export function conferenceDates(start: number[] | undefined, end: number[] | undefined): string | undefined {
    // No start or no day present
    if (start?.[2] === undefined) return undefined;

    const [year, month, day] = start;
    const first = `${day} ${MONTHS[month - 1]} ${year}`;

    // No end or no day present
    if (end?.[2] === undefined) return first;

    const [endYear, endMonth, endDay] = end;

    // The same day
    if (first === `${endDay} ${MONTHS[endMonth - 1]} ${endYear}`) return first;

    // Across 2 years
    if (endYear !== year) return `${first}-${endDay} ${MONTHS[endMonth - 1]} ${endYear}`;

    // Across 2 months
    if (endMonth !== month) return `${day} ${MONTHS[month - 1]}-${endDay} ${MONTHS[endMonth - 1]} ${year}`;

    // Same month
    return `${day}-${endDay} ${MONTHS[month - 1]} ${year}`;
}
