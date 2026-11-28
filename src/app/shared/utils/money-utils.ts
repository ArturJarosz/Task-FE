const PLN = new Intl.NumberFormat('pl-PL', {style: 'currency', currency: 'PLN', minimumFractionDigits: 2});

// "50 000,00 zł", for money in text built in code (chart tooltips, project health); templates use the currency pipe
export function formatPln(amount: number | null | undefined): string {
    return PLN.format(amount ?? 0);
}
