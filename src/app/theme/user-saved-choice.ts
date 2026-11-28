import {inject, signal} from '@angular/core';
import {UserConfiguration} from '../generated/models/user-configuration';
import {UserConfigurationName} from '../generated/models/user-configuration-name';
import {UserStore} from '../shared/user/state/user.state';

export interface UserSavedChoiceOptions<T extends string> {
    // The user configuration the choice is saved as
    configurationName: UserConfigurationName;
    values: readonly T[];
    // The value a choice is saved as, when it isn't the choice itself ('dark' as 'DARK')
    toSaved?: (value: T) => string;
    defaultValue: T;
    // Copy of the choice in this browser, so the next start paints it before the user's settings load. The id of the
    // user it belongs to is kept under this key plus "User", so another user logging in here doesn't inherit it
    storageKey: string;
    // Paints the choice (a class on <html>); called for every change, whatever its source
    apply: (value: T) => void;
}

/**
 * An appearance choice saved per user as a user configuration (dark theme, font size), so it follows the user to
 * other browsers. Created in ThemeService's injection context; it runs init() before the first render and passes in
 * the user's settings each time they change.
 */
export class UserSavedChoice<T extends string> {
    private readonly userStore = inject(UserStore);
    private readonly value = signal<T>(this.options.defaultValue);
    readonly $value = this.value.asReadonly();
    private readonly userStorageKey = `${this.options.storageKey}User`;

    // Set once the user picks in this session; their pick then wins over settings that load after it
    private chosenHere = false;

    constructor(private readonly options: UserSavedChoiceOptions<T>) {
    }

    init(): void {
        this.apply(this.parse(readStorage(this.options.storageKey)) ?? this.options.defaultValue);
    }

    // Applies the choice at once and saves it for the current user
    choose(value: T): void {
        this.chosenHere = true;
        this.apply(value);
        this.save(value);
    }

    // The current user's settings, every time they load or change
    onUserSettings(userId: number, configurations: UserConfiguration[]): void {
        let savedValue = configurations.find(configuration => configuration.name === this.options.configurationName)?.value;
        let saved = this.fromSavedValue(savedValue);
        if (this.chosenHere) {
            // Settings that loaded after the pick (or before the user was known) are stale: save the pick
            if (saved !== this.value()) {
                this.save(this.value());
            }
        } else if (saved) {
            this.apply(saved);
        } else if (readStorage(this.userStorageKey) === String(userId)) {
            // Nothing saved for the user yet: keep what this browser shows, if it was this user's
            this.save(this.value());
        } else {
            this.apply(this.options.defaultValue);
        }
    }

    private apply(value: T): void {
        this.value.set(value);
        writeStorage(this.options.storageKey, value);
        let userId = this.userStore.currentUser()?.id;
        if (userId) {
            writeStorage(this.userStorageKey, String(userId));
        }
        this.options.apply(value);
    }

    // Before the current user loads (or when they have no account record yet) the choice stays in this browser only
    private save(value: T): void {
        if (this.userStore.currentUser()?.id) {
            this.userStore.updateConfiguration({
                name: this.options.configurationName,
                value: this.saved(value)
            });
        }
    }

    private parse(stored: string | null): T | null {
        return this.options.values.find(value => value === stored) ?? null;
    }

    private fromSavedValue(savedValue: string | undefined): T | null {
        return this.options.values.find(value => this.saved(value) === savedValue) ?? null;
    }

    private saved(value: T): string {
        return this.options.toSaved ? this.options.toSaved(value) : value;
    }
}

// Storage may be unavailable (private mode, blocked site data); the choice then just isn't remembered
export function readStorage(key: string): string | null {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

export function writeStorage(key: string, value: string): void {
    try {
        localStorage.setItem(key, value);
    } catch {
        // not remembered, see readStorage
    }
}
