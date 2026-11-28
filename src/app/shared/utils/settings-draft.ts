import {linkedSignal, Signal, WritableSignal} from "@angular/core";

export interface SettingsDraft<T extends { type?: string }> {
    // What is being edited; saved or reloaded settings replace it
    readonly draft: WritableSignal<T[]>;
    // Changes the row of one type
    update(type: T['type'], change: Partial<T>): void;
    // Back to the saved settings (Cancel)
    reset(): void;
    // Whether these rows differ from the saved settings, for Save and Cancel
    differs(rows: T[]): boolean;
}

// The editing copy of a table of settings keyed by type (Settings › Notifications and › Project health). Call it in an
// injection context (a component's field initializer).
export function settingsDraft<T extends { type?: string }>(saved: Signal<T[]>): SettingsDraft<T> {
    const draft = linkedSignal(() => saved());
    return {
        draft,
        update: (type, change) => draft.update(rows => rows.map(row => row.type === type ? {...row, ...change} : row)),
        reset: () => draft.set(saved()),
        differs: rows => JSON.stringify(rows) !== JSON.stringify(saved())
    };
}
