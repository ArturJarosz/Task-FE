import {computed, effect, inject, Injectable, signal, untracked, DOCUMENT} from '@angular/core';
import {SystemParameterStore} from '../settings/state';
import {UserStore} from '../shared/user/state';
import {FontSize} from '../generated/models/font-size';
import {UserConfigurationName} from '../generated/models/user-configuration-name';
import {
    BRAND_SHADES,
    brandPalette,
    contrastTextColor,
    DEFAULT_BRAND_COLOR,
    isHexColor,
    normalizeHexColor,
    THEME_COLOR_PARAMETER
} from './theme-colors';
import {readStorage, UserSavedChoice, writeStorage} from './user-saved-choice';

export type ThemeMode = 'light' | 'dark';
// LARGE is the app's own scale (text-xs/sm/base = 14/16/18px), NORMAL Tailwind's defaults (12/14/16px)
export {FontSize};

export const DARK_MODE_CLASS = 'app-dark';
export const NORMAL_FONT_SIZE_CLASS = 'app-text-normal';
// Last brand color from the server, so the next start paints it before the system parameters load
const BRAND_COLOR_STORAGE_KEY = 'task.theme.brandColor';

/**
 * Applies the light/dark mode and the font size (the THEME_MODE and FONT_SIZE user configurations, saved per user) and
 * the brand color (the "Theme color" system parameter, the same for everyone). All of them work through CSS variables
 * on <html>, see styles.css.
 */
@Injectable({providedIn: 'root'})
export class ThemeService {
    private readonly document = inject(DOCUMENT);
    private readonly systemParameterStore = inject(SystemParameterStore);
    private readonly userStore = inject(UserStore);

    private readonly modeChoice = new UserSavedChoice<ThemeMode>({
        configurationName: UserConfigurationName.THEME_MODE,
        values: ['light', 'dark'],
        // Saved as the THEME_MODE values, LIGHT and DARK
        toSaved: mode => mode.toUpperCase(),
        defaultValue: 'light',
        storageKey: 'task.theme.mode',
        apply: mode => {
            this.document.documentElement.classList.toggle(DARK_MODE_CLASS, mode === 'dark');
            this.$appliedTheme.update(theme => ({...theme, mode}));
        }
    });

    private readonly fontSizeChoice = new UserSavedChoice<FontSize>({
        configurationName: UserConfigurationName.FONT_SIZE,
        values: Object.values(FontSize),
        defaultValue: FontSize.LARGE,
        storageKey: 'task.theme.fontSize',
        apply: fontSize => {
            this.document.documentElement.classList.toggle(NORMAL_FONT_SIZE_CLASS, fontSize === FontSize.NORMAL);
            this.$appliedTheme.update(theme => ({...theme, fontSize}));
        }
    });

    readonly $mode = this.modeChoice.$value;
    readonly $dark = computed(() => this.$mode() === 'dark');
    readonly $fontSize = this.fontSizeChoice.$value;
    // Saved brand color; a preview may show another one until it is saved or reset
    readonly $brandColor = signal(DEFAULT_BRAND_COLOR);
    // What is painted right now (including a preview); charts copy colors and sizes, so they rebuild when this changes
    readonly $appliedTheme = signal({mode: 'light' as ThemeMode, brandColor: DEFAULT_BRAND_COLOR, fontSize: FontSize.LARGE as FontSize},
        {equal: (a, b) => a.mode === b.mode && a.brandColor === b.brandColor && a.fontSize === b.fontSize});

    constructor() {
        effect(() => {
            let themeColor = this.systemParameterStore.systemParameters()
                .find(parameter => parameter.name === THEME_COLOR_PARAMETER)?.value;
            if (isHexColor(themeColor)) {
                this.setBrandColor(themeColor);
            }
        });
        effect(() => {
            let user = this.userStore.currentUser();
            let configurations = this.userStore.configurations();
            if (!user?.id || configurations === null) {
                return;
            }
            let userId = user.id;
            untracked(() => {
                this.modeChoice.onUserSettings(userId, configurations);
                this.fontSizeChoice.onUserSettings(userId, configurations);
            });
        });
    }

    // Runs before the first render, so the page never flashes the default theme or font size
    init(): void {
        this.modeChoice.init();
        this.fontSizeChoice.init();
        let cachedBrandColor = readStorage(BRAND_COLOR_STORAGE_KEY);
        this.setBrandColor(isHexColor(cachedBrandColor) ? cachedBrandColor : DEFAULT_BRAND_COLOR);
    }

    // Applies the mode at once and saves it for the current user, so it follows them to other browsers
    setMode(mode: ThemeMode): void {
        this.modeChoice.choose(mode);
    }

    toggleMode(): void {
        this.setMode(this.$dark() ? 'light' : 'dark');
    }

    // Applies the font size at once and saves it for the current user, like the mode
    setFontSize(fontSize: FontSize): void {
        this.fontSizeChoice.choose(fontSize);
    }

    setBrandColor(color: string): void {
        let brandColor = normalizeHexColor(color);
        this.$brandColor.set(brandColor);
        this.applyBrandColor(brandColor);
        writeStorage(BRAND_COLOR_STORAGE_KEY, brandColor);
    }

    // Shows a color everywhere without saving it; resetPreview() goes back to the saved one
    previewBrandColor(color: string): void {
        if (isHexColor(normalizeHexColor(color))) {
            this.applyBrandColor(normalizeHexColor(color));
        }
    }

    resetPreview(): void {
        this.applyBrandColor(this.$brandColor());
    }

    private applyBrandColor(color: string): void {
        let style = this.document.documentElement.style;
        // The default keeps the hand-tuned TailAdmin shades from styles.css
        if (color === DEFAULT_BRAND_COLOR) {
            BRAND_SHADES.forEach(shade => style.removeProperty(`--app-brand-${shade}`));
            style.removeProperty('--app-brand-contrast');
        } else {
            let shades = brandPalette(color);
            BRAND_SHADES.forEach(shade => style.setProperty(`--app-brand-${shade}`, shades[shade]));
            style.setProperty('--app-brand-contrast', contrastTextColor(color));
        }
        this.$appliedTheme.update(theme => ({...theme, brandColor: color}));
    }
}
