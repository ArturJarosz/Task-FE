import {ChangeDetectionStrategy, Component, computed, input} from "@angular/core";
import {TagModule} from "primeng/tag";
import {ProjectHealth} from "../../generated/models/project-health";
import {ProjectHealthLevel} from "../../generated/models/project-health-level";
import {statusSeverity} from "../../shared/status-severity";
import {HEALTH_LEVELS, healthLevel} from "../model/project-health-texts";

// A project's health as a tag with its name, for the rows of a phone list, which have no Health column. Empty for a
// project that isn't checked
@Component({
    selector: 'app-project-health-tag',
    template: `
        @if ($level(); as level) {
            <p-tag [icon]="level.icon" [value]="level.label" [severity]="statusSeverity($levelCode())"/>
        }`,
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [TagModule]
})
export class ProjectHealthTagComponent {
    readonly health = input<ProjectHealth | undefined>();

    protected readonly statusSeverity = statusSeverity;

    readonly $levelCode = computed(() => healthLevel(this.health()));
    readonly $level = computed(() =>
        this.$levelCode() !== ProjectHealthLevel.NOT_CHECKED ? HEALTH_LEVELS[this.$levelCode()] : null);
}
