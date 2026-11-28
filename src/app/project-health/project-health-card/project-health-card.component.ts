import {ChangeDetectionStrategy, Component, computed, input, output} from "@angular/core";
import {SkeletonModule} from "primeng/skeleton";
import {ProjectHealth} from "../../generated/models/project-health";
import {ProjectHealthLevel} from "../../generated/models/project-health-level";
import {HEALTH_AREAS, HEALTH_RESULTS, healthCheckRow, healthLevel, knownChecks, worstFirst} from "../model/project-health-texts";
import {ProjectHealthCheckComponent} from "../project-health-check/project-health-check.component";
import {ProjectHealthTagComponent} from "../project-health-tag/project-health-tag.component";

// Every check of the project by area, with links to where its issues can be fixed. Hidden when nothing is checked
@Component({
    selector: 'app-project-health-card',
    templateUrl: './project-health-card.component.html',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [SkeletonModule, ProjectHealthCheckComponent, ProjectHealthTagComponent],
    // A hidden card leaves no gap in the column of cards
    host: {'[class.hidden]': '$hidden()'}
})
export class ProjectHealthCardComponent {
    readonly projectId = input.required<number>();
    // Sent with the project; empty for a moment after the project is saved, until it loads again
    readonly health = input<ProjectHealth | undefined>();

    readonly editContract = output<void>();

    readonly $levelCode = computed(() => healthLevel(this.health()));
    // Shown while the health is on its way, hidden once it is known that nothing is checked
    readonly $hidden = computed(() => !!this.health() && this.$levelCode() === ProjectHealthLevel.NOT_CHECKED);
    readonly $areas = computed(() => {
        const checks = worstFirst(knownChecks(this.health()));
        const today = new Date();
        return HEALTH_AREAS
            .map(area => ({...area, checks: checks.filter(check => check.area === area.area)}))
            .filter(area => area.checks.length > 0)
            .map(area => ({
                ...area,
                colorClass: HEALTH_RESULTS[area.checks[0].result!].colorClass,
                checks: area.checks.map(check => healthCheckRow(check, today, this.projectId()))
            }));
    });
}
