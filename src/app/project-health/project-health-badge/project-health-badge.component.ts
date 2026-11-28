import {ChangeDetectionStrategy, Component, computed, input} from "@angular/core";
import {TagModule} from "primeng/tag";
import {TooltipModule} from "primeng/tooltip";
import {ProjectHealth} from "../../generated/models/project-health";
import {ProjectHealthLevel} from "../../generated/models/project-health-level";
import {statusSeverity} from "../../shared/status-severity";
import {HEALTH_LEVELS, healthCheckRow, healthIssues, healthLabel, healthLevel, knownChecks} from "../model/project-health-texts";
import {ProjectHealthCheckComponent} from "../project-health-check/project-health-check.component";
import {ProjectHealthTagComponent} from "../project-health-tag/project-health-tag.component";

// A project's health in a list: the level's icon and the number of issues, with the details on hover and keyboard focus.
// Clicks go through to the row, which opens the project
@Component({
    selector: 'app-project-health-badge',
    templateUrl: './project-health-badge.component.html',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [TagModule, TooltipModule, ProjectHealthCheckComponent, ProjectHealthTagComponent]
})
export class ProjectHealthBadgeComponent {
    // Sent with the project; empty only for a project whose health couldn't be worked out
    readonly health = input<ProjectHealth | undefined>();

    protected readonly statusSeverity = statusSeverity;

    readonly $levelCode = computed(() => healthLevel(this.health()));
    readonly $checked = computed(() => this.$levelCode() !== ProjectHealthLevel.NOT_CHECKED);
    readonly $level = computed(() => HEALTH_LEVELS[this.$levelCode()]);
    readonly $label = computed(() => {
        const health = this.health();
        return health ? healthLabel(health) : 'Health unavailable';
    });
    private readonly $issueChecks = computed(() => healthIssues(this.health()));
    readonly $count = computed(() => this.$issueChecks().length);
    readonly $issues = computed(() => {
        const today = new Date();
        return this.$issueChecks().map(check => healthCheckRow(check, today));
    });
    readonly $passedText = computed(() => {
        const checks = knownChecks(this.health()).length;
        return checks === 1 ? 'Its only check passed' : `All ${checks} checks passed`;
    });
    readonly $uncheckedText = computed(() => this.health() ? 'Nothing to check on this project'
        : "The health of this project couldn't be loaded");
}
