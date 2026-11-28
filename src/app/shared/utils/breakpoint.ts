import {DestroyRef, inject, Signal, signal} from "@angular/core";

// Tailwind's sm breakpoint (40rem): below it, tables show only their first column (DESIGN_GUIDELINES.md, Tables)
const PHONE_MEDIA_QUERY = '(width < 40rem)';

// True while the screen is narrower than Tailwind's sm, for content that differs on a phone and is too heavy to render
// twice and hide one copy with max-sm:/sm: classes. Call it in an injection context (a component's field initializer).
export function phoneLayout(): Signal<boolean> {
    const query = window.matchMedia(PHONE_MEDIA_QUERY);
    const phone = signal(query.matches);
    const onChange = (event: MediaQueryListEvent) => phone.set(event.matches);
    query.addEventListener('change', onChange);
    inject(DestroyRef).onDestroy(() => query.removeEventListener('change', onChange));
    return phone.asReadonly();
}
