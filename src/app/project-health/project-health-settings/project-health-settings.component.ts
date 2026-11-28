import {ChangeDetectionStrategy, Component, computed, input, output} from "@angular/core";
import {FormsModule} from "@angular/forms";
import {ButtonModule} from "primeng/button";
import {InputNumberModule} from "primeng/inputnumber";
import {SkeletonModule} from "primeng/skeleton";
import {ToggleSwitchModule} from "primeng/toggleswitch";
import {ProjectHealthCheckType} from "../../generated/models/project-health-check-type";
import {ProjectHealthSetting} from "../../generated/models/project-health-setting";
import {EmptyStateComponent} from "../../shared/empty-state/empty-state.component";
import {HEALTH_AREAS} from "../model/project-health-texts";
import {SettingsActionsComponent} from "../../shared/settings-actions/settings-actions.component";
import {settingsDraft} from "../../shared/utils/settings-draft";
import {daysSuffix} from "../../shared/utils/label-utils";

interface CheckSettingText {
    // The problem the check looks for, never the state it wants
    label: string;
    // Only when it says something the name doesn't
    hint?: string;
}

export const CHECK_SETTING_TEXTS: Record<ProjectHealthCheckType, CheckSettingText> = {
    [ProjectHealthCheckType.CONTRACT_SIGNED]: {
        label: 'Work without a signed contract',
        hint: 'A warning on an offer or accepted contract, a problem on a rejected or terminated one'
    },
    [ProjectHealthCheckType.CONTRACT_DEADLINE]: {
        label: 'Contract deadline close or passed', hint: 'A warning this many days before, a problem once it has passed'
    },
    [ProjectHealthCheckType.STAGE_DEADLINES]: {
        label: 'Stage deadlines close or passed', hint: 'A warning this many days before, a problem once one has passed'
    },
    [ProjectHealthCheckType.STAGE_DEADLINES_SET]: {label: 'Open stages without a deadline'},
    [ProjectHealthCheckType.STAGES_WITHIN_CONTRACT]: {label: 'Stages ending after the contract deadline'},
    [ProjectHealthCheckType.INSTALLMENTS_ON_TIME]: {
        label: 'Overdue installments', hint: 'A problem once an unpaid installment is past its due date'
    },
    [ProjectHealthCheckType.INSTALLMENT_DUE_DATES_SET]: {label: 'Unpaid installments without a due date'},
    [ProjectHealthCheckType.STAGE_INSTALLMENTS_SET]: {label: 'Stages without an installment'},
    [ProjectHealthCheckType.INSTALLMENTS_MATCH_CONTRACT]: {
        label: 'Installments not adding up to the contract value', hint: 'Together with the deposit'
    },
    [ProjectHealthCheckType.FINISHED_STAGES_PAID]: {label: 'Finished stages not paid'},
    [ProjectHealthCheckType.RECENT_WORK]: {
        label: 'No recent work', hint: 'A warning after more than this many days without logged time or a supervision visit'
    },
};

@Component({
    selector: 'app-project-health-settings',
    templateUrl: './project-health-settings.component.html',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, ButtonModule, InputNumberModule, SkeletonModule, ToggleSwitchModule, EmptyStateComponent,
        SettingsActionsComponent]
})
export class ProjectHealthSettingsComponent {
    readonly settings = input.required<ProjectHealthSetting[]>();
    readonly loading = input(false);
    readonly loadFailed = input(false);
    readonly saving = input(false);

    readonly save = output<ProjectHealthSetting[]>();
    readonly retry = output<void>();

    protected readonly daysSuffix = daysSuffix;
    private readonly editor = settingsDraft(this.settings);
    readonly draft = this.editor.draft;

    readonly $areas = computed(() => HEALTH_AREAS
        .map(area => ({
            area: area.area,
            label: area.label,
            // A check this page doesn't know is still sent back unchanged, but not shown
            rows: this.draft().filter(setting => setting.area === area.area && !!CHECK_SETTING_TEXTS[setting.type!]).map(setting => ({
                setting,
                text: CHECK_SETTING_TEXTS[setting.type!],
                inputId: `project-health-${setting.type}`,
                hasDays: hasDays(setting)
            }))
        }))
        .filter(area => area.rows.length > 0));
    readonly $changed = computed(() => this.editor.differs(this.draft()));
    // A limit left empty, which the backend refuses also for a check that is off
    readonly $invalid = computed(() => this.draft().some(setting => hasDays(setting) && setting.days == null));

    setEnabled(type: ProjectHealthCheckType | undefined, enabled: boolean): void {
        this.editor.update(type, {enabled});
    }

    setDays(type: ProjectHealthCheckType | undefined, days: number | null): void {
        this.editor.update(type, {days: days ?? undefined});
    }

    saveChanges(): void {
        this.save.emit(this.draft());
    }

    cancel(): void {
        this.editor.reset();
    }
}

// A check with a limit in days; the backend sends the range it takes
function hasDays(setting: ProjectHealthSetting): boolean {
    return setting.minDays != null;
}
