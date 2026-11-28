import {format} from "date-fns-tz";
import {addDays, differenceInCalendarDays, parseISO, startOfDay} from "date-fns";
import {plural} from "./label-utils";
import {ChangeDetectorRef, DestroyRef, inject, NgZone} from "@angular/core";

// Runs `update` once a new day has started, while the component lives, then marks it for check, so a view that shows
// today (a Today line, the current period) stays right in a tab left open. A timer fires just after midnight, but
// timers don't run while the computer sleeps, so the day is also checked whenever the tab is shown again. Call it in
// a constructor (it needs the component's injection context).
export function updateAtMidnight(update: () => void): void {
    const changeDetector = inject(ChangeDetectorRef);
    const zone = inject(NgZone);
    let day = startOfDay(new Date()).getTime();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
        clearTimeout(timer);
        const today = startOfDay(new Date());
        if (today.getTime() !== day) {
            day = today.getTime();
            zone.run(() => {
                update();
                changeDetector.markForCheck();
            });
        }
        // Outside Angular: a timer pending for a day would keep the app from ever being stable (whenStable, hydration)
        timer = zone.runOutsideAngular(() => setTimeout(check, addDays(today, 1).getTime() - Date.now() + 1000));
    };
    const onVisibilityChange = () => {
        if (document.visibilityState === 'visible') {
            check();
        }
    };
    check();
    document.addEventListener('visibilitychange', onVisibilityChange);
    inject(DestroyRef).onDestroy(() => {
        clearTimeout(timer);
        document.removeEventListener('visibilitychange', onVisibilityChange);
    });
}

export function toTimeZoneString(date?: Date): string | undefined {
    if (date === undefined) {
        return undefined;
    }
    return format(date, "yyyy-MM-dd", {timeZone: 'Europe/Warsaw'});
}

export function toLocalDateTimeString(date?: Date): string | undefined {
    if (date === undefined) {
        return undefined;
    }
    return format(date, "yyyy-MM-dd'T'HH:mm:ss", {timeZone: 'Europe/Warsaw'});
}

export function toDateIfExists(maybeDate?: string) {
    return maybeDate ? new Date(maybeDate) : undefined;
}

// "today", "tomorrow", "in 3 days", "yesterday", "3 days ago"
export function relativeDayLabel(date: Date, today: Date): string {
    const days = differenceInCalendarDays(date, today);
    if (days === 0) {
        return 'today';
    }
    if (days === 1) {
        return 'tomorrow';
    }
    if (days === -1) {
        return 'yesterday';
    }
    return days > 0 ? `in ${plural(days, 'day')}` : `${plural(-days, 'day')} ago`;
}

// "18.11.2026" from a local day such as "2026-11-18", read with parseISO, never as UTC midnight (a day early west of
// UTC); empty for no date
export function formatDay(date: string | null | undefined): string {
    return date ? format(parseISO(date), 'dd.MM.yyyy') : '';
}
