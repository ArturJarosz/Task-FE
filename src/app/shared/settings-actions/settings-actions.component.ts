import {ChangeDetectionStrategy, Component, input, output} from "@angular/core";
import {ButtonModule} from "primeng/button";

// Cancel and the primary "Save changes" under a settings table that is saved as a whole (Settings › Notifications and
// › Project health); both are off until something changed, and Save also while it is invalid
@Component({
    selector: 'app-settings-actions',
    template: `
        <p-button label="Cancel" severity="secondary" [outlined]="true" [disabled]="!changed() || saving()"
                  (onClick)="cancel.emit()"/>
        <p-button label="Save changes" [loading]="saving()" [disabled]="!changed() || invalid() || saving()"
                  (onClick)="save.emit()"/>`,
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ButtonModule],
    host: {class: 'flex flex-wrap justify-end gap-3 px-5 py-4'}
})
export class SettingsActionsComponent {
    readonly changed = input(false);
    readonly invalid = input(false);
    readonly saving = input(false);

    readonly cancel = output<void>();
    readonly save = output<void>();
}
